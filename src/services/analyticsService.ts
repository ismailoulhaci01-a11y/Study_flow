import {
  AcademicModule,
  ChapterRecord,
  ExamRecord,
  StudyLog,
  StudySession,
} from '../types';
import { getActiveNonDeletedSessions } from './schedulerEngine';
import { getLast7DayKeys, getTodayKey, shiftDateKey, toDateKey } from '../utils/dateUtils';

export interface ModuleAnalyticsItem {
  module: AcademicModule;
  totalChapters: number;
  completedChapters: number;
  remainingChapters: number;
  chapterPercent: number;
  totalSessions: number;
  completedSessions: number;
  missedSessions: number;
  remainingSessions: number;
  plannedMinutes: number;
  actualMinutes: number;
  readinessPercent: number;
  reviewCompleted: number;
}

export interface DailyActivityPoint {
  date: string;
  actualHours: number;
  plannedHours: number;
  completedSessions: number;
}

export interface DelayItem {
  id: string;
  kind: 'session' | 'chapter' | 'review';
  moduleId: string | null;
  sessionId?: string;
  date?: string;
  count?: number;
  message: string;
}

export function calculateStreak(
  sessions: StudySession[],
  studyLogs: StudyLog[]
): { current: number; best: number } {
  const activeDates = new Set<string>();

  for (const s of getActiveNonDeletedSessions(sessions)) {
    if (s.type !== 'blocked' && s.status === 'completed' && s.completedAt) {
      activeDates.add(toDateKey(new Date(s.completedAt)));
    }
  }
  for (const l of studyLogs) {
    if (l.durationSeconds >= 60) {
      activeDates.add(toDateKey(new Date(l.endTime)));
    }
  }

  if (activeDates.size === 0) return { current: 0, best: 0 };

  const sorted = Array.from(activeDates).sort();
  let best = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (shiftDateKey(sorted[i - 1], 1) === sorted[i]) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }

  // Current streak allows today or yesterday as latest active day (forgiving!)
  const today = getTodayKey();
  const yesterday = shiftDateKey(today, -1);
  let cursor = activeDates.has(today) ? today : activeDates.has(yesterday) ? yesterday : null;
  let current = 0;
  while (cursor && activeDates.has(cursor)) {
    current += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  return { current, best };
}

export function calculateModuleAnalytics(
  modules: AcademicModule[],
  sessions: StudySession[],
  chapters: ChapterRecord[],
  studyLogs: StudyLog[]
): ModuleAnalyticsItem[] {
  const activeSessions = getActiveNonDeletedSessions(sessions).filter((s) => s.type !== 'blocked');

  return modules.map((mod) => {
    const modSessions = activeSessions.filter((s) => s.moduleId === mod.id);
    const modChapters = chapters.filter((c) => c.moduleId === mod.id);
    const completedChapters = modChapters.filter(
      (c) => c.status === 'completed' && c.chapterNumber <= mod.totalChapters
    ).length;
    const totalChapters = Math.max(0, mod.totalChapters);
    const remainingChapters = Math.max(0, totalChapters - completedChapters);
    const chapterPercent =
      totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 0;

    const completedSessions = modSessions.filter((s) => s.status === 'completed').length;
    const missedSessions = modSessions.filter((s) => s.status === 'missed').length;
    const remainingSessions = modSessions.filter(
      (s) => s.status !== 'completed'
    ).length;
    const reviewCompleted = modSessions.filter(
      (s) => s.type === 'review' && s.status === 'completed'
    ).length;

    const plannedMinutes = modSessions.reduce(
      (sum, s) => sum + (s.plannedDurationMinutes || 0),
      0
    );

    const logMinutes =
      studyLogs
        .filter((l) => l.moduleId === mod.id)
        .reduce((sum, l) => sum + l.durationSeconds, 0) / 60;

    // Combine timer study logs and session actualDurationMinutes ONLY when sessions
    // have manual duration recorded without duplicating linked logs — keep clean formula:
    const unlinkedSessionMinutes = modSessions
      .filter((s) => s.status === 'completed' && s.actualDurationMinutes)
      .filter((s) => !studyLogs.some((l) => l.sessionId === s.id))
      .reduce((sum, s) => sum + (s.actualDurationMinutes || 0), 0);

    const actualMinutes = Math.round(logMinutes + unlinkedSessionMinutes);

    const readinessPercent =
      modSessions.length > 0 && totalChapters > 0
        ? Math.round(chapterPercent * 0.65 + (completedSessions / modSessions.length) * 35)
        : chapterPercent;

    return {
      module: mod,
      totalChapters,
      completedChapters,
      remainingChapters,
      chapterPercent,
      totalSessions: modSessions.length,
      completedSessions,
      missedSessions,
      remainingSessions,
      plannedMinutes,
      actualMinutes,
      readinessPercent,
      reviewCompleted,
    };
  });
}

export function calculateOverallStats(
  modules: AcademicModule[],
  sessions: StudySession[],
  chapters: ChapterRecord[],
  studyLogs: StudyLog[]
) {
  const active = getActiveNonDeletedSessions(sessions).filter((s) => s.type !== 'blocked');
  const completedSessions = active.filter((s) => s.status === 'completed').length;
  const missedSessions = active.filter((s) => s.status === 'missed').length;
  const remainingSessions = active.filter((s) => s.status !== 'completed').length;
  const postponedSessions = active.filter((s) => s.status === 'postponed').length;

  const totalChapters = modules.reduce((sum, m) => sum + Math.max(0, m.totalChapters), 0);
  const completedChapters = chapters.filter((c) => {
    const mod = modules.find((m) => m.id === c.moduleId);
    return mod && c.status === 'completed' && c.chapterNumber <= mod.totalChapters;
  }).length;
  const remainingChapters = Math.max(0, totalChapters - completedChapters);

  const sessionProgress =
    active.length > 0 ? Math.round((completedSessions / active.length) * 100) : 0;
  const chapterProgress =
    totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 0;

  // Overall progress prioritizes real work: blends session + chapter progress when sessions exist
  const overallProgress =
    active.length > 0
      ? Math.round(sessionProgress * 0.55 + chapterProgress * 0.45)
      : chapterProgress;

  const plannedTotalMinutes = active.reduce(
    (sum, s) => sum + (s.plannedDurationMinutes || 0),
    0
  );

  const logMinutes = studyLogs.reduce((sum, l) => sum + l.durationSeconds, 0) / 60;
  const unlinkedSessionMinutes = active
    .filter((s) => s.status === 'completed' && s.actualDurationMinutes)
    .filter((s) => !studyLogs.some((l) => l.sessionId === s.id))
    .reduce((sum, s) => sum + (s.actualDurationMinutes || 0), 0);
  const actualTotalMinutes = Math.round(logMinutes + unlinkedSessionMinutes);

  const decidedSessions = completedSessions + missedSessions;
  const adherenceRate =
    decidedSessions > 0
      ? Math.round((completedSessions / decidedSessions) * 100)
      : active.length > 0
        ? sessionProgress
        : 0;

  const streak = calculateStreak(sessions, studyLogs);

  const last7 = getLast7DayKeys();
  const weeklyActualMinutes = last7.reduce((sum, key) => {
    const dayLogs =
      studyLogs
        .filter((l) => toDateKey(new Date(l.endTime)) === key)
        .reduce((a, l) => a + l.durationSeconds, 0) / 60;
    const dayUnlinked = active
      .filter(
        (s) =>
          s.status === 'completed' &&
          s.completedAt &&
          toDateKey(new Date(s.completedAt)) === key &&
          s.actualDurationMinutes &&
          !studyLogs.some((l) => l.sessionId === s.id)
      )
      .reduce((a, s) => a + (s.actualDurationMinutes || 0), 0);
    return sum + dayLogs + dayUnlinked;
  }, 0);

  return {
    totalActiveSessions: active.length,
    completedSessions,
    missedSessions,
    remainingSessions,
    postponedSessions,
    totalChapters,
    completedChapters,
    remainingChapters,
    sessionProgress,
    chapterProgress,
    overallProgress,
    plannedTotalMinutes,
    actualTotalMinutes,
    weeklyActualHours: Math.round((weeklyActualMinutes / 60) * 10) / 10,
    adherenceRate,
    currentStreak: streak.current,
    bestStreak: streak.best,
  };
}

export function calculateWeeklyActivitySeries(
  sessions: StudySession[],
  studyLogs: StudyLog[]
): DailyActivityPoint[] {
  const active = getActiveNonDeletedSessions(sessions).filter((s) => s.type !== 'blocked');
  const days = getLast7DayKeys();

  return days.map((date) => {
    const logMin =
      studyLogs
        .filter((l) => toDateKey(new Date(l.endTime)) === date)
        .reduce((sum, l) => sum + l.durationSeconds, 0) / 60;

    const unlinkedMin = active
      .filter(
        (s) =>
          s.status === 'completed' &&
          s.completedAt &&
          toDateKey(new Date(s.completedAt)) === date &&
          s.actualDurationMinutes &&
          !studyLogs.some((l) => l.sessionId === s.id)
      )
      .reduce((sum, s) => sum + (s.actualDurationMinutes || 0), 0);

    const plannedMin = active
      .filter((s) => s.activeDate === date)
      .reduce((sum, s) => sum + (s.plannedDurationMinutes || 0), 0);

    const completedSessions = active.filter(
      (s) =>
        s.status === 'completed' &&
        s.completedAt &&
        toDateKey(new Date(s.completedAt)) === date
    ).length;

    return {
      date,
      actualHours: Math.round(((logMin + unlinkedMin) / 60) * 100) / 100,
      plannedHours: Math.round((plannedMin / 60) * 100) / 100,
      completedSessions,
    };
  });
}

export function detectDelays(
  modules: AcademicModule[],
  sessions: StudySession[],
  chapters: ChapterRecord[],
  exams: ExamRecord[]
): DelayItem[] {
  const delays: DelayItem[] = [];
  const active = getActiveNonDeletedSessions(sessions).filter((s) => s.type !== 'blocked');
  const today = getTodayKey();

  // 1. Session delays (explicitly missed sessions)
  for (const s of active) {
    if (s.status === 'missed') {
      delays.push({
        id: `delay_sess_${s.id}`,
        kind: s.type === 'review' ? 'review' : 'session',
        moduleId: s.moduleId,
        sessionId: s.id,
        date: s.activeDate,
        message:
          s.type === 'review'
            ? `Review session missed (${s.activeDate})`
            : `Study session missed (${s.activeDate})`,
      });
    } else if (s.type === 'review' && s.status !== 'completed' && s.activeDate < today) {
      delays.push({
        id: `delay_rev_${s.id}`,
        kind: 'review',
        moduleId: s.moduleId,
        sessionId: s.id,
        date: s.activeDate,
        message: `Review session past scheduled date (${s.activeDate})`,
      });
    }
  }

  // 2. Chapter backlog for modules with upcoming exams within 14 days
  for (const exam of exams) {
    if (exam.date < today) continue;
    const mod = modules.find((m) => m.id === exam.moduleId);
    if (!mod) continue;
    const done = chapters.filter(
      (c) => c.moduleId === mod.id && c.status === 'completed' && c.chapterNumber <= mod.totalChapters
    ).length;
    const remaining = Math.max(0, mod.totalChapters - done);
    if (remaining > 0) {
      const daysToExam = Math.max(
        0,
        Math.round(
          (new Date(exam.date).getTime() - new Date(today).getTime()) / 86400000
        )
      );
      if (daysToExam <= 14) {
        delays.push({
          id: `delay_ch_${mod.id}_${exam.id}`,
          kind: 'chapter',
          moduleId: mod.id,
          date: exam.date,
          count: remaining,
          message: `${mod.code}: ${remaining} chapter(s) remaining before exam (${exam.date})`,
        });
      }
    }
  }

  return delays;
}
