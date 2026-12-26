import { db, createInitialTimerState, generateId } from '../db/database';
import { BackupRecord, BackupSnapshot } from '../types';
import { DEFAULT_SETTINGS, SCHEMA_VERSION } from '../constants/modules';
import { logActivity } from './activityService';
import { createProjectFolderBackup } from './fileSyncService';

export async function buildBackupSnapshot(): Promise<BackupSnapshot> {
  const [
    modules,
    sessions,
    chapters,
    exams,
    studyLogs,
    activityLogs,
    achievements,
    settings,
  ] = await Promise.all([
    db.modules.toArray(),
    db.sessions.toArray(),
    db.chapters.toArray(),
    db.exams.toArray(),
    db.studyLogs.toArray(),
    db.activityLogs.toArray(),
    db.achievements.toArray(),
    db.settings.get('default'),
  ]);

  return {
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
    settings: settings ?? { ...DEFAULT_SETTINGS, updatedAt: new Date().toISOString() },
  };
}

export async function createLocalBackup(
  type: 'manual' | 'auto' | 'pre_restore'
): Promise<BackupRecord> {
  const now = new Date().toISOString();
  try {
    const snapshot = await buildBackupSnapshot();
    const payloadJson = JSON.stringify(snapshot);
    const record: BackupRecord = {
      id: generateId('bkp'),
      type,
      status: 'success',
      createdAt: now,
      recordCount: {
        sessions: snapshot.sessions.filter((s) => !s.isDeleted).length,
        chapters: snapshot.chapters.length,
        exams: snapshot.exams.length,
        studyLogs: snapshot.studyLogs.length,
        activityLogs: snapshot.activityLogs.length,
        achievements: snapshot.achievements.length,
      },
      payloadJson,
    };

    await db.backups.put(record);
    // Also mirror the backup file into the project folder (data/backups/)
    createProjectFolderBackup(snapshot).catch(() => {});

    // Prune older auto backups ONLY after the new backup succeeded safely
    if (type === 'auto') {
      const settings = await db.settings.get('default');
      const maxKeep = Math.max(3, settings?.maxAutoBackups ?? 10);
      const autos = (await db.backups.where('type').equals('auto').toArray()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      if (autos.length > maxKeep) {
        const toDelete = autos.slice(maxKeep).map((b) => b.id);
        await db.backups.bulkDelete(toDelete);
      }
      if (settings) {
        await db.settings.put({
          ...settings,
          lastAutoBackupAt: now,
          lastBackupError: null,
          updatedAt: now,
        });
      }
    }

    if (type === 'manual') {
      await logActivity({
        action: 'backup_created',
        description: `Manual local backup created (${record.recordCount.sessions} sessions, ${record.recordCount.exams} exams)`,
      });
    }

    return record;
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown backup error';
    const settings = await db.settings.get('default');
    if (settings) {
      await db.settings.put({
        ...settings,
        lastBackupError: errorMessage,
        updatedAt: now,
      });
    }
    const failed: BackupRecord = {
      id: generateId('bkp_err'),
      type,
      status: 'failed',
      errorMessage,
      createdAt: now,
      recordCount: {
        sessions: 0,
        chapters: 0,
        exams: 0,
        studyLogs: 0,
        activityLogs: 0,
        achievements: 0,
      },
      payloadJson: '',
    };
    await db.backups.put(failed);
    throw err;
  }
}

export async function maybeRunAutoBackup(reason: 'interval' | 'change' = 'interval'): Promise<void> {
  const settings = await db.settings.get('default');
  if (!settings || settings.backupFrequency === 'off') return;

  if (reason === 'change' && settings.backupFrequency === 'on_change') {
    await createLocalBackup('auto');
    return;
  }

  if (settings.backupFrequency === 'hourly' || settings.backupFrequency === 'daily') {
    const last = settings.lastAutoBackupAt ? new Date(settings.lastAutoBackupAt).getTime() : 0;
    const elapsedMs = Date.now() - last;
    const thresholdMs =
      settings.backupFrequency === 'hourly' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    if (elapsedMs >= thresholdMs) {
      await createLocalBackup('auto');
    }
  }
}

export function validateBackupJson(jsonText: string): {
  valid: boolean;
  snapshot?: BackupSnapshot;
  error?: string;
} {
  try {
    const data = JSON.parse(jsonText) as Partial<BackupSnapshot>;
    if (!data || typeof data !== 'object') {
      return { valid: false, error: 'Root payload is not an object.' };
    }
    if (data.app !== 'StudyFlow') {
      return { valid: false, error: 'File is not a valid StudyFlow backup.' };
    }
    if (typeof data.schemaVersion !== 'number' || data.schemaVersion > SCHEMA_VERSION) {
      return { valid: false, error: 'Unsupported backup schema version.' };
    }
    const arrayKeys: Array<keyof BackupSnapshot> = [
      'modules',
      'sessions',
      'chapters',
      'exams',
      'studyLogs',
      'activityLogs',
      'achievements',
    ];
    for (const k of arrayKeys) {
      if (!Array.isArray(data[k])) {
        return { valid: false, error: `Missing or invalid "${String(k)}" array.` };
      }
    }
    return { valid: true, snapshot: data as BackupSnapshot };
  } catch {
    return { valid: false, error: 'File is not valid JSON.' };
  }
}

export async function restoreFromSnapshot(
  snapshot: BackupSnapshot,
  source: 'backup_restored' | 'data_imported'
): Promise<void> {
  // Always create a pre-restore safety backup first
  await createLocalBackup('pre_restore');

  await db.transaction(
    'rw',
    [
      db.modules,
      db.sessions,
      db.chapters,
      db.exams,
      db.studyLogs,
      db.activityLogs,
      db.achievements,
      db.settings,
      db.pendingProposals,
    ],
    async () => {
      const [existingModules, existingSessions, existingExams] = await Promise.all([
        db.modules.toArray(),
        db.sessions.toArray(),
        db.exams.toArray(),
      ]);
      const existingModMap = new Map(existingModules.map((m) => [m.id, m]));
      const existingSessMap = new Map(existingSessions.map((s) => [s.id, s]));
      const existingExamMap = new Map(existingExams.map((e) => [e.id, e]));

      const safeModules = snapshot.modules.map((m) => {
        const prev = existingModMap.get(m.id);
        return prev ? { ...m, code: prev.code, createdAt: prev.createdAt } : m;
      });
      const safeSessions = snapshot.sessions.map((s) => {
        const prev = existingSessMap.get(s.id);
        return prev
          ? {
              ...s,
              type: prev.type,
              originalDate: prev.originalDate,
              originalPeriod: prev.originalPeriod,
              createdAt: prev.createdAt,
            }
          : s;
      });
      const safeExams = snapshot.exams.map((e) => {
        const prev = existingExamMap.get(e.id);
        return prev ? { ...e, createdAt: prev.createdAt } : e;
      });

      await Promise.all([
        db.modules.clear(),
        db.sessions.clear(),
        db.chapters.clear(),
        db.exams.clear(),
        db.studyLogs.clear(),
        db.activityLogs.clear(),
        db.achievements.clear(),
        db.pendingProposals.clear(),
      ]);

      await db.modules.bulkPut(safeModules);
      await db.sessions.bulkPut(safeSessions);
      await db.chapters.bulkPut(snapshot.chapters);
      await db.exams.bulkPut(safeExams);
      await db.studyLogs.bulkPut(snapshot.studyLogs);
      await db.activityLogs.bulkPut(snapshot.activityLogs);
      await db.achievements.bulkPut(snapshot.achievements);
      if (snapshot.settings) {
        await db.settings.put({
          ...DEFAULT_SETTINGS,
          ...snapshot.settings,
          id: 'default',
          updatedAt: new Date().toISOString(),
        });
      }
    }
  );

  await logActivity({
    action: source,
    description:
      source === 'data_imported'
        ? `Imported StudyFlow backup (${snapshot.sessions.length} sessions, ${snapshot.exams.length} exams)`
        : `Restored local backup (${snapshot.sessions.length} sessions, ${snapshot.exams.length} exams)`,
  });
}

export function downloadBackupFile(snapshot: BackupSnapshot): void {
  const json = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `studyflow-backup-${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function resetAllDataSafely(): Promise<void> {
  // Always keep a pre-reset safety backup in IndexedDB
  await createLocalBackup('pre_restore');
  const settings = (await db.settings.get('default')) ?? {
    ...DEFAULT_SETTINGS,
    updatedAt: new Date().toISOString(),
  };

  await db.transaction(
    'rw',
    [
      db.sessions,
      db.chapters,
      db.exams,
      db.studyLogs,
      db.activityLogs,
      db.achievements,
      db.pendingProposals,
      db.timerState,
    ],
    async () => {
      await Promise.all([
        db.sessions.clear(),
        db.chapters.clear(),
        db.exams.clear(),
        db.studyLogs.clear(),
        db.activityLogs.clear(),
        db.achievements.clear(),
        db.pendingProposals.clear(),
      ]);
      await db.timerState.put(createInitialTimerState(settings));
    }
  );

  await logActivity({
    action: 'data_reset',
    description: 'All study data was reset to a clean empty workspace.',
  });
}
