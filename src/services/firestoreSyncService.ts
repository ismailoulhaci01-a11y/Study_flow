import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { dbFirestore, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AcademicModule,
  ActivityLog,
  BackupSnapshot,
  ChapterRecord,
  ExamRecord,
  StudyLog,
  StudySession,
  UnlockedAchievement,
  UserSettings,
} from '../types';
import { DEFAULT_SETTINGS, SCHEMA_VERSION } from '../constants/modules';

export interface CloudSyncStatus {
  connected: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  error: string | null;
}

export interface SnapshotSignatureMap {
  modules: Map<string, string>;
  sessions: Map<string, string>;
  chapters: Map<string, string>;
  exams: Map<string, string>;
  studyLogs: Map<string, string>;
  activityLogs: Map<string, string>;
  achievements: Map<string, string>;
  settings: string;
}

type SyncCollectionKey =
  | 'modules'
  | 'sessions'
  | 'chapters'
  | 'exams'
  | 'studyLogs'
  | 'activityLogs'
  | 'achievements';

const COLLECTION_LIMIT = 500;
const MAX_BATCH_OPS = 400;

function stripUndefinedDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((v) => (v === undefined ? null : stripUndefinedDeep(v)));
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) {
          out[k] = stripUndefinedDeep(v);
        }
      }
      return out;
    }
  }
  return value;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return stripUndefinedDeep(obj) as Record<string, unknown>;
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(value as Record<string, unknown>).sort()) {
        sorted[k] = canonicalizeValue((value as Record<string, unknown>)[k]);
      }
      return sorted;
    }
  }
  return value;
}

function stableStringify(obj: Record<string, unknown>): string {
  return JSON.stringify(canonicalizeValue(obj));
}

function stripServerMeta<T>(raw: Record<string, unknown>): T {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'ownerId' || k === 'serverUpdatedAt' || k === 'serverCreatedAt') continue;
    clean[k] = v;
  }
  return clean as T;
}

export function buildSignatureMap(snap: BackupSnapshot): SnapshotSignatureMap {
  const toMap = <T extends { id: string }>(items: T[]) => {
    const m = new Map<string, string>();
    for (const item of items) {
      m.set(item.id, stableStringify(stripUndefined(item as unknown as Record<string, unknown>)));
    }
    return m;
  };
  return {
    modules: toMap(snap.modules),
    sessions: toMap(snap.sessions),
    chapters: toMap(snap.chapters),
    exams: toMap(snap.exams),
    studyLogs: toMap(snap.studyLogs),
    activityLogs: toMap(snap.activityLogs),
    achievements: toMap(snap.achievements),
    settings: stableStringify(
      stripUndefined((snap.settings ?? DEFAULT_SETTINGS) as unknown as Record<string, unknown>)
    ),
  };
}

/**
 * Ensures the parent ownership doc (/users/{uid}) and private PII profile
 * (/users/{uid}/private/profile) exist sequentially so Master Gate rules pass.
 */
export async function ensureUserWorkspaceDocs(user: User): Promise<void> {
  const uid = user.uid;
  const userDocRef = doc(dbFirestore, 'users', uid);
  const userPath = `users/${uid}`;

  try {
    const existingUserDoc = await getDoc(userDocRef);
    if (!existingUserDoc.exists()) {
      await setDoc(userDocRef, {
        ownerId: uid,
        serverCreatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  const profileRef = doc(dbFirestore, 'users', uid, 'private', 'profile');
  const profilePath = `users/${uid}/private/profile`;
  try {
    const existingProfile = await getDoc(profileRef);
    const safeEmail = (user.email ?? '').slice(0, 254);
    const safeName = (user.displayName ?? safeEmail.split('@')[0] ?? 'Student').slice(0, 120);
    const safePhoto = user.photoURL ? user.photoURL.slice(0, 1000) : null;

    if (!existingProfile.exists()) {
      await setDoc(profileRef, {
        ownerId: uid,
        email: safeEmail,
        displayName: safeName,
        ...(safePhoto ? { photoURL: safePhoto } : {}),
        serverCreatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp(),
      });
    } else {
      const data = existingProfile.data();
      if (
        data.email !== safeEmail ||
        data.displayName !== safeName ||
        (data.photoURL ?? null) !== safePhoto
      ) {
        await setDoc(
          profileRef,
          {
            ownerId: uid,
            email: safeEmail,
            displayName: safeName,
            ...(safePhoto ? { photoURL: safePhoto } : {}),
            serverCreatedAt: data.serverCreatedAt,
            serverUpdatedAt: serverTimestamp(),
          },
          { merge: false }
        );
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

async function fetchOwnedCollection<T>(uid: string, name: SyncCollectionKey): Promise<T[]> {
  const path = `users/${uid}/${name}`;
  try {
    const q = query(
      collection(dbFirestore, path),
      where('ownerId', '==', uid),
      limit(COLLECTION_LIMIT)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => stripServerMeta<T>(d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadUserCloudSnapshot(uid: string): Promise<{
  hasCloudData: boolean;
  hasAnyDocs: boolean;
  hasSettingsDoc: boolean;
  snapshot: BackupSnapshot;
}> {
  const [modules, sessions, chapters, exams, studyLogs, activityLogs, achievements] =
    await Promise.all([
      fetchOwnedCollection<AcademicModule>(uid, 'modules'),
      fetchOwnedCollection<StudySession>(uid, 'sessions'),
      fetchOwnedCollection<ChapterRecord>(uid, 'chapters'),
      fetchOwnedCollection<ExamRecord>(uid, 'exams'),
      fetchOwnedCollection<StudyLog>(uid, 'studyLogs'),
      fetchOwnedCollection<ActivityLog>(uid, 'activityLogs'),
      fetchOwnedCollection<UnlockedAchievement>(uid, 'achievements'),
    ]);

  let settings: UserSettings = { ...DEFAULT_SETTINGS, updatedAt: new Date().toISOString() };
  let hasSettingsDoc = false;
  const settingsPath = `users/${uid}/settings/default`;
  try {
    const settingsSnap = await getDoc(doc(dbFirestore, 'users', uid, 'settings', 'default'));
    if (settingsSnap.exists()) {
      hasSettingsDoc = true;
      settings = {
        ...DEFAULT_SETTINGS,
        ...stripServerMeta<Partial<UserSettings>>(settingsSnap.data() as Record<string, unknown>),
        id: 'default',
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  const hasCloudData =
    sessions.length > 0 ||
    chapters.length > 0 ||
    exams.length > 0 ||
    studyLogs.length > 0 ||
    activityLogs.length > 0 ||
    achievements.length > 0;

  const hasAnyDocs = hasCloudData || modules.length > 0 || hasSettingsDoc;

  return {
    hasCloudData,
    hasAnyDocs,
    hasSettingsDoc,
    snapshot: {
      schemaVersion: SCHEMA_VERSION,
      app: 'StudyFlow',
      exportedAt: new Date().toISOString(),
      modules,
      sessions,
      chapters,
      exams,
      studyLogs,
      activityLogs,
      achievements,
      settings,
    },
  };
}

function sanitizeRecordForFirestore(
  collectionName: SyncCollectionKey,
  item: Record<string, unknown>,
  uid: string
): Record<string, unknown> {
  const base = stripUndefined(item);
  base.ownerId = uid;
  base.serverUpdatedAt = serverTimestamp();

  // Enforce strict validation boundaries matching firestore.rules
  if (typeof base.notes === 'string' && base.notes.length > 2000) {
    base.notes = base.notes.slice(0, 2000);
  }
  if (typeof base.title === 'string' && base.title.length > 200) {
    base.title = base.title.slice(0, 200);
  }
  if (collectionName === 'modules') {
    if (typeof base.name === 'string') base.name = base.name.slice(0, 120);
    if (typeof base.totalChapters === 'number') {
      base.totalChapters = Math.max(1, Math.min(40, Math.round(base.totalChapters)));
    }
  }
  if (collectionName === 'sessions') {
    if (!Array.isArray(base.chapters)) {
      base.chapters = [];
    } else {
      base.chapters = [
        ...new Set(
          base.chapters
            .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
            .map((n) => Math.max(1, Math.min(40, Math.round(n))))
        ),
      ]
        .sort((a, b) => a - b)
        .slice(0, 40);
    }
    if (typeof base.notes !== 'string') base.notes = '';
    if (typeof base.plannedDurationMinutes === 'number') {
      base.plannedDurationMinutes = Math.max(0, Math.min(720, Math.round(base.plannedDurationMinutes)));
    }
    if (typeof base.actualDurationMinutes === 'number') {
      base.actualDurationMinutes = Math.max(0, Math.min(1440, base.actualDurationMinutes));
    }
  }
  if (collectionName === 'chapters') {
    if (typeof base.chapterNumber === 'number') {
      base.chapterNumber = Math.max(1, Math.min(40, Math.round(base.chapterNumber)));
    }
    if (typeof base.actualDurationMinutes === 'number') {
      base.actualDurationMinutes = Math.max(0, Math.min(100000, base.actualDurationMinutes));
    }
  }
  if (collectionName === 'studyLogs') {
    if (typeof base.durationSeconds === 'number') {
      base.durationSeconds = Math.max(0, Math.min(86400, base.durationSeconds));
    }
    if (typeof base.chapterNumber === 'number') {
      base.chapterNumber = Math.max(1, Math.min(40, Math.round(base.chapterNumber)));
    }
  }
  if (collectionName === 'activityLogs') {
    if (typeof base.action === 'string') base.action = base.action.slice(0, 64);
    if (typeof base.description === 'string') base.description = base.description.slice(0, 1000);
    if (typeof base.reason === 'string') base.reason = base.reason.slice(0, 500);
    // Activity logs are immutable (allow update: if false)
  }
  if (collectionName === 'achievements' && typeof base.xpReward === 'number') {
    base.xpReward = Math.max(0, Math.min(5000, Math.round(base.xpReward)));
  }
  if (collectionName === 'exams') {
    if (typeof base.location === 'string') base.location = base.location.slice(0, 200);
    if (typeof base.time === 'string') base.time = base.time.slice(0, 16);
  }
  return base;
}

/**
 * Diff-syncs a local BackupSnapshot into the user's private Firestore subcollections.
 * Only writes created/updated/deleted docs to minimize Firestore quota usage.
 */
export async function syncSnapshotDiffToFirestore(
  uid: string,
  nextSnap: BackupSnapshot,
  prevSignatures: SnapshotSignatureMap | null
): Promise<SnapshotSignatureMap> {
  const nextSignatures = buildSignatureMap(nextSnap);
  const ops: Array<{
    kind: 'set' | 'delete';
    path: string;
    data?: Record<string, unknown>;
  }> = [];

  const keys: SyncCollectionKey[] = [
    'modules',
    'sessions',
    'chapters',
    'exams',
    'studyLogs',
    'activityLogs',
    'achievements',
  ];

  for (const col of keys) {
    const items = nextSnap[col] as unknown as Array<Record<string, unknown> & { id: string }>;
    const prevMap = prevSignatures ? prevSignatures[col] : new Map<string, string>();
    const nextMap = nextSignatures[col];

    for (const item of items) {
      const nextSig = nextMap.get(item.id);
      const prevSig = prevMap.get(item.id);
      if (prevSig === nextSig) continue;

      // Immutable append-only collections skip update ops if doc already existed
      if ((col === 'activityLogs' || col === 'achievements') && prevSig !== undefined) {
        continue;
      }

      ops.push({
        kind: 'set',
        path: `users/${uid}/${col}/${item.id}`,
        data: sanitizeRecordForFirestore(col, item, uid),
      });
    }

    if (prevSignatures) {
      for (const oldId of prevMap.keys()) {
        if (!nextMap.has(oldId)) {
          ops.push({
            kind: 'delete',
            path: `users/${uid}/${col}/${oldId}`,
          });
        }
      }
    }
  }

  if (!prevSignatures || prevSignatures.settings !== nextSignatures.settings) {
    const settingsData = stripUndefined(
      (nextSnap.settings ?? DEFAULT_SETTINGS) as unknown as Record<string, unknown>
    );
    settingsData.id = 'default';
    settingsData.ownerId = uid;
    settingsData.serverUpdatedAt = serverTimestamp();
    if (typeof settingsData.weeklyGoalHours === 'number') {
      settingsData.weeklyGoalHours = Math.max(1, Math.min(168, settingsData.weeklyGoalHours));
    }
    if (typeof settingsData.defaultSessionMinutes === 'number') {
      settingsData.defaultSessionMinutes = Math.max(
        15,
        Math.min(480, Math.round(settingsData.defaultSessionMinutes))
      );
    }
    if (typeof settingsData.pomodoroFocusMinutes === 'number') {
      settingsData.pomodoroFocusMinutes = Math.max(
        5,
        Math.min(180, Math.round(settingsData.pomodoroFocusMinutes))
      );
    }
    if (typeof settingsData.pomodoroShortBreakMinutes === 'number') {
      settingsData.pomodoroShortBreakMinutes = Math.max(
        1,
        Math.min(60, Math.round(settingsData.pomodoroShortBreakMinutes))
      );
    }
    if (typeof settingsData.pomodoroLongBreakMinutes === 'number') {
      settingsData.pomodoroLongBreakMinutes = Math.max(
        5,
        Math.min(90, Math.round(settingsData.pomodoroLongBreakMinutes))
      );
    }
    if (typeof settingsData.maxAutoBackups === 'number') {
      settingsData.maxAutoBackups = Math.max(
        1,
        Math.min(100, Math.round(settingsData.maxAutoBackups))
      );
    }
    if (typeof settingsData.lastBackupError === 'string') {
      settingsData.lastBackupError = settingsData.lastBackupError.slice(0, 500);
    }
    ops.push({
      kind: 'set',
      path: `users/${uid}/settings/default`,
      data: settingsData,
    });
  }

  if (ops.length === 0) return nextSignatures;

  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(dbFirestore);
    for (const op of chunk) {
      const ref = doc(dbFirestore, op.path);
      if (op.kind === 'set' && op.data) {
        batch.set(ref, op.data);
      } else if (op.kind === 'delete') {
        batch.delete(ref);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      const summary = chunk
        .slice(0, 8)
        .map((c) => `${c.kind}:${c.path}`)
        .join(', ');
      const pathHint = chunk.length > 8 ? `${summary} (+${chunk.length - 8} more)` : summary;
      handleFirestoreError(error, OperationType.WRITE, pathHint || `users/${uid}`);
    }
  }

  return nextSignatures;
}
