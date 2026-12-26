import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AcademicModule,
  ActivityLog,
  BackupRecord,
  ChapterRecord,
  ChapterStatus,
  ExamRecord,
  PageId,
  PendingShiftProposal,
  PersistedTimerState,
  ProposedShift,
  SessionPeriod,
  SessionType,
  StudyLog,
  StudySession,
  TimerPhase,
  ToastMessage,
  UnlockedAchievement,
  UserSettings,
} from '../types';
import { DEFAULT_SETTINGS, ACHIEVEMENTS_CATALOG } from '../constants/modules';
import { createInitialTimerState, db, generateId, initializeDatabase, resetDatabaseInit } from '../db/database';
import { getTranslator } from '../locales';
import { logActivity } from '../services/activityService';
import {
  computeAutoAdvancement,
  findDuplicateChapters,
  getSessionDisplayLabel,
} from '../services/schedulerEngine';
import { syncUnlockedAchievements } from '../services/achievementService';
import { buildBackupSnapshot, maybeRunAutoBackup } from '../services/backupService';
import {
  fetchProjectFileSnapshot,
  FileStorageStatus,
  saveProjectFileSnapshot,
} from '../services/fileSyncService';
import {
  buildSignatureMap,
  CloudSyncStatus,
  ensureUserWorkspaceDocs,
  loadUserCloudSnapshot,
  SnapshotSignatureMap,
  syncSnapshotDiffToFirestore,
} from '../services/firestoreSyncService';
import { useAuth } from './AuthContext';

export interface CreateSessionInput {
  moduleId: string | null;
  type: SessionType;
  chapters: number[];
  title?: string;
  date: string;
  period: SessionPeriod;
  plannedDurationMinutes: number;
  notes: string;
}

export interface UpdateSessionInput {
  id: string;
  moduleId: string | null;
  chapters: number[];
  title?: string;
  activeDate: string;
  activePeriod: SessionPeriod;
  plannedDurationMinutes: number;
  notes: string;
}

interface AppContextValue {
  ready: boolean;
  page: PageId;
  setPage: (p: PageId) => void;
  t: (key: string) => string;
  modules: AcademicModule[];
  sessions: StudySession[];
  chapters: ChapterRecord[];
  exams: ExamRecord[];
  studyLogs: StudyLog[];
  activityLogs: ActivityLog[];
  achievements: UnlockedAchievement[];
  settings: UserSettings;
  backups: BackupRecord[];
  pendingProposals: PendingShiftProposal[];
  timer: PersistedTimerState;
  timerWasRestoredPaused: boolean;
  dismissTimerRestoredBanner: () => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (type: ToastMessage['type'], title: string, description?: string) => void;
  reloadAll: () => Promise<void>;
  projectStorage: FileStorageStatus;
  cloudSync: CloudSyncStatus;
  flushCloudSync: () => Promise<void>;

  // Modal triggers
  openAddSession: (defaults?: { date?: string; period?: SessionPeriod; moduleId?: string; type?: SessionType }) => void;
  openSessionDetail: (session: StudySession) => void;
  sessionModalState: {
    open: boolean;
    mode: 'add' | 'edit';
    session?: StudySession;
    defaults?: { date?: string; period?: SessionPeriod; moduleId?: string; type?: SessionType };
  };
  closeSessionModal: () => void;
  openEditSession: (session: StudySession) => void;
  detailSession: StudySession | null;
  closeSessionDetail: () => void;
  examModalState: { open: boolean; exam?: ExamRecord };
  openExamModal: (exam?: ExamRecord) => void;
  closeExamModal: () => void;
  previewProposal: PendingShiftProposal | null;
  setPreviewProposal: (p: PendingShiftProposal | null) => void;
  deleteTarget: StudySession | null;
  requestDeleteSession: (session: StudySession) => void;
  cancelDeleteSession: () => void;
  confirmDeleteSession: (sessionId: string) => Promise<void>;

  // Actions
  createSession: (input: CreateSessionInput) => Promise<{ ok: boolean; error?: string }>;
  updateSession: (input: UpdateSessionInput) => Promise<{ ok: boolean; error?: string }>;
  completeSession: (
    sessionId: string,
    actualMinutes: number,
    chapterNumbersToComplete: number[],
    checkAdvancement: boolean,
    notes?: string
  ) => Promise<void>;
  markSessionMissed: (sessionId: string, reason?: string) => Promise<void>;
  postponeSession: (
    sessionId: string,
    newDate: string,
    newPeriod: SessionPeriod,
    reason?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  applyProposedShifts: (shifts: ProposedShift[], proposalId?: string) => Promise<void>;
  dismissProposal: (proposalId: string) => Promise<void>;
  scanForAdvancements: () => Promise<void>;
  setChapterStatus: (moduleId: string, chapterNumber: number, status: ChapterStatus) => Promise<void>;
  updateModuleTotalChapters: (moduleId: string, totalChapters: number) => Promise<void>;
  saveExam: (input: { id?: string; moduleId: string; date: string; time: string; location?: string; notes?: string }) => Promise<void>;
  deleteExam: (examId: string) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;

  // Timer actions
  startTimer: () => Promise<void>;
  pauseTimer: () => Promise<void>;
  resumeTimer: () => Promise<void>;
  stopAndLogTimer: () => Promise<void>;
  resetTimer: () => Promise<void>;
  setTimerPhase: (phase: TimerPhase) => Promise<void>;
  setTimerPomodoroMode: (enabled: boolean) => Promise<void>;
  linkTimerContext: (ctx: { moduleId?: string | null; sessionId?: string | null; chapterNumber?: number | null; notes?: string }) => Promise<void>;
  openSessionInTimer: (session: StudySession) => Promise<void>;
  addManualStudyLog: (input: { moduleId: string | null; sessionId: string | null; chapterNumber: number | null; durationMinutes: number; notes?: string }) => Promise<void>;
  unlockBannerId: string | null;
  clearUnlockBanner: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState<PageId>('dashboard');

  const [modules, setModules] = useState<AcademicModule[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [chapters, setChapters] = useState<ChapterRecord[]>([]);
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [studyLogs, setStudyLogs] = useState<StudyLog[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [achievements, setAchievements] = useState<UnlockedAchievement[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [pendingProposals, setPendingProposals] = useState<PendingShiftProposal[]>([]);
  const [timer, setTimer] = useState<PersistedTimerState>(createInitialTimerState(DEFAULT_SETTINGS));
  const [timerWasRestoredPaused, setTimerWasRestoredPaused] = useState(false);
  const [projectStorage, setProjectStorage] = useState<FileStorageStatus>({
    available: false,
    filePath: 'data/studyflow-db.json',
    updatedAt: null,
    sizeBytes: 0,
  });
  const [cloudSync, setCloudSync] = useState<CloudSyncStatus>({
    connected: false,
    syncing: false,
    lastSyncedAt: null,
    error: null,
  });
  const syncInFlightRef = useRef(false);
  const hydratingFromFileRef = useRef(false);
  const cloudSignaturesRef = useRef<SnapshotSignatureMap | null>(null);
  const cloudModuleMetaRef = useRef<Map<string, { code: AcademicModule['code']; createdAt: string }>>(new Map());
  const cloudSyncTimerRef = useRef<number | null>(null);
  const cloudSyncInFlightRef = useRef(false);
  const cloudReadyRef = useRef(false);
  const activeUidRef = useRef<string | null>(user?.uid ?? null);
  activeUidRef.current = user?.uid ?? null;

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [unlockBannerId, setUnlockBannerId] = useState<string | null>(null);

  const [sessionModalState, setSessionModalState] = useState<AppContextValue['sessionModalState']>({
    open: false,
    mode: 'add',
  });
  const [detailSessionId, setDetailSessionId] = useState<string | null>(null);
  const [examModalState, setExamModalState] = useState<{ open: boolean; exam?: ExamRecord }>({
    open: false,
  });
  const [previewProposal, setPreviewProposal] = useState<PendingShiftProposal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudySession | null>(null);
  const isDeletingRef = useRef(false);

  const timerRef = useRef(timer);
  timerRef.current = timer;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const t = useMemo(() => getTranslator(settings.language), [settings.language]);
  const tRef = useRef(t);
  tRef.current = t;

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const runCloudDiffSync = useCallback(async (): Promise<void> => {
    const uid = activeUidRef.current;
    if (!uid || !cloudReadyRef.current || cloudSyncInFlightRef.current) return;
    cloudSyncInFlightRef.current = true;
    setCloudSync((prev) => ({ ...prev, syncing: true, error: null }));
    try {
      const snap = await buildBackupSnapshot();
      // Always preserve immutable cloud module code & createdAt timestamps
      if (cloudModuleMetaRef.current.size > 0) {
        snap.modules = snap.modules.map((m) => {
          const meta = cloudModuleMetaRef.current.get(m.id);
          return meta ? { ...m, code: meta.code, createdAt: meta.createdAt } : m;
        });
      }
      const nextSigs = await syncSnapshotDiffToFirestore(
        uid,
        snap,
        cloudSignaturesRef.current,
        (committed) => {
          cloudSignaturesRef.current = committed;
        }
      );
      cloudSignaturesRef.current = nextSigs;
      for (const m of snap.modules) {
        if (!cloudModuleMetaRef.current.has(m.id)) {
          cloudModuleMetaRef.current.set(m.id, { code: m.code, createdAt: m.createdAt });
        }
      }
      setCloudSync({
        connected: true,
        syncing: false,
        lastSyncedAt: new Date().toISOString(),
        error: null,
      });
    } catch (err) {
      setCloudSync((prev) => ({
        ...prev,
        syncing: false,
        error: err instanceof Error ? err.message : 'Cloud sync failed',
      }));
    } finally {
      cloudSyncInFlightRef.current = false;
    }
  }, []);

  const flushCloudSync = useCallback(async () => {
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }
    await runCloudDiffSync();
  }, [runCloudDiffSync]);

  const reloadAll = useCallback(async () => {
    const [
      mods,
      sess,
      chaps,
      exs,
      sLogs,
      aLogs,
      achs,
      sets,
      bkps,
      props,
      tmr,
    ] = await Promise.all([
      db.modules.toArray(),
      db.sessions.toArray(),
      db.chapters.toArray(),
      db.exams.toArray(),
      db.studyLogs.orderBy('startTime').reverse().toArray(),
      db.activityLogs.orderBy('timestamp').reverse().toArray(),
      db.achievements.toArray(),
      db.settings.get('default'),
      db.backups.orderBy('createdAt').reverse().toArray(),
      db.pendingProposals.orderBy('createdAt').reverse().toArray(),
      db.timerState.get('active'),
    ]);

    setModules(mods);
    setSessions(sess);
    setChapters(chaps);
    setExams(exs.sort((a, b) => a.date.localeCompare(b.date)));
    setStudyLogs(sLogs);
    setActivityLogs(aLogs);
    setAchievements(achs);
    if (sets) setSettings(sets);
    setBackups(bkps);
    setPendingProposals(props);
    if (tmr) setTimer(tmr);

    // Push updated snapshot into project folder file (data/studyflow-db.json) when server is present
    if (!hydratingFromFileRef.current && !syncInFlightRef.current) {
      syncInFlightRef.current = true;
      buildBackupSnapshot()
        .then((snap) => saveProjectFileSnapshot(snap))
        .then((res) => {
          if (res.ok) {
            setProjectStorage({
              available: true,
              filePath: 'data/studyflow-db.json',
              updatedAt: res.updatedAt ?? new Date().toISOString(),
              sizeBytes: res.sizeBytes ?? 0,
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          syncInFlightRef.current = false;
        });
    }

    // Debounced diff-sync to private Firebase Firestore subcollections
    if (!hydratingFromFileRef.current && cloudReadyRef.current && activeUidRef.current) {
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
      cloudSyncTimerRef.current = window.setTimeout(() => {
        cloudSyncTimerRef.current = null;
        void runCloudDiffSync();
      }, 800);
    }
  }, [runCloudDiffSync]);

  // Initialize IndexedDB & synchronize with authenticated user's private Firestore workspace
  useEffect(() => {
    if (!user) return;
    let active = true;
    const uid = user.uid;

    (async () => {
      await db.open();
      const rawTimer = await db.timerState.get('active');
      const wasRunningBeforeReload = rawTimer?.status === 'running';

      // Guard against cross-account leakage on shared browsers
      let prevUid: string | null = null;
      try {
        prevUid = localStorage.getItem('sf_active_uid');
      } catch {
        prevUid = null;
      }
      const isDifferentUser = Boolean(prevUid && prevUid !== uid);

      if (isDifferentUser) {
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
            db.backups,
            db.pendingProposals,
            db.timerState,
          ],
          async () => {
            await Promise.all([
              db.modules.clear(),
              db.sessions.clear(),
              db.chapters.clear(),
              db.exams.clear(),
              db.studyLogs.clear(),
              db.activityLogs.clear(),
              db.achievements.clear(),
              db.settings.clear(),
              db.backups.clear(),
              db.pendingProposals.clear(),
              db.timerState.clear(),
            ]);
          }
        );
        resetDatabaseInit();
      }

      try {
        localStorage.setItem('sf_active_uid', uid);
      } catch {
        // Ignore storage errors
      }

      await initializeDatabase();

      // Hydrate from project folder file ONLY on first sign-in with same/no previous owner
      const canUseLocalFileForMigration = !isDifferentUser;
      const hydrateIndexedDb = async (data: {
        modules: AcademicModule[];
        sessions: StudySession[];
        chapters: ChapterRecord[];
        exams: ExamRecord[];
        studyLogs: StudyLog[];
        activityLogs: ActivityLog[];
        achievements: UnlockedAchievement[];
        settings?: UserSettings;
      }) => {
        hydratingFromFileRef.current = true;
        try {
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
            ],
            async () => {
              if (data.modules.length > 0) {
                await db.modules.clear();
                await db.modules.bulkPut(data.modules);
              }
              await Promise.all([
                db.sessions.clear(),
                db.chapters.clear(),
                db.exams.clear(),
                db.studyLogs.clear(),
                db.activityLogs.clear(),
                db.achievements.clear(),
              ]);
              await db.sessions.bulkPut(data.sessions);
              await db.chapters.bulkPut(data.chapters);
              await db.exams.bulkPut(data.exams);
              await db.studyLogs.bulkPut(data.studyLogs);
              await db.activityLogs.bulkPut(data.activityLogs);
              await db.achievements.bulkPut(data.achievements);
              if (data.settings) {
                await db.settings.put({
                  ...DEFAULT_SETTINGS,
                  ...data.settings,
                  id: 'default',
                });
              }
            }
          );
        } finally {
          hydratingFromFileRef.current = false;
        }
      };

      // Try loading private cloud data from Firestore first (source of truth across devices)
      try {
        await ensureUserWorkspaceDocs(user);
        const cloud = await loadUserCloudSnapshot(uid);
        const modMeta = new Map<string, { code: AcademicModule['code']; createdAt: string }>();
        for (const m of cloud.snapshot.modules) {
          modMeta.set(m.id, { code: m.code, createdAt: m.createdAt });
        }
        cloudModuleMetaRef.current = modMeta;

        const cloudSigs = buildSignatureMap(cloud.snapshot);
        if (!cloud.hasSettingsDoc) {
          cloudSigs.settings = '';
        }

        if (cloud.hasCloudData) {
          // Cloud is the source of truth: hydrate locally and diff only missing docs (zero redundant writes)
          await hydrateIndexedDb(cloud.snapshot);
          const hydratedLocal = await buildBackupSnapshot();
          cloudSignaturesRef.current = await syncSnapshotDiffToFirestore(
            uid,
            hydratedLocal,
            cloudSigs,
            (committed) => {
              cloudSignaturesRef.current = committed;
            }
          );
        } else {
          // Empty cloud workspace: safely migrate any existing local data once
          let migratedFromFile = false;
          if (canUseLocalFileForMigration) {
            const remote = await fetchProjectFileSnapshot();
            if (remote.available && remote.exists && remote.data) {
              await hydrateIndexedDb(remote.data);
              migratedFromFile = true;
              if (active) {
                setProjectStorage({
                  available: true,
                  filePath: 'data/studyflow-db.json',
                  updatedAt: remote.updatedAt,
                  sizeBytes: 0,
                });
              }
            }
          }

          // Preserve existing cloud modules' immutable createdAt timestamps (and settings if not migrated)
          if (cloud.snapshot.modules.length > 0) {
            const cloudModById = new Map(cloud.snapshot.modules.map((m) => [m.id, m]));
            const localMods = await db.modules.toArray();
            const mergedMods = localMods.map((localMod) => {
              const cloudMod = cloudModById.get(localMod.id);
              return cloudMod
                ? {
                    ...localMod,
                    createdAt: cloudMod.createdAt,
                  }
                : localMod;
            });
            await db.modules.bulkPut(mergedMods);
          }

          if (!migratedFromFile && cloud.hasSettingsDoc) {
            await db.settings.put({
              ...DEFAULT_SETTINGS,
              ...cloud.snapshot.settings,
              id: 'default',
            });
          }

          const initialLocal = await buildBackupSnapshot();
          cloudSignaturesRef.current = await syncSnapshotDiffToFirestore(
            uid,
            initialLocal,
            cloud.hasAnyDocs ? cloudSigs : null,
            (committed) => {
              cloudSignaturesRef.current = committed;
            }
          );
        }

        cloudReadyRef.current = true;
        if (active) {
          setCloudSync({
            connected: true,
            syncing: false,
            lastSyncedAt: new Date().toISOString(),
            error: null,
          });
        }
      } catch (err) {
        if (active) {
          setCloudSync({
            connected: false,
            syncing: false,
            lastSyncedAt: null,
            error: err instanceof Error ? err.message : 'Unable to reach Firebase Firestore',
          });
        }
      }

      if (!active) return;
      hydratingFromFileRef.current = true;
      try {
        await reloadAll();
      } finally {
        hydratingFromFileRef.current = false;
      }

      if (wasRunningBeforeReload && !isDifferentUser) {
        setTimerWasRestoredPaused(true);
      }
      setReady(true);

      // Run auto backup if due
      maybeRunAutoBackup('interval').catch(() => {});
    })();
    return () => {
      active = false;
      cloudReadyRef.current = false;
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
    };
  }, [reloadAll, user]);

  // Sync theme, lang, and direction on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = settings.language;
    root.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
  }, [settings.theme, settings.language]);

  // Periodic auto-backup check every 10 minutes
  useEffect(() => {
    if (!ready) return;
    const interval = window.setInterval(() => {
      maybeRunAutoBackup('interval').catch(() => {});
    }, 10 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [ready]);

  // Persist timer safely on unload (never leave status running? Actually initializeDatabase pauses it too!)
  useEffect(() => {
    const handleBeforeUnload = () => {
      const cur = timerRef.current;
      if (cur.status === 'running') {
        db.timerState
          .put({
            ...cur,
            status: 'paused',
            lastSavedAt: new Date().toISOString(),
          })
          .catch(() => {});
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const checkAchievementsAndNotify = useCallback(async () => {
    const unlockedIds = await syncUnlockedAchievements();
    if (unlockedIds.length > 0) {
      const firstId = unlockedIds[0];
      const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === firstId);
      setUnlockBannerId(firstId);
      if (def) {
        pushToast(
          'success',
          tRef.current('ach.unlockedToast'),
          `${tRef.current(def.titleKey)} (+${def.xpReward} XP)`
        );
      }
    }
  }, [pushToast]);

  // Timer ticking loop — strictly increments 1s only while actively running in foreground
  useEffect(() => {
    if (!ready || timer.status !== 'running') return;
    const interval = window.setInterval(() => {
      setTimer((prev) => {
        if (prev.status !== 'running') return prev;
        const nextElapsed = prev.elapsedSeconds + 1;
        const updated: PersistedTimerState = {
          ...prev,
          elapsedSeconds: nextElapsed,
          lastSavedAt: new Date().toISOString(),
        };
        // Persist every tick so refresh never loses active seconds AND never adds absent time
        db.timerState.put(updated).catch(() => {});

        // Handle Pomodoro phase completion
        if (prev.pomodoroEnabled && nextElapsed >= prev.targetSeconds) {
          window.setTimeout(() => {
            handlePomodoroComplete(updated);
          }, 0);
          return { ...updated, status: 'paused' };
        }
        return updated;
      });
    }, 1000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, timer.status]);

  const handlePomodoroComplete = useCallback(
    async (snap: PersistedTimerState) => {
      const now = new Date().toISOString();
      const s = settingsRef.current;

      if (snap.phase === 'focus') {
        const log: StudyLog = {
          id: generateId('log'),
          sessionId: snap.sessionId,
          moduleId: snap.moduleId,
          chapterNumber: snap.chapterNumber,
          startTime: snap.startedAt ?? now,
          endTime: now,
          durationSeconds: snap.elapsedSeconds,
          mode: 'pomodoro',
          notes: snap.notes || 'Pomodoro focus completed',
          createdAt: now,
        };
        await db.studyLogs.put(log);
        await logActivity({
          action: 'timer_completed',
          moduleId: snap.moduleId,
          sessionId: snap.sessionId,
          description: `Completed Pomodoro focus (${Math.round(snap.elapsedSeconds / 60)} min)`,
          newValue: { durationMinutes: Math.round(snap.elapsedSeconds / 60) },
        });
        await checkAchievementsAndNotify();

        const completedCount = snap.completedPomodoros + 1;
        const nextPhase: TimerPhase = completedCount % 4 === 0 ? 'long_break' : 'short_break';
        const nextTarget =
          (nextPhase === 'long_break' ? s.pomodoroLongBreakMinutes : s.pomodoroShortBreakMinutes) *
          60;

        await db.timerState.put({
          ...snap,
          status: 'idle',
          phase: nextPhase,
          targetSeconds: nextTarget,
          elapsedSeconds: 0,
          completedPomodoros: completedCount,
          startedAt: null,
          lastSavedAt: now,
        });
        pushToast('success', tRef.current('timer.sessionSaved'), nextPhase === 'long_break' ? tRef.current('timer.longBreak') : tRef.current('timer.shortBreak'));
      } else {
        await db.timerState.put({
          ...snap,
          status: 'idle',
          phase: 'focus',
          targetSeconds: s.pomodoroFocusMinutes * 60,
          elapsedSeconds: 0,
          startedAt: null,
          lastSavedAt: now,
        });
        pushToast('info', tRef.current('timer.focus'), tRef.current('timer.start'));
      }
      await reloadAll();
    },
    [checkAchievementsAndNotify, pushToast, reloadAll]
  );

  // Modal helpers
  const detailSession = useMemo(
    () => (detailSessionId ? sessions.find((s) => s.id === detailSessionId && !s.isDeleted) ?? null : null),
    [detailSessionId, sessions]
  );

  const openAddSession = useCallback(
    (defaults?: { date?: string; period?: SessionPeriod; moduleId?: string; type?: SessionType }) => {
      setSessionModalState({ open: true, mode: 'add', defaults });
    },
    []
  );

  const openEditSession = useCallback((session: StudySession) => {
    setDetailSessionId(null);
    setSessionModalState({ open: true, mode: 'edit', session });
  }, []);

  const closeSessionModal = useCallback(() => {
    setSessionModalState({ open: false, mode: 'add' });
  }, []);

  const openSessionDetail = useCallback((session: StudySession) => {
    setDetailSessionId(session.id);
  }, []);

  const closeSessionDetail = useCallback(() => {
    setDetailSessionId(null);
  }, []);

  const openExamModal = useCallback((exam?: ExamRecord) => {
    setExamModalState({ open: true, exam });
  }, []);

  const closeExamModal = useCallback(() => {
    setExamModalState({ open: false });
  }, []);

  const requestDeleteSession = useCallback((session: StudySession) => {
    setDetailSessionId(null);
    setDeleteTarget(session);
  }, []);

  const cancelDeleteSession = useCallback(() => {
    if (isDeletingRef.current) return;
    setDeleteTarget(null);
  }, []);

  // --- CRUD Actions ---
  const createSession = useCallback(
    async (input: CreateSessionInput): Promise<{ ok: boolean; error?: string }> => {
      const allSessions = await db.sessions.toArray();
      const allModules = await db.modules.toArray();

      if (input.type !== 'flex' && input.type !== 'blocked' && !input.moduleId) {
        return { ok: false, error: tRef.current('sessionModal.errModuleRequired') };
      }

      if (input.type === 'chapter') {
        if (input.chapters.length === 0) {
          return { ok: false, error: tRef.current('sessionModal.errChaptersRequired') };
        }
        const mod = allModules.find((m) => m.id === input.moduleId);
        if (mod && input.chapters.some((c) => c < 1 || c > mod.totalChapters)) {
          return {
            ok: false,
            error: `${tRef.current('sessionModal.errChapterRange')} ${mod.totalChapters}.`,
          };
        }
        const dups = findDuplicateChapters(allSessions, input.moduleId!, input.chapters);
        if (dups.length > 0) {
          return {
            ok: false,
            error: `${tRef.current('sessionModal.errChapterDuplicate')} ${dups.join(', ')}`,
          };
        }
      }

      const slotTaken = allSessions.some(
        (s) => !s.isDeleted && s.activeDate === input.date && s.activePeriod === input.period
      );
      if (slotTaken) {
        return { ok: false, error: tRef.current('sessionModal.errSlotConflict') };
      }

      const now = new Date().toISOString();
      const newSession: StudySession = {
        id: generateId('sess'),
        moduleId: input.type === 'blocked' ? null : input.moduleId,
        type: input.type,
        chapters: input.type === 'chapter' ? [...new Set(input.chapters)].sort((a, b) => a - b) : [],
        title: input.title?.trim() || undefined,
        originalDate: input.date,
        originalPeriod: input.period,
        activeDate: input.date,
        activePeriod: input.period,
        status: 'planned',
        plannedDurationMinutes: input.type === 'blocked' ? 0 : Math.max(15, input.plannedDurationMinutes || 90),
        notes: input.notes.trim(),
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
      };

      await db.sessions.put(newSession);
      const label = getSessionDisplayLabel(newSession, allModules);
      await logActivity({
        action: input.type === 'flex' && input.moduleId ? 'flex_assigned' : 'session_created',
        moduleId: newSession.moduleId,
        sessionId: newSession.id,
        description: `Created ${label} on ${newSession.originalDate} (${newSession.originalPeriod})`,
        newValue: {
          type: newSession.type,
          chapters: newSession.chapters,
          date: newSession.originalDate,
          period: newSession.originalPeriod,
        },
      });

      await maybeRunAutoBackup('change').catch(() => {});
      await reloadAll();
      pushToast('success', tRef.current('history.action.session_created'), label);
      return { ok: true };
    },
    [pushToast, reloadAll]
  );

  const updateSession = useCallback(
    async (input: UpdateSessionInput): Promise<{ ok: boolean; error?: string }> => {
      const existing = await db.sessions.get(input.id);
      if (!existing || existing.isDeleted) return { ok: false, error: 'Session not found.' };

      const allSessions = await db.sessions.toArray();
      const allModules = await db.modules.toArray();

      // STRICT RULE: Session type never changes
      if (existing.type !== 'flex' && existing.type !== 'blocked' && !input.moduleId) {
        return { ok: false, error: tRef.current('sessionModal.errModuleRequired') };
      }

      if (existing.type === 'chapter') {
        if (input.chapters.length === 0) {
          return { ok: false, error: tRef.current('sessionModal.errChaptersRequired') };
        }
        const mod = allModules.find((m) => m.id === input.moduleId);
        if (mod && input.chapters.some((c) => c < 1 || c > mod.totalChapters)) {
          return {
            ok: false,
            error: `${tRef.current('sessionModal.errChapterRange')} ${mod.totalChapters}.`,
          };
        }
        const dups = findDuplicateChapters(allSessions, input.moduleId!, input.chapters, existing.id);
        if (dups.length > 0) {
          return {
            ok: false,
            error: `${tRef.current('sessionModal.errChapterDuplicate')} ${dups.join(', ')}`,
          };
        }
      }

      const slotTaken = allSessions.some(
        (s) =>
          !s.isDeleted &&
          s.id !== existing.id &&
          s.activeDate === input.activeDate &&
          s.activePeriod === input.activePeriod
      );
      if (slotTaken) {
        return { ok: false, error: tRef.current('sessionModal.errSlotConflict') };
      }

      const now = new Date().toISOString();
      const updated: StudySession = {
        ...existing,
        moduleId: existing.type === 'blocked' ? null : input.moduleId,
        chapters: existing.type === 'chapter' ? [...new Set(input.chapters)].sort((a, b) => a - b) : [],
        title: input.title?.trim() || undefined,
        // NOTE: originalDate & originalPeriod remain strictly UNCHANGED!
        activeDate: input.activeDate,
        activePeriod: input.activePeriod,
        plannedDurationMinutes: existing.type === 'blocked' ? 0 : Math.max(15, input.plannedDurationMinutes || 90),
        notes: input.notes.trim(),
        updatedAt: now,
      };

      await db.sessions.put(updated);
      const label = getSessionDisplayLabel(updated, allModules);
      await logActivity({
        action:
          existing.type === 'flex' && existing.moduleId !== updated.moduleId
            ? 'flex_assigned'
            : 'session_updated',
        moduleId: updated.moduleId,
        sessionId: updated.id,
        description: `Updated ${label}`,
        oldValue: {
          moduleId: existing.moduleId,
          chapters: existing.chapters,
          activeDate: existing.activeDate,
          activePeriod: existing.activePeriod,
        },
        newValue: {
          moduleId: updated.moduleId,
          chapters: updated.chapters,
          activeDate: updated.activeDate,
          activePeriod: updated.activePeriod,
        },
      });

      await maybeRunAutoBackup('change').catch(() => {});
      await reloadAll();
      pushToast('success', tRef.current('history.action.session_updated'), label);
      return { ok: true };
    },
    [pushToast, reloadAll]
  );

  const confirmDeleteSession = useCallback(
    async (sessionId: string) => {
      if (isDeletingRef.current) return;
      isDeletingRef.current = true;
      try {
        const existing = await db.sessions.get(sessionId);
        if (!existing || existing.isDeleted) {
          setDeleteTarget(null);
          return;
        }
        const allModules = await db.modules.toArray();
        const label = getSessionDisplayLabel(existing, allModules);
        const now = new Date().toISOString();

        // Soft delete: excludes from active schedule & stats while preserving history snapshot
        await db.sessions.put({
          ...existing,
          isDeleted: true,
          deletedAt: now,
          updatedAt: now,
        });

        await logActivity({
          action: 'session_deleted',
          moduleId: existing.moduleId,
          sessionId: existing.id,
          description: `Deleted ${label} (removed from Active Schedule; history preserved)`,
          oldValue: {
            type: existing.type,
            chapters: existing.chapters,
            originalDate: existing.originalDate,
            activeDate: existing.activeDate,
            activePeriod: existing.activePeriod,
            status: existing.status,
          },
        });

        await maybeRunAutoBackup('change').catch(() => {});
        await reloadAll();
        pushToast('info', tRef.current('history.action.session_deleted'), label);
      } finally {
        isDeletingRef.current = false;
        setDeleteTarget(null);
      }
    },
    [pushToast, reloadAll]
  );

  const applyProposedShifts = useCallback(
    async (shifts: ProposedShift[], proposalId?: string) => {
      if (shifts.length === 0) return;
      const now = new Date().toISOString();
      const allModules = await db.modules.toArray();

      await db.transaction('rw', [db.sessions, db.activityLogs, db.pendingProposals], async () => {
        for (const shift of shifts) {
          const cur = await db.sessions.get(shift.sessionId);
          if (!cur || cur.isDeleted || cur.type === 'review') continue; // Guard: Reviews never move!
          await db.sessions.put({
            ...cur,
            // Preserve originalDate / originalPeriod strictly!
            activeDate: shift.toDate,
            activePeriod: shift.toPeriod,
            updatedAt: now,
          });
          await logActivity({
            action: 'schedule_shifted',
            moduleId: cur.moduleId,
            sessionId: cur.id,
            description: `Shifted ${getSessionDisplayLabel(cur, allModules)} from ${shift.fromDate} (${shift.fromPeriod}) to ${shift.toDate} (${shift.toPeriod})`,
            oldValue: { activeDate: shift.fromDate, activePeriod: shift.fromPeriod },
            newValue: { activeDate: shift.toDate, activePeriod: shift.toPeriod },
            reason: shift.reason,
          });
        }
        if (proposalId) {
          await db.pendingProposals.delete(proposalId);
        }
      });

      setPreviewProposal(null);
      await maybeRunAutoBackup('change').catch(() => {});
      await reloadAll();
      pushToast(
        'success',
        tRef.current('history.action.schedule_shifted'),
        `${shifts.length} session(s) updated`
      );
    },
    [pushToast, reloadAll]
  );

  const dismissProposal = useCallback(
    async (proposalId: string) => {
      await db.pendingProposals.delete(proposalId);
      setPreviewProposal(null);
      await reloadAll();
    },
    [reloadAll]
  );

  const completeSession = useCallback(
    async (
      sessionId: string,
      actualMinutes: number,
      chapterNumbersToComplete: number[],
      checkAdvancement: boolean,
      notes?: string
    ) => {
      const existing = await db.sessions.get(sessionId);
      if (!existing || existing.isDeleted) return;

      const allModules = await db.modules.toArray();
      const now = new Date().toISOString();

      await db.sessions.put({
        ...existing,
        status: 'completed',
        actualDurationMinutes: Math.max(0, actualMinutes),
        completedAt: now,
        notes: notes !== undefined ? notes : existing.notes,
        updatedAt: now,
      });

      const label = getSessionDisplayLabel(existing, allModules);
      await logActivity({
        action: 'session_completed',
        moduleId: existing.moduleId,
        sessionId: existing.id,
        description: `Completed ${label} (${actualMinutes} min)`,
        newValue: { status: 'completed', actualDurationMinutes: actualMinutes },
      });

      // Optionally mark user-confirmed chapters completed (chapter completion stays independent!)
      if (existing.moduleId && chapterNumbersToComplete.length > 0) {
        for (const chNum of chapterNumbersToComplete) {
          const chId = `${existing.moduleId}_ch_${chNum}`;
          const prev = await db.chapters.get(chId);
          await db.chapters.put({
            id: chId,
            moduleId: existing.moduleId,
            chapterNumber: chNum,
            status: 'completed',
            completedAt: now,
            actualDurationMinutes: (prev?.actualDurationMinutes ?? 0) + Math.round(actualMinutes / chapterNumbersToComplete.length),
            updatedAt: now,
          });
          await logActivity({
            action: 'chapter_completed',
            moduleId: existing.moduleId,
            sessionId: existing.id,
            description: `Marked chapter ${chNum} completed`,
            newValue: { chapterNumber: chNum, status: 'completed' },
          });
        }
      }

      // Check Smart Schedule automatic advancement rules
      const curSettings = settingsRef.current;
      if (checkAdvancement && existing.type !== 'review' && existing.type !== 'blocked' && curSettings.autoAdvanceEnabled) {
        const allSess = await db.sessions.toArray();
        const analysis = computeAutoAdvancement(allSess, sessionId);
        if (analysis.proposals.length > 0) {
          if (
            curSettings.scheduleMode === 'automatic' &&
            analysis.conflicts.length === 0
          ) {
            await applyProposedShifts(analysis.proposals);
          } else {
            // Queue proposal for transparent preview and approval
            const proposal: PendingShiftProposal = {
              id: generateId('prop'),
              createdAt: now,
              sourceSessionId: sessionId,
              analysis,
            };
            await db.pendingProposals.put(proposal);
            setPreviewProposal(proposal);
          }
        }
      }

      await checkAchievementsAndNotify();
      await maybeRunAutoBackup('change').catch(() => {});
      await reloadAll();
      pushToast('success', tRef.current('history.action.session_completed'), label);
    },
    [applyProposedShifts, checkAchievementsAndNotify, pushToast, reloadAll]
  );

  const markSessionMissed = useCallback(
    async (sessionId: string, reason?: string) => {
      const existing = await db.sessions.get(sessionId);
      if (!existing || existing.isDeleted) return;
      const allModules = await db.modules.toArray();
      const label = getSessionDisplayLabel(existing, allModules);
      const now = new Date().toISOString();

      await db.sessions.put({ ...existing, status: 'missed', updatedAt: now });
      await logActivity({
        action: 'session_missed',
        moduleId: existing.moduleId,
        sessionId: existing.id,
        description: `Marked ${label} as missed`,
        oldValue: { status: existing.status },
        newValue: { status: 'missed' },
        reason,
      });

      await maybeRunAutoBackup('change').catch(() => {});
      await reloadAll();
      pushToast('warning', tRef.current('history.action.session_missed'), label);
    },
    [pushToast, reloadAll]
  );

  const postponeSession = useCallback(
    async (
      sessionId: string,
      newDate: string,
      newPeriod: SessionPeriod,
      reason?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = await db.sessions.get(sessionId);
      if (!existing || existing.isDeleted) return { ok: false, error: 'Session not found.' };

      const allSessions = await db.sessions.toArray();
      const conflict = allSessions.some(
        (s) =>
          !s.isDeleted &&
          s.id !== existing.id &&
          s.activeDate === newDate &&
          s.activePeriod === newPeriod
      );
      if (conflict) {
        return { ok: false, error: tRef.current('sessionModal.errSlotConflict') };
      }

      const allModules = await db.modules.toArray();
      const label = getSessionDisplayLabel(existing, allModules);
      const now = new Date().toISOString();

      await db.sessions.put({
        ...existing,
        // STRICT: Postpone affects Active Schedule ONLY — originalDate/Period untouched!
        activeDate: newDate,
        activePeriod: newPeriod,
        status: 'postponed',
        updatedAt: now,
      });

      await logActivity({
        action: 'session_postponed',
        moduleId: existing.moduleId,
        sessionId: existing.id,
        description: `Postponed ${label} from ${existing.activeDate} (${existing.activePeriod}) to ${newDate} (${newPeriod})`,
        oldValue: { activeDate: existing.activeDate, activePeriod: existing.activePeriod },
        newValue: { activeDate: newDate, activePeriod: newPeriod },
        reason,
      });

      await maybeRunAutoBackup('change').catch(() => {});
      await reloadAll();
      pushToast('info', tRef.current('history.action.session_postponed'), `${label} → ${newDate}`);
      return { ok: true };
    },
    [pushToast, reloadAll]
  );

  const scanForAdvancements = useCallback(async () => {
    const allSess = await db.sessions.toArray();
    const analysis = computeAutoAdvancement(allSess);
    if (analysis.proposals.length === 0) {
      pushToast('info', tRef.current('smart.noProposals'));
      return;
    }
    const proposal: PendingShiftProposal = {
      id: generateId('prop'),
      createdAt: new Date().toISOString(),
      sourceSessionId: 'manual_scan',
      analysis,
    };
    await db.pendingProposals.put(proposal);
    setPreviewProposal(proposal);
    await reloadAll();
  }, [pushToast, reloadAll]);

  const setChapterStatus = useCallback(
    async (moduleId: string, chapterNumber: number, status: ChapterStatus) => {
      const chId = `${moduleId}_ch_${chapterNumber}`;
      const existing = await db.chapters.get(chId);
      const now = new Date().toISOString();
      const mod = await db.modules.get(moduleId);

      await db.chapters.put({
        id: chId,
        moduleId,
        chapterNumber,
        status,
        completedAt: status === 'completed' ? now : undefined,
        actualDurationMinutes: existing?.actualDurationMinutes ?? 0,
        updatedAt: now,
      });

      await logActivity({
        action: status === 'completed' ? 'chapter_completed' : 'chapter_reopened',
        moduleId,
        description: `${mod?.code ?? moduleId} Chapter ${chapterNumber} marked ${status.replace('_', ' ')}`,
        oldValue: existing ? { status: existing.status } : null,
        newValue: { status, chapterNumber },
      });

      await checkAchievementsAndNotify();
      await reloadAll();
    },
    [checkAchievementsAndNotify, reloadAll]
  );

  const updateModuleTotalChapters = useCallback(
    async (moduleId: string, totalChapters: number) => {
      const mod = await db.modules.get(moduleId);
      if (!mod) return;
      const clamped = Math.max(1, Math.min(40, Math.round(totalChapters)));
      await db.modules.put({
        ...mod,
        totalChapters: clamped,
        updatedAt: new Date().toISOString(),
      });
      await reloadAll();
    },
    [reloadAll]
  );

  const saveExam = useCallback(
    async (input: {
      id?: string;
      moduleId: string;
      date: string;
      time: string;
      location?: string;
      notes?: string;
    }) => {
      const now = new Date().toISOString();
      const mod = await db.modules.get(input.moduleId);
      const isEdit = Boolean(input.id);
      const record: ExamRecord = {
        id: input.id ?? generateId('exam'),
        moduleId: input.moduleId,
        date: input.date,
        time: input.time,
        location: input.location?.trim() || undefined,
        notes: input.notes?.trim() || undefined,
        createdAt: isEdit ? (await db.exams.get(input.id!))?.createdAt ?? now : now,
        updatedAt: now,
      };
      await db.exams.put(record);
      await logActivity({
        action: isEdit ? 'exam_updated' : 'exam_created',
        moduleId: input.moduleId,
        description: `${isEdit ? 'Updated' : 'Added'} exam for ${mod?.code ?? input.moduleId} on ${input.date}`,
        newValue: { date: input.date, time: input.time, location: input.location },
      });
      await maybeRunAutoBackup('change').catch(() => {});
      await reloadAll();
      pushToast(
        'success',
        tRef.current(isEdit ? 'history.action.exam_updated' : 'history.action.exam_created'),
        `${mod?.code ?? ''} · ${input.date}`
      );
    },
    [pushToast, reloadAll]
  );

  const deleteExam = useCallback(
    async (examId: string) => {
      const existing = await db.exams.get(examId);
      if (!existing) return;
      const mod = await db.modules.get(existing.moduleId);
      await db.exams.delete(examId);
      await logActivity({
        action: 'exam_deleted',
        moduleId: existing.moduleId,
        description: `Deleted exam for ${mod?.code ?? existing.moduleId} (${existing.date})`,
      });
      await reloadAll();
      pushToast('info', tRef.current('history.action.exam_deleted'), mod?.code ?? '');
    },
    [pushToast, reloadAll]
  );

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      const current = (await db.settings.get('default')) ?? DEFAULT_SETTINGS;
      const updated: UserSettings = {
        ...current,
        ...patch,
        id: 'default',
        updatedAt: new Date().toISOString(),
      };
      await db.settings.put(updated);
      setSettings(updated);
      buildBackupSnapshot()
        .then((snap) => saveProjectFileSnapshot(snap))
        .then((res) => {
          if (res.ok) {
            setProjectStorage({
              available: true,
              filePath: 'data/studyflow-db.json',
              updatedAt: res.updatedAt ?? new Date().toISOString(),
              sizeBytes: res.sizeBytes ?? 0,
            });
          }
        })
        .catch(() => {});
      if (cloudReadyRef.current && activeUidRef.current) {
        if (cloudSyncTimerRef.current !== null) {
          window.clearTimeout(cloudSyncTimerRef.current);
        }
        cloudSyncTimerRef.current = window.setTimeout(() => {
          cloudSyncTimerRef.current = null;
          void runCloudDiffSync();
        }, 800);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // --- Timer Controls ---
  const startTimer = useCallback(async () => {
    const cur = timerRef.current;
    const now = new Date().toISOString();
    const updated: PersistedTimerState = {
      ...cur,
      status: 'running',
      startedAt: cur.startedAt ?? now,
      lastSavedAt: now,
    };
    setTimer(updated);
    setTimerWasRestoredPaused(false);
    await db.timerState.put(updated);
    await logActivity({
      action: 'timer_started',
      moduleId: updated.moduleId,
      sessionId: updated.sessionId,
      description: `Timer started (${updated.phase})`,
    });
    await reloadAll();
  }, [reloadAll]);

  const pauseTimer = useCallback(async () => {
    const cur = timerRef.current;
    const updated: PersistedTimerState = {
      ...cur,
      status: 'paused',
      lastSavedAt: new Date().toISOString(),
    };
    setTimer(updated);
    await db.timerState.put(updated);
  }, []);

  const resumeTimer = useCallback(async () => {
    const cur = timerRef.current;
    const now = new Date().toISOString();
    const updated: PersistedTimerState = {
      ...cur,
      status: 'running',
      startedAt: cur.startedAt ?? now,
      lastSavedAt: now,
    };
    setTimer(updated);
    setTimerWasRestoredPaused(false);
    await db.timerState.put(updated);
  }, []);

  const stopAndLogTimer = useCallback(async () => {
    const cur = timerRef.current;
    const now = new Date().toISOString();
    const elapsed = cur.elapsedSeconds;

    if (elapsed >= 10 && cur.phase === 'focus') {
      const log: StudyLog = {
        id: generateId('log'),
        sessionId: cur.sessionId,
        moduleId: cur.moduleId,
        chapterNumber: cur.chapterNumber,
        startTime: cur.startedAt ?? now,
        endTime: now,
        durationSeconds: elapsed,
        mode: cur.pomodoroEnabled ? 'pomodoro' : 'timer',
        notes: cur.notes || undefined,
        createdAt: now,
      };
      await db.studyLogs.put(log);
      await logActivity({
        action: 'timer_stopped',
        moduleId: cur.moduleId,
        sessionId: cur.sessionId,
        description: `Timer stopped & logged (${Math.round(elapsed / 60)} min)`,
        newValue: { durationSeconds: elapsed },
      });
      await checkAchievementsAndNotify();
      pushToast('success', tRef.current('timer.sessionSaved'), `${Math.round(elapsed / 60)} ${tRef.current('common.minutes')}`);
    }

    const s = settingsRef.current;
    const targetSec =
      (cur.pomodoroEnabled ? s.pomodoroFocusMinutes : s.defaultSessionMinutes) * 60;
    const reset: PersistedTimerState = {
      ...cur,
      status: 'idle',
      phase: 'focus',
      targetSeconds: targetSec,
      elapsedSeconds: 0,
      startedAt: null,
      lastSavedAt: now,
    };
    setTimer(reset);
    setTimerWasRestoredPaused(false);
    await db.timerState.put(reset);
    await reloadAll();
  }, [checkAchievementsAndNotify, pushToast, reloadAll]);

  const resetTimer = useCallback(async () => {
    const cur = timerRef.current;
    const reset: PersistedTimerState = {
      ...cur,
      status: 'idle',
      elapsedSeconds: 0,
      startedAt: null,
      lastSavedAt: new Date().toISOString(),
    };
    setTimer(reset);
    setTimerWasRestoredPaused(false);
    await db.timerState.put(reset);
  }, []);

  const setTimerPhase = useCallback(async (phase: TimerPhase) => {
    const s = settingsRef.current;
    const minutes =
      phase === 'focus'
        ? s.pomodoroFocusMinutes
        : phase === 'short_break'
          ? s.pomodoroShortBreakMinutes
          : s.pomodoroLongBreakMinutes;
    const updated: PersistedTimerState = {
      ...timerRef.current,
      status: 'idle',
      phase,
      pomodoroEnabled: true,
      targetSeconds: minutes * 60,
      elapsedSeconds: 0,
      startedAt: null,
      lastSavedAt: new Date().toISOString(),
    };
    setTimer(updated);
    setTimerWasRestoredPaused(false);
    await db.timerState.put(updated);
  }, []);

  const setTimerPomodoroMode = useCallback(async (enabled: boolean) => {
    const s = settingsRef.current;
    const minutes = enabled ? s.pomodoroFocusMinutes : s.defaultSessionMinutes;
    const updated: PersistedTimerState = {
      ...timerRef.current,
      status: 'idle',
      phase: 'focus',
      pomodoroEnabled: enabled,
      targetSeconds: minutes * 60,
      elapsedSeconds: 0,
      startedAt: null,
      lastSavedAt: new Date().toISOString(),
    };
    setTimer(updated);
    await db.timerState.put(updated);
  }, []);

  const linkTimerContext = useCallback(
    async (ctx: {
      moduleId?: string | null;
      sessionId?: string | null;
      chapterNumber?: number | null;
      notes?: string;
    }) => {
      const updated: PersistedTimerState = {
        ...timerRef.current,
        ...ctx,
        lastSavedAt: new Date().toISOString(),
      };
      setTimer(updated);
      await db.timerState.put(updated);
    },
    []
  );

  const openSessionInTimer = useCallback(async (session: StudySession) => {
    setDetailSessionId(null);
    const updated: PersistedTimerState = {
      ...timerRef.current,
      moduleId: session.moduleId,
      sessionId: session.id,
      chapterNumber: session.chapters[0] ?? null,
      notes: session.title ?? '',
      lastSavedAt: new Date().toISOString(),
    };
    setTimer(updated);
    await db.timerState.put(updated);
    setPage('timer');
  }, []);

  const addManualStudyLog = useCallback(
    async (input: {
      moduleId: string | null;
      sessionId: string | null;
      chapterNumber: number | null;
      durationMinutes: number;
      notes?: string;
    }) => {
      const now = new Date();
      const durationSec = Math.max(60, Math.round(input.durationMinutes * 60));
      const start = new Date(now.getTime() - durationSec * 1000);
      await db.studyLogs.put({
        id: generateId('log'),
        moduleId: input.moduleId,
        sessionId: input.sessionId,
        chapterNumber: input.chapterNumber,
        startTime: start.toISOString(),
        endTime: now.toISOString(),
        durationSeconds: durationSec,
        mode: 'manual',
        notes: input.notes?.trim() || undefined,
        createdAt: now.toISOString(),
      });
      await logActivity({
        action: 'timer_completed',
        moduleId: input.moduleId,
        sessionId: input.sessionId,
        description: `Logged ${Math.round(input.durationMinutes)} min manual study time`,
      });
      await checkAchievementsAndNotify();
      await reloadAll();
      pushToast('success', tRef.current('timer.sessionSaved'), `${Math.round(input.durationMinutes)} ${tRef.current('common.minutes')}`);
    },
    [checkAchievementsAndNotify, pushToast, reloadAll]
  );

  const value: AppContextValue = {
    ready,
    page,
    setPage,
    t,
    modules,
    sessions,
    chapters,
    exams,
    studyLogs,
    activityLogs,
    achievements,
    settings,
    backups,
    pendingProposals,
    timer,
    timerWasRestoredPaused,
    dismissTimerRestoredBanner: () => setTimerWasRestoredPaused(false),
    toasts,
    dismissToast,
    pushToast,
    reloadAll,
    projectStorage,
    cloudSync,
    flushCloudSync,
    openAddSession,
    openSessionDetail,
    sessionModalState,
    closeSessionModal,
    openEditSession,
    detailSession,
    closeSessionDetail,
    examModalState,
    openExamModal,
    closeExamModal,
    previewProposal,
    setPreviewProposal,
    deleteTarget,
    requestDeleteSession,
    cancelDeleteSession,
    confirmDeleteSession,
    createSession,
    updateSession,
    completeSession,
    markSessionMissed,
    postponeSession,
    applyProposedShifts,
    dismissProposal,
    scanForAdvancements,
    setChapterStatus,
    updateModuleTotalChapters,
    saveExam,
    deleteExam,
    updateSettings,
    startTimer,
    pauseTimer,
    resumeTimer,
    stopAndLogTimer,
    resetTimer,
    setTimerPhase,
    setTimerPomodoroMode,
    linkTimerContext,
    openSessionInTimer,
    addManualStudyLog,
    unlockBannerId,
    clearUnlockBanner: () => setUnlockBannerId(null),
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
