export type ModuleCode = 'SE' | 'PL' | 'PRB' | 'IHM' | 'GL' | 'CMP';

export type SessionType = 'chapter' | 'review' | 'flex' | 'blocked';

export type SessionPeriod = 'morning' | 'evening';

export type SessionStatus = 'planned' | 'in_progress' | 'completed' | 'missed' | 'postponed';

export type ChapterStatus = 'not_started' | 'in_progress' | 'completed';

export type Language = 'en' | 'ar';

export type ThemeMode = 'dark' | 'light';

export type ScheduleMode = 'automatic' | 'manual';

export type BackupFrequency = 'off' | 'hourly' | 'daily' | 'on_change';

export type PageId =
  | 'dashboard'
  | 'study-plan'
  | 'analytics'
  | 'smart-schedule'
  | 'timer'
  | 'achievements'
  | 'history'
  | 'settings';

export interface AcademicModule {
  id: string;
  name: string;
  code: ModuleCode;
  color: string;
  totalChapters: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudySession {
  id: string;
  moduleId: string | null; // Optional for flex sessions
  type: SessionType;
  chapters: number[]; // Chapter numbers when type === 'chapter'
  title?: string; // Optional custom label (e.g. for flex or review focus)
  originalDate: string; // YYYY-MM-DD (never overwritten by auto-shift or postpone)
  originalPeriod: SessionPeriod;
  activeDate: string; // YYYY-MM-DD
  activePeriod: SessionPeriod;
  status: SessionStatus;
  plannedDurationMinutes: number;
  actualDurationMinutes?: number;
  completedAt?: string;
  notes: string;
  isDeleted?: boolean; // Soft delete so history/integrity stays clean
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChapterRecord {
  id: string; // `${moduleId}_ch_${chapterNumber}`
  moduleId: string;
  chapterNumber: number;
  title?: string;
  status: ChapterStatus;
  completedAt?: string;
  actualDurationMinutes: number;
  updatedAt: string;
}

export interface ExamRecord {
  id: string;
  moduleId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  location?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyLog {
  id: string;
  sessionId: string | null;
  moduleId: string | null;
  chapterNumber: number | null;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  mode: 'timer' | 'pomodoro' | 'manual';
  notes?: string;
  createdAt: string;
}

export type ActivityAction =
  | 'session_created'
  | 'session_updated'
  | 'session_deleted'
  | 'session_completed'
  | 'session_missed'
  | 'session_postponed'
  | 'schedule_shifted'
  | 'flex_assigned'
  | 'chapter_completed'
  | 'chapter_reopened'
  | 'exam_created'
  | 'exam_updated'
  | 'exam_deleted'
  | 'timer_started'
  | 'timer_stopped'
  | 'timer_completed'
  | 'achievement_unlocked'
  | 'backup_created'
  | 'backup_restored'
  | 'data_imported'
  | 'data_reset'
  | 'settings_updated';

export interface ActivityLog {
  id: string;
  action: ActivityAction;
  moduleId: string | null;
  sessionId: string | null;
  description: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string;
  timestamp: string;
}

export interface UnlockedAchievement {
  id: string; // matches catalog ID
  xpReward: number;
  unlockedAt: string;
}

export interface UserSettings {
  id: 'default';
  language: Language;
  theme: ThemeMode;
  scheduleMode: ScheduleMode;
  autoAdvanceEnabled: boolean;
  smartAlertsEnabled: boolean;
  weeklyGoalHours: number;
  defaultSessionMinutes: number;
  pomodoroEnabled: boolean;
  pomodoroFocusMinutes: number;
  pomodoroShortBreakMinutes: number;
  pomodoroLongBreakMinutes: number;
  backupFrequency: BackupFrequency;
  maxAutoBackups: number;
  lastAutoBackupAt: string | null;
  lastBackupError: string | null;
  updatedAt: string;
}

export type TimerPhase = 'focus' | 'short_break' | 'long_break';
export type TimerStatus = 'idle' | 'running' | 'paused';

export interface PersistedTimerState {
  id: 'active';
  status: TimerStatus;
  phase: TimerPhase;
  pomodoroEnabled: boolean;
  targetSeconds: number;
  elapsedSeconds: number; // Accumulated active seconds only — never adds absent time
  completedPomodoros: number;
  startedAt: string | null; // Timestamp when session originally began (for logging)
  sessionId: string | null;
  moduleId: string | null;
  chapterNumber: number | null;
  notes: string;
  lastSavedAt: string;
}

export interface BackupSnapshot {
  schemaVersion: number;
  app: 'StudyFlow';
  exportedAt: string;
  modules: AcademicModule[];
  sessions: StudySession[];
  chapters: ChapterRecord[];
  exams: ExamRecord[];
  studyLogs: StudyLog[];
  activityLogs: ActivityLog[];
  achievements: UnlockedAchievement[];
  settings: UserSettings;
}

export interface BackupRecord {
  id: string;
  type: 'manual' | 'auto' | 'pre_restore';
  status: 'success' | 'failed';
  errorMessage?: string;
  createdAt: string;
  recordCount: {
    sessions: number;
    chapters: number;
    exams: number;
    studyLogs: number;
    activityLogs: number;
    achievements: number;
  };
  payloadJson: string;
}

export interface ProposedShift {
  sessionId: string;
  session: StudySession;
  fromDate: string;
  fromPeriod: SessionPeriod;
  toDate: string;
  toPeriod: SessionPeriod;
  reason: string;
}

export interface ScheduleConflict {
  id: string;
  date: string;
  period: SessionPeriod;
  sessionIds: string[];
  message: string;
}

export interface ScheduleAnalysis {
  proposals: ProposedShift[];
  conflicts: ScheduleConflict[];
  fixedReviews: StudySession[];
  vacatedSlot: { date: string; period: SessionPeriod } | null;
  summary: string;
}

export interface PendingShiftProposal {
  id: string;
  createdAt: string;
  sourceSessionId: string;
  analysis: ScheduleAnalysis;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  description?: string;
}
