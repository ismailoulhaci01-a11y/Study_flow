import { db } from '../db/database';
import {
  AcademicModule,
  ChapterRecord,
  StudyLog,
  StudySession,
  UnlockedAchievement,
} from '../types';
import { ACHIEVEMENTS_CATALOG, XP_PER_LEVEL, XP_REWARDS } from '../constants/modules';
import { getActiveNonDeletedSessions } from './schedulerEngine';
import { calculateStreak } from './analyticsService';
import { logActivity } from './activityService';
import { toDateKey } from '../utils/dateUtils';

export interface AchievementEvaluationItem {
  id: string;
  current: number;
  target: number;
  percent: number;
  qualified: boolean;
  unlocked: boolean;
  unlockedAt?: string;
}

export function evaluateAchievements(
  modules: AcademicModule[],
  sessions: StudySession[],
  chapters: ChapterRecord[],
  studyLogs: StudyLog[],
  unlockedList: UnlockedAchievement[]
): AchievementEvaluationItem[] {
  const active = getActiveNonDeletedSessions(sessions).filter((s) => s.type !== 'blocked');
  const completedSessions = active.filter((s) => s.status === 'completed');
  const completedChapters = chapters.filter((c) => c.status === 'completed');
  const totalLoggedMinutes = Math.floor(
    studyLogs.reduce((sum, l) => sum + l.durationSeconds, 0) / 60
  );
  const streak = calculateStreak(sessions, studyLogs);
  const maxStreak = Math.max(streak.current, streak.best);

  // Check if any day had >=1 active sessions and ALL of them were completed
  const byDay = new Map<string, StudySession[]>();
  for (const s of active) {
    const list = byDay.get(s.activeDate) ?? [];
    list.push(s);
    byDay.set(s.activeDate, list);
  }
  const hasPerfectDay = Array.from(byDay.values()).some(
    (list) => list.length > 0 && list.every((s) => s.status === 'completed')
  );

  // Check if any module has all its chapters completed
  const hasCompletedModule = modules.some((m) => {
    if (m.totalChapters <= 0) return false;
    const count = chapters.filter(
      (c) => c.moduleId === m.id && c.status === 'completed' && c.chapterNumber <= m.totalChapters
    ).length;
    return count >= m.totalChapters;
  });

  const hasCompletedReview = completedSessions.some((s) => s.type === 'review');

  const unlockedMap = new Map(unlockedList.map((u) => [u.id, u]));

  return ACHIEVEMENTS_CATALOG.map((def) => {
    let current = 0;
    switch (def.id) {
      case 'first_step':
        current = completedSessions.length;
        break;
      case 'getting_started':
        current = completedChapters.length;
        break;
      case 'first_timer':
        current = studyLogs.length;
        break;
      case 'deep_focus':
        current = totalLoggedMinutes;
        break;
      case 'consistency_3':
      case 'consistency_7':
        current = maxStreak;
        break;
      case 'perfect_day':
        current = hasPerfectDay ? 1 : 0;
        break;
      case 'module_master':
        current = hasCompletedModule ? 1 : 0;
        break;
      case 'exam_ready':
        current = hasCompletedReview ? 1 : 0;
        break;
      case 'ten_sessions':
        current = completedSessions.length;
        break;
      default:
        current = 0;
    }

    const existing = unlockedMap.get(def.id);
    const qualified = current >= def.target;
    const percent = Math.min(100, Math.round((current / Math.max(1, def.target)) * 100));

    return {
      id: def.id,
      current: Math.min(current, def.target),
      target: def.target,
      percent: existing ? 100 : percent,
      qualified,
      unlocked: Boolean(existing),
      unlockedAt: existing?.unlockedAt,
    };
  });
}

export function calculateXPAndLevel(
  sessions: StudySession[],
  chapters: ChapterRecord[],
  studyLogs: StudyLog[],
  unlockedList: UnlockedAchievement[]
) {
  const active = getActiveNonDeletedSessions(sessions).filter((s) => s.type !== 'blocked');
  const completedSessions = active.filter((s) => s.status === 'completed').length;
  const completedChapters = chapters.filter((c) => c.status === 'completed').length;
  const logMinutes = Math.floor(
    studyLogs.reduce((sum, l) => sum + l.durationSeconds, 0) / 60
  );
  const achievementXP = unlockedList.reduce((sum, u) => sum + u.xpReward, 0);

  const totalXP =
    completedSessions * XP_REWARDS.completeSession +
    completedChapters * XP_REWARDS.completeChapter +
    logMinutes * XP_REWARDS.studyMinute +
    achievementXP;

  const level = Math.floor(totalXP / XP_PER_LEVEL) + 1;
  const xpIntoLevel = totalXP % XP_PER_LEVEL;
  const xpToNext = XP_PER_LEVEL - xpIntoLevel;
  const levelPercent = Math.round((xpIntoLevel / XP_PER_LEVEL) * 100);

  return { totalXP, level, xpIntoLevel, xpToNext, levelPercent };
}

/**
 * Checks and unlocks any newly qualified achievements ONCE in IndexedDB.
 * Returns IDs of newly unlocked achievements so UI can trigger celebrations/toasts.
 */
export async function syncUnlockedAchievements(): Promise<string[]> {
  const [modules, sessions, chapters, studyLogs, unlocked] = await Promise.all([
    db.modules.toArray(),
    db.sessions.toArray(),
    db.chapters.toArray(),
    db.studyLogs.toArray(),
    db.achievements.toArray(),
  ]);

  const evals = evaluateAchievements(modules, sessions, chapters, studyLogs, unlocked);
  const newlyUnlocked: string[] = [];
  const now = new Date().toISOString();

  for (const item of evals) {
    if (item.qualified && !item.unlocked) {
      const def = ACHIEVEMENTS_CATALOG.find((d) => d.id === item.id);
      if (!def) continue;
      await db.achievements.put({
        id: def.id,
        xpReward: def.xpReward,
        unlockedAt: now,
      });
      await logActivity({
        action: 'achievement_unlocked',
        description: `Unlocked achievement: ${def.id} (+${def.xpReward} XP)`,
        newValue: { achievementId: def.id, xpReward: def.xpReward, date: toDateKey(new Date()) },
      });
      newlyUnlocked.push(def.id);
    }
  }

  return newlyUnlocked;
}
