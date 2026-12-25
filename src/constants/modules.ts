import { ModuleCode, SessionType, UserSettings } from '../types';

export interface FixedModuleDefinition {
  id: string;
  name: string;
  code: ModuleCode;
  color: string;
  defaultChapters: number;
}

// Names and abbreviations are strictly fixed in both English and Arabic.
export const FIXED_MODULES: FixedModuleDefinition[] = [
  {
    id: 'mod_se',
    name: 'Operating Systems 2',
    code: 'SE',
    color: '#8B5CF6', // Electric Violet
    defaultChapters: 6,
  },
  {
    id: 'mod_pl',
    name: 'Linear Programming',
    code: 'PL',
    color: '#3B82F6', // Bright Blue
    defaultChapters: 5,
  },
  {
    id: 'mod_prb',
    name: 'Probability and Statistics',
    code: 'PRB',
    color: '#06B6D4', // Cyan
    defaultChapters: 6,
  },
  {
    id: 'mod_ihm',
    name: 'Human-Machine Interface',
    code: 'IHM',
    color: '#10B981', // Emerald
    defaultChapters: 5,
  },
  {
    id: 'mod_gl',
    name: 'Software Engineering',
    code: 'GL',
    color: '#F59E0B', // Amber
    defaultChapters: 6,
  },
  {
    id: 'mod_cmp',
    name: 'Compilation',
    code: 'CMP',
    color: '#EC4899', // Rose Pink
    defaultChapters: 6,
  },
];

export const SESSION_TYPE_META: Record<
  SessionType,
  { color: string; bgClass: string; borderClass: string; textClass: string }
> = {
  chapter: {
    color: '#3B82F6',
    bgClass: 'bg-blue-500/12 dark:bg-blue-500/15',
    borderClass: 'border-blue-500/30',
    textClass: 'text-blue-600 dark:text-blue-300',
  },
  review: {
    color: '#8B5CF6',
    bgClass: 'bg-violet-500/12 dark:bg-violet-500/18',
    borderClass: 'border-violet-500/35',
    textClass: 'text-violet-700 dark:text-violet-300',
  },
  flex: {
    color: '#F59E0B',
    bgClass: 'bg-amber-500/12 dark:bg-amber-500/15',
    borderClass: 'border-amber-500/35',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  blocked: {
    color: '#64748B',
    bgClass: 'bg-slate-500/12 dark:bg-slate-500/18',
    borderClass: 'border-slate-500/35 border-dashed',
    textClass: 'text-slate-600 dark:text-slate-300',
  },
};

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'default',
  language: 'en',
  theme: 'dark',
  scheduleMode: 'automatic',
  autoAdvanceEnabled: true,
  smartAlertsEnabled: true,
  weeklyGoalHours: 20,
  defaultSessionMinutes: 90,
  pomodoroEnabled: true,
  pomodoroFocusMinutes: 50,
  pomodoroShortBreakMinutes: 10,
  pomodoroLongBreakMinutes: 20,
  backupFrequency: 'daily',
  maxAutoBackups: 10,
  lastAutoBackupAt: null,
  lastBackupError: null,
  updatedAt: new Date().toISOString(),
};

export type AchievementRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface AchievementDefinition {
  id: string;
  rarity: AchievementRarity;
  xpReward: number;
  icon: 'footprints' | 'flame' | 'trophy' | 'target' | 'book' | 'clock' | 'sparkles' | 'shield' | 'award' | 'calendar';
  titleKey: string;
  descKey: string;
  target: number;
}

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: 'first_step',
    rarity: 'common',
    xpReward: 100,
    icon: 'footprints',
    titleKey: 'ach.firstStep.title',
    descKey: 'ach.firstStep.desc',
    target: 1,
  },
  {
    id: 'getting_started',
    rarity: 'common',
    xpReward: 150,
    icon: 'book',
    titleKey: 'ach.gettingStarted.title',
    descKey: 'ach.gettingStarted.desc',
    target: 3,
  },
  {
    id: 'first_timer',
    rarity: 'common',
    xpReward: 120,
    icon: 'clock',
    titleKey: 'ach.firstTimer.title',
    descKey: 'ach.firstTimer.desc',
    target: 1,
  },
  {
    id: 'deep_focus',
    rarity: 'rare',
    xpReward: 250,
    icon: 'target',
    titleKey: 'ach.deepFocus.title',
    descKey: 'ach.deepFocus.desc',
    target: 300, // 5 hours in minutes
  },
  {
    id: 'consistency_3',
    rarity: 'rare',
    xpReward: 220,
    icon: 'flame',
    titleKey: 'ach.consistency3.title',
    descKey: 'ach.consistency3.desc',
    target: 3,
  },
  {
    id: 'consistency_7',
    rarity: 'epic',
    xpReward: 400,
    icon: 'flame',
    titleKey: 'ach.consistency7.title',
    descKey: 'ach.consistency7.desc',
    target: 7,
  },
  {
    id: 'perfect_day',
    rarity: 'rare',
    xpReward: 250,
    icon: 'calendar',
    titleKey: 'ach.perfectDay.title',
    descKey: 'ach.perfectDay.desc',
    target: 1,
  },
  {
    id: 'module_master',
    rarity: 'epic',
    xpReward: 500,
    icon: 'trophy',
    titleKey: 'ach.moduleMaster.title',
    descKey: 'ach.moduleMaster.desc',
    target: 1,
  },
  {
    id: 'exam_ready',
    rarity: 'epic',
    xpReward: 450,
    icon: 'shield',
    titleKey: 'ach.examReady.title',
    descKey: 'ach.examReady.desc',
    target: 1,
  },
  {
    id: 'ten_sessions',
    rarity: 'legendary',
    xpReward: 700,
    icon: 'award',
    titleKey: 'ach.tenSessions.title',
    descKey: 'ach.tenSessions.desc',
    target: 10,
  },
];

export const XP_PER_LEVEL = 250;
export const XP_REWARDS = {
  completeSession: 60,
  completeChapter: 80,
  studyMinute: 1, // capped nicely per log
};

export const SCHEMA_VERSION = 1;
