import Dexie, { Table } from 'dexie';
import {
  AcademicModule,
  ActivityLog,
  BackupRecord,
  ChapterRecord,
  ExamRecord,
  PendingShiftProposal,
  PersistedTimerState,
  StudyLog,
  StudySession,
  UnlockedAchievement,
  UserSettings,
} from '../types';
import { DEFAULT_SETTINGS, FIXED_MODULES } from '../constants/modules';

export class StudyFlowDatabase extends Dexie {
  modules!: Table<AcademicModule, string>;
  sessions!: Table<StudySession, string>;
  chapters!: Table<ChapterRecord, string>;
  exams!: Table<ExamRecord, string>;
  studyLogs!: Table<StudyLog, string>;
  activityLogs!: Table<ActivityLog, string>;
  achievements!: Table<UnlockedAchievement, string>;
  settings!: Table<UserSettings, string>;
  backups!: Table<BackupRecord, string>;
  timerState!: Table<PersistedTimerState, string>;
  pendingProposals!: Table<PendingShiftProposal, string>;

  constructor() {
    super('StudyFlowDB');

    this.version(1).stores({
      modules: 'id, code',
      sessions: 'id, moduleId, type, activeDate, originalDate, status, isDeleted',
      chapters: 'id, moduleId, chapterNumber, status',
      exams: 'id, moduleId, date',
      studyLogs: 'id, sessionId, moduleId, startTime',
      activityLogs: 'id, action, moduleId, sessionId, timestamp',
      achievements: 'id, unlockedAt',
      settings: 'id',
      backups: 'id, type, status, createdAt',
      timerState: 'id',
      pendingProposals: 'id, createdAt',
    });
  }
}

export const db = new StudyFlowDatabase();

export function createInitialTimerState(settings: UserSettings): PersistedTimerState {
  const focusMinutes = settings.pomodoroEnabled
    ? settings.pomodoroFocusMinutes
    : settings.defaultSessionMinutes;
  return {
    id: 'active',
    status: 'idle',
    phase: 'focus',
    pomodoroEnabled: settings.pomodoroEnabled,
    targetSeconds: focusMinutes * 60,
    elapsedSeconds: 0,
    completedPomodoros: 0,
    startedAt: null,
    sessionId: null,
    moduleId: null,
    chapterNumber: null,
    notes: '',
    lastSavedAt: new Date().toISOString(),
  };
}

let initPromise: Promise<void> | null = null;

export function resetDatabaseInit(): void {
  initPromise = null;
}

/**
 * Initializes the IndexedDB database safely.
 * Starts with an EMPTY schedule (no fabricated sessions, exams, or study logs).
 * Only seeds the 6 fixed academic modules and default settings if missing.
 */
export async function initializeDatabase(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    await db.open();
    const now = new Date().toISOString();

    await db.transaction('rw', [db.modules, db.settings, db.timerState], async () => {
      const existingModules = await db.modules.count();
      if (existingModules === 0) {
        const modulesToSeed: AcademicModule[] = FIXED_MODULES.map((m) => ({
          id: m.id,
          name: m.name,
          code: m.code,
          color: m.color,
          totalChapters: m.defaultChapters,
          createdAt: now,
          updatedAt: now,
        }));
        await db.modules.bulkPut(modulesToSeed);
      } else {
        // Ensure all 6 fixed modules exist and preserve exact names/codes
        for (const m of FIXED_MODULES) {
          const current = await db.modules.get(m.id);
          if (!current) {
            await db.modules.put({
              id: m.id,
              name: m.name,
              code: m.code,
              color: m.color,
              totalChapters: m.defaultChapters,
              createdAt: now,
              updatedAt: now,
            });
          }
        }
      }

      const existingSettings = await db.settings.get('default');
      const settingsToUse = existingSettings ?? { ...DEFAULT_SETTINGS, updatedAt: now };
      if (!existingSettings) {
        await db.settings.put(settingsToUse);
      }

      const existingTimer = await db.timerState.get('active');
      if (!existingTimer) {
        await db.timerState.put(createInitialTimerState(settingsToUse));
      } else if (existingTimer.status === 'running') {
        // CRITICAL RULE: Timer does NOT continue running when closed/refreshed.
        // Restore as paused without adding any absent elapsed time.
        await db.timerState.put({
          ...existingTimer,
          status: 'paused',
          lastSavedAt: now,
        });
      }
    });
  })();

  return initPromise;
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
