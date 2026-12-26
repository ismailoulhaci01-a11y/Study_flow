import {
  collection,
  deleteDoc,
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
// Keep batches small so per-document rules (exists() + get() in isParentOwned)
// stay strictly under Firestore's 20 document-access calls per batch limit.
const MAX_BATCH_OPS = 8;

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

const ALLOWED_KEYS: Record<SyncCollectionKey | 'settings', readonly string[]> = {
  modules: ['id', 'ownerId', 'name', 'code', 'color', 'totalChapters', 'createdAt', 'updatedAt', 'serverUpdatedAt'],
  sessions: [
    'id', 'ownerId', 'moduleId', 'type', 'chapters', 'title',
    'originalDate', 'originalPeriod', 'activeDate', 'activePeriod',
    'status', 'plannedDurationMinutes', 'actualDurationMinutes',
    'completedAt', 'notes', 'isDeleted', 'deletedAt',
    'createdAt', 'updatedAt', 'serverUpdatedAt',
  ],
  chapters: ['id', 'ownerId', 'moduleId', 'chapterNumber', 'title', 'status', 'completedAt', 'actualDurationMinutes', 'updatedAt', 'serverUpdatedAt'],
  exams: ['id', 'ownerId', 'moduleId', 'date', 'time', 'location', 'notes', 'createdAt', 'updatedAt', 'serverUpdatedAt'],
  studyLogs: ['id', 'ownerId', 'sessionId', 'moduleId', 'chapterNumber', 'startTime', 'endTime', 'durationSeconds', 'mode', 'notes', 'createdAt', 'serverUpdatedAt'],
  activityLogs: ['id', 'ownerId', 'action', 'moduleId', 'sessionId', 'description', 'oldValue', 'newValue', 'reason', 'timestamp', 'serverUpdatedAt'],
  achievements: ['id', 'ownerId', 'xpReward', 'unlockedAt', 'serverUpdatedAt'],
  settings: [
    'id', 'ownerId', 'language', 'theme', 'scheduleMode',
    'autoAdvanceEnabled', 'smartAlertsEnabled', 'weeklyGoalHours',
    'defaultSessionMinutes', 'pomodoroEnabled', 'pomodoroFocusMinutes',
    'pomodoroShortBreakMinutes', 'pomodoroLongBreakMinutes',
    'backupFrequency', 'maxAutoBackups', 'lastAutoBackupAt',
    'lastBackupError', 'updatedAt', 'serverUpdatedAt',
  ],
};

function pickAllowedKeys(
  raw: Record<string, unknown>,
  allowed: readonly string[]
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in raw && raw[key] !== undefined) {
      out[key] = raw[key];
    }
  }
  return out;
}

function capMapEntries(val: unknown, maxEntries = 30): Record<string, unknown> | null {
  if (val === null || val === undefined || typeof val !== 'object' || Array.isArray(val)) {
    return null;
  }
  const entries = Object.entries(val as Record<string, unknown>).slice(0, maxEntries);
  const out: Record<string, unknown> = {};
  for (const [k, v] of entries) {
    out[k] = v;
  }
  return out;
}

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
    } else if (existingUserDoc.data()?.ownerId !== uid) {
      await setDoc(userDocRef, {
        ownerId: uid,
        serverCreatedAt: existingUserDoc.data()?.serverCreatedAt ?? serverTimestamp(),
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
    if ('oldValue' in base) base.oldValue = capMapEntries(base.oldValue, 30);
    if ('newValue' in base) base.newValue = capMapEntries(base.newValue, 30);
    // Activity logs are immutable (allow update: if false)
  }
  if (collectionName === 'achievements' && typeof base.xpReward === 'number') {
    base.xpReward = Math.max(0, Math.min(5000, Math.round(base.xpReward)));
  }
  if (collectionName === 'exams') {
    if (typeof base.location === 'string') base.location = base.location.slice(0, 200);
    if (typeof base.time === 'string') base.time = base.time.slice(0, 16);
  }
  // Ensure required string timestamps never exceed 64 chars
  for (const tsField of ['createdAt', 'updatedAt', 'timestamp', 'unlockedAt', 'startTime', 'endTime', 'completedAt', 'deletedAt']) {
    if (typeof base[tsField] === 'string' && (base[tsField] as string).length > 64) {
      base[tsField] = (base[tsField] as string).slice(0, 64);
    }
  }
  return pickAllowedKeys(base, ALLOWED_KEYS[collectionName]);
}

function cloneSignatureMap(src: SnapshotSignatureMap): SnapshotSignatureMap {
  return {
    modules: new Map(src.modules),
    sessions: new Map(src.sessions),
    chapters: new Map(src.chapters),
    exams: new Map(src.exams),
    studyLogs: new Map(src.studyLogs),
    activityLogs: new Map(src.activityLogs),
    achievements: new Map(src.achievements),
    settings: src.settings,
  };
}

/**
 * Diff-syncs a local BackupSnapshot into the user's private Firestore subcollections.
 * Only writes created/updated/deleted docs to minimize Firestore quota usage.
 */
export async function syncSnapshotDiffToFirestore(
  uid: string,
  nextSnap: BackupSnapshot,
  prevSignatures: SnapshotSignatureMap | null,
  onProgress?: (committedSignatures: SnapshotSignatureMap) => void
): Promise<SnapshotSignatureMap> {
  const nextSignatures = buildSignatureMap(nextSnap);
  const committedSignatures: SnapshotSignatureMap = prevSignatures
    ? cloneSignatureMap(prevSignatures)
    : {
        modules: new Map(),
        sessions: new Map(),
        chapters: new Map(),
        exams: new Map(),
        studyLogs: new Map(),
        activityLogs: new Map(),
        achievements: new Map(),
        settings: '',
      };

  const ops: Array<{
    kind: 'set' | 'delete';
    col: SyncCollectionKey | 'settings';
    id: string;
    sig?: string;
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
      if (typeof item.id !== 'string' || !VALID_ID_RE.test(item.id)) continue;
      const nextSig = nextMap.get(item.id);
      const prevSig = prevMap.get(item.id);
      if (prevSig === nextSig) continue;

      // Immutable append-only collections skip update ops if doc already existed
      if ((col === 'activityLogs' || col === 'achievements') && prevSig !== undefined) {
        continue;
      }

      ops.push({
        kind: 'set',
        col,
        id: item.id,
        sig: nextSig,
        path: `users/${uid}/${col}/${item.id}`,
        data: sanitizeRecordForFirestore(col, item, uid),
      });
    }

    if (prevSignatures) {
      for (const oldId of prevMap.keys()) {
        if (!VALID_ID_RE.test(oldId)) continue;
        if (!nextMap.has(oldId)) {
          ops.push({
            kind: 'delete',
            col,
            id: oldId,
            path: `users/${uid}/${col}/${oldId}`,
          });
        }
      }
    }
  }

  if (!prevSignatures || prevSignatures.settings !== nextSignatures.settings) {
    const rawSettings = stripUndefined(
      (nextSnap.settings ?? DEFAULT_SETTINGS) as unknown as Record<string, unknown>
    );
    rawSettings.id = 'default';
    rawSettings.ownerId = uid;
    rawSettings.serverUpdatedAt = serverTimestamp();
    if (typeof rawSettings.weeklyGoalHours === 'number') {
      rawSettings.weeklyGoalHours = Math.max(1, Math.min(168, rawSettings.weeklyGoalHours));
    }
    if (typeof rawSettings.defaultSessionMinutes === 'number') {
      rawSettings.defaultSessionMinutes = Math.max(
        15,
        Math.min(480, Math.round(rawSettings.defaultSessionMinutes))
      );
    }
    if (typeof rawSettings.pomodoroFocusMinutes === 'number') {
      rawSettings.pomodoroFocusMinutes = Math.max(
        5,
        Math.min(180, Math.round(rawSettings.pomodoroFocusMinutes))
      );
    }
    if (typeof rawSettings.pomodoroShortBreakMinutes === 'number') {
      rawSettings.pomodoroShortBreakMinutes = Math.max(
        1,
        Math.min(60, Math.round(rawSettings.pomodoroShortBreakMinutes))
      );
    }
    if (typeof rawSettings.pomodoroLongBreakMinutes === 'number') {
      rawSettings.pomodoroLongBreakMinutes = Math.max(
        5,
        Math.min(90, Math.round(rawSettings.pomodoroLongBreakMinutes))
      );
    }
    if (typeof rawSettings.maxAutoBackups === 'number') {
      rawSettings.maxAutoBackups = Math.max(
        1,
        Math.min(100, Math.round(rawSettings.maxAutoBackups))
      );
    }
    if (typeof rawSettings.lastBackupError === 'string') {
      rawSettings.lastBackupError = rawSettings.lastBackupError.slice(0, 500);
    }
    if (typeof rawSettings.lastAutoBackupAt === 'string') {
      rawSettings.lastAutoBackupAt = rawSettings.lastAutoBackupAt.slice(0, 64);
    }
    if (typeof rawSettings.updatedAt === 'string') {
      rawSettings.updatedAt = rawSettings.updatedAt.slice(0, 64);
    }
    ops.push({
      kind: 'set',
      col: 'settings',
      id: 'default',
      sig: nextSignatures.settings,
      path: `users/${uid}/settings/default`,
      data: pickAllowedKeys(rawSettings, ALLOWED_KEYS.settings),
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
      for (const op of chunk) {
        if (op.col === 'settings') {
          committedSignatures.settings = op.sig ?? nextSignatures.settings;
        } else if (op.kind === 'set' && op.sig !== undefined) {
          committedSignatures[op.col].set(op.id, op.sig);
        } else if (op.kind === 'delete') {
          committedSignatures[op.col].delete(op.id);
        }
      }
      onProgress?.(cloneSignatureMap(committedSignatures));
    } catch (error) {
      if (chunk.length === 1) {
        const only = chunk[0];
        handleFirestoreError(error, OperationType.WRITE, `${only.kind}:${only.path}`);
      }
      // Isolate the exact failing document in this chunk while committing valid siblings
      const failedOps: string[] = [];
      let firstError: unknown = error;
      for (const op of chunk) {
        const ref = doc(dbFirestore, op.path);
        try {
          if (op.kind === 'set' && op.data) {
            await setDoc(ref, op.data);
          } else if (op.kind === 'delete') {
            await deleteDoc(ref);
          }
          if (op.col === 'settings') {
            committedSignatures.settings = op.sig ?? nextSignatures.settings;
          } else if (op.kind === 'set' && op.sig !== undefined) {
            committedSignatures[op.col].set(op.id, op.sig);
          } else if (op.kind === 'delete') {
            committedSignatures[op.col].delete(op.id);
          }
          onProgress?.(cloneSignatureMap(committedSignatures));
        } catch (singleErr) {
          if (failedOps.length === 0) firstError = singleErr;
          failedOps.push(`${op.kind}:${op.path}`);
        }
      }
      if (failedOps.length > 0) {
        let diag = `[${failedOps.length}/${chunk.length} failed]`;
        try {
          const firstOp = chunk.find((c) => failedOps[0] === `${c.kind}:${c.path}`);
          const parentSnap = await getDoc(doc(dbFirestore, 'users', uid));
          const pData = parentSnap.exists() ? parentSnap.data() : null;
          diag += ` parent=${parentSnap.exists() ? 'yes' : 'no'}`;
          if (parentSnap.exists()) {
            diag += ` parentOwner=${pData?.ownerId === uid ? 'ok' : String(pData?.ownerId)}`;
          }
          if (firstOp && firstOp.kind === 'set') {
            const targetSnap = await getDoc(doc(dbFirestore, firstOp.path));
            diag += ` target=${targetSnap.exists() ? 'update' : 'create'}`;
            if (targetSnap.exists() && firstOp.data) {
              const ex = targetSnap.data();
              if ('createdAt' in ex && ex.createdAt !== firstOp.data.createdAt) {
                diag += ` createdAtMismatch(${String(ex.createdAt)}!=${String(firstOp.data.createdAt)})`;
              }
              if ('code' in ex && ex.code !== firstOp.data.code) {
                diag += ` codeMismatch`;
              }
              const extraKeys = Object.keys(firstOp.data).filter((k) => !(k in ex));
              const removedKeys = Object.keys(ex).filter((k) => !(k in firstOp.data!));
              if (extraKeys.length) diag += ` +keys:${extraKeys.join('|')}`;
              if (removedKeys.length) diag += ` -keys:${removedKeys.join('|')}`;
            }
          }
        } catch {
          diag += ' diagReadFailed';
        }
        handleFirestoreError(firstError, OperationType.WRITE, `${diag} :: ${failedOps.join(', ')}`);
      }
    }
  }

  return nextSignatures;
}
