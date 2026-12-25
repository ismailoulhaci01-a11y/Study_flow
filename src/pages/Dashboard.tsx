import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import {
  Flame,
  CalendarPlus,
  Timer,
  Plus,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  GraduationCap,
  AlertTriangle,
  GitCompareArrows,
  ArrowRight,
  BookOpen,
  Lock,
  Layers,
  CalendarOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateModuleAnalytics,
  calculateOverallStats,
  calculateWeeklyActivitySeries,
} from '../services/analyticsService';
import {
  detectScheduleConflicts,
  getActiveNonDeletedSessions,
  getSessionDisplayLabel,
  sortSessionsChronologically,
} from '../services/schedulerEngine';
import {
  daysUntil,
  formatDateTime,
  formatDurationHM,
  formatShortDate,
  formatWeekdayShort,
  getTodayKey,
  getWeekDays,
  shiftDateKey,
} from '../utils/dateUtils';
import { EmptyState } from '../components/ui/EmptyState';

export const Dashboard: React.FC = () => {
  const {
    modules,
    sessions,
    chapters,
    exams,
    studyLogs,
    activityLogs,
    settings,
    pendingProposals,
    setPage,
    openAddSession,
    openSessionDetail,
    openExamModal,
    t,
  } = useApp();

  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState(getTodayKey());
  const [chartMetric, setChartMetric] = useState<'hours' | 'sessions'>('hours');

  const today = getTodayKey();
  const activeSessions = useMemo(() => getActiveNonDeletedSessions(sessions), [sessions]);
  const stats = useMemo(
    () => calculateOverallStats(modules, sessions, chapters, studyLogs),
    [modules, sessions, chapters, studyLogs]
  );
  const moduleStats = useMemo(
    () => calculateModuleAnalytics(modules, sessions, chapters, studyLogs),
    [modules, sessions, chapters, studyLogs]
  );
  const weeklySeries = useMemo(
    () => calculateWeeklyActivitySeries(sessions, studyLogs),
    [sessions, studyLogs]
  );
  const conflicts = useMemo(() => detectScheduleConflicts(sessions), [sessions]);

  const weekDays = useMemo(
    () => getWeekDays(shiftDateKey(today, weekOffset * 7)),
    [today, weekOffset]
  );

  const selectedDaySessions = useMemo(
    () =>
      sortSessionsChronologically(activeSessions.filter((s) => s.activeDate === selectedDay)),
    [activeSessions, selectedDay]
  );

  const upcomingSessions = useMemo(
    () =>
      sortSessionsChronologically(
        activeSessions.filter(
          (s) => s.status !== 'completed' && s.type !== 'blocked' && s.activeDate >= today
        )
      ).slice(0, 4),
    [activeSessions, today]
  );

  const upcomingExams = useMemo(
    () => exams.filter((e) => e.date >= today).slice(0, 4),
    [exams, today]
  );

  const nextExam = upcomingExams[0] ?? null;
  const nextExamMod = nextExam ? modules.find((m) => m.id === nextExam.moduleId) : null;
  const weeklyGoalPercent = Math.min(
    100,
    Math.round((stats.weeklyActualHours / Math.max(1, settings.weeklyGoalHours)) * 100)
  );
  const weeklyRemaining = Math.max(
    0,
    Math.round((settings.weeklyGoalHours - stats.weeklyActualHours) * 10) / 10
  );

  const chartData = weeklySeries.map((pt) => ({
    ...pt,
    label: formatWeekdayShort(pt.date, settings.language),
  }));

  // SVG Ring Math for Overall Progress
  const ringRadius = 36;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (stats.overallProgress / 100) * ringCirc;

  const isCompletelyEmpty =
    activeSessions.length === 0 && exams.length === 0 && studyLogs.length === 0;

  return (
    <div className="space-y-6">
      {/* First-time empty welcome banner */}
      {isCompletelyEmpty && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl border border-violet-500/35 bg-gradient-to-r from-violet-600/20 via-indigo-600/15 to-fuchsia-600/15 p-6"
        >
          <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <h2 className="text-xl font-bold tracking-tight text-[var(--sf-text)]">
                {t('dash.emptyDashTitle')}
              </h2>
              <p className="mt-1 text-sm text-[var(--sf-text-secondary)]">
                {t('dash.emptyDashDesc')}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => openAddSession()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition-transform hover:scale-[1.02]"
              >
                <Plus className="h-4 w-4" />
                {t('dash.createFirstSession')}
              </button>
              <button
                type="button"
                onClick={() => openExamModal()}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--sf-text)] hover:border-violet-500/40"
              >
                <GraduationCap className="h-4 w-4 text-violet-500" />
                {t('dash.addExam')}
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* Main 3-Column Purple Bento Layout (matching Reference #7) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* LEFT RAIL: KPI Stack */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:col-span-3 xl:grid-cols-1">
          {/* Weekly Progress Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.03 }}
            className="sf-card p-5"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--sf-text-secondary)]">
                {t('dash.weeklyProgress')}
              </p>
              <span className="text-xs text-[var(--sf-text-muted)] tabular-nums">
                {t('dash.weeklyGoal')}: {settings.weeklyGoalHours}h
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-3xl font-bold tracking-tight text-amber-500 dark:text-amber-400 tabular-nums">
                {stats.weeklyActualHours.toFixed(1)}
              </span>
              <span className="text-sm font-medium text-[var(--sf-text-muted)]">
                {t('common.hours')}
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--sf-surface-2)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 via-violet-500 to-indigo-500 transition-all duration-700"
                style={{ width: `${weeklyGoalPercent}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-[var(--sf-text-muted)] tabular-nums">
              {weeklyRemaining > 0
                ? `${weeklyRemaining}h ${t('dash.moreToGoal')}`
                : t('dash.goalReached')}
            </p>
          </motion.div>

          {/* Overall Progress Ring Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 }}
            className="sf-card flex items-center justify-between gap-4 p-5"
          >
            <div>
              <p className="text-xs font-semibold text-[var(--sf-text-secondary)]">
                {t('dash.overallProgress')}
              </p>
              <div className="mt-2 space-y-1 text-xs text-[var(--sf-text-muted)] tabular-nums">
                <p>
                  <strong className="text-[var(--sf-text)]">{stats.completedSessions}</strong> /{' '}
                  {stats.totalActiveSessions} {t('dash.completedSessions').toLowerCase()}
                </p>
                <p>
                  <strong className="text-[var(--sf-text)]">{stats.remainingChapters}</strong>{' '}
                  {t('dash.remainingChapters').toLowerCase()}
                </p>
              </div>
            </div>
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88">
                <circle
                  cx="44"
                  cy="44"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-violet-500/15"
                />
                <circle
                  cx="44"
                  cy="44"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#sfRingGrad)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700"
                />
                <defs>
                  <linearGradient id="sfRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#A78BFA" />
                    <stop offset="100%" stopColor="#6366F1" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute text-lg font-bold text-[var(--sf-text)] tabular-nums">
                {stats.overallProgress}%
              </span>
            </div>
          </motion.div>

          {/* Study Streak Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.09 }}
            className="sf-card p-5"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sf-text-secondary)]">
                <Flame className="h-4 w-4 text-emerald-400" />
                {t('dash.studyStreak')}
              </span>
              <span className="text-[11px] font-semibold text-emerald-500 dark:text-emerald-400">
                {stats.currentStreak > 0 ? t('dash.active') : t('dash.ready')}
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-emerald-500 dark:text-emerald-400 tabular-nums">
                {stats.currentStreak}
              </span>
              <span className="text-sm text-[var(--sf-text-muted)]">{t('common.days')}</span>
            </div>
            <p className="mt-1.5 text-xs text-[var(--sf-text-muted)]">
              {stats.currentStreak > 0 ? t('dash.streakKeep') : t('dash.streakStart')}
            </p>
          </motion.div>

          {/* Next Exam Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="sf-card sf-card-interactive p-5"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-500 dark:text-rose-400">
                <GraduationCap className="h-4 w-4" />
                {t('dash.nextExam')}
              </span>
              <button
                type="button"
                onClick={() => openExamModal()}
                className="text-xs font-medium text-violet-500 hover:underline"
              >
                + {t('common.add')}
              </button>
            </div>
            {nextExam && nextExamMod ? (
              <div className="mt-3">
                <p className="text-base font-bold text-[var(--sf-text)]">
                  {nextExamMod.code} · {nextExamMod.name}
                </p>
                <p className="mt-1 text-xs text-[var(--sf-text-secondary)] tabular-nums">
                  {formatShortDate(nextExam.date, settings.language)}
                  {nextExam.time ? ` · ${nextExam.time}` : ''}
                </p>
                <p className="mt-2 text-xs font-semibold text-rose-500 dark:text-rose-400 tabular-nums">
                  {daysUntil(nextExam.date) === 0
                    ? t('dash.examToday')
                    : `${daysUntil(nextExam.date)} ${t('dash.daysLeft')}`}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[var(--sf-text-muted)]">{t('dash.noExams')}</p>
            )}
          </motion.div>
        </div>

        {/* CENTER STAGE: 3 Vibrant Gradient Cards + Smooth Weekly Area Chart */}
        <div className="flex flex-col gap-5 xl:col-span-6">
          {/* 3 Iconic Gradient Insight Cards (inspired by Reference #7) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              onClick={() => setPage('smart-schedule')}
              className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-700 p-5 text-start text-white shadow-lg shadow-blue-900/25 transition-transform hover:-translate-y-0.5"
            >
              <GitCompareArrows className="mb-3 h-5 w-5 text-white/85" />
              <h3 className="text-sm font-bold leading-snug">{t('dash.insight1Title')}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-white/85">
                {t('dash.insight1Body')}
              </p>
            </motion.button>

            <motion.button
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 }}
              onClick={() => openAddSession({ type: 'review' })}
              className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-700 p-5 text-start text-white shadow-lg shadow-violet-900/30 transition-transform hover:-translate-y-0.5"
            >
              <Lock className="mb-3 h-5 w-5 text-white/85" />
              <h3 className="text-sm font-bold leading-snug">{t('dash.insight2Title')}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-white/85">
                {t('dash.insight2Body')}
              </p>
            </motion.button>

            <motion.button
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.11 }}
              onClick={() => openAddSession({ type: 'flex' })}
              className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-pink-500 via-rose-500 to-fuchsia-600 p-5 text-start text-white shadow-lg shadow-pink-900/25 transition-transform hover:-translate-y-0.5"
            >
              <Layers className="mb-3 h-5 w-5 text-white/85" />
              <h3 className="text-sm font-bold leading-snug">{t('dash.insight3Title')}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-white/85">
                {t('dash.insight3Body')}
              </p>
            </motion.button>
          </div>

          {/* Weekly Study Activity Chart Card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14 }}
            className="sf-card flex-1 p-5 sm:p-6"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[var(--sf-text)]">
                  {t('dash.weeklyProgress')}
                </h2>
                <p className="text-xs text-[var(--sf-text-muted)] tabular-nums">
                  {t('dash.totalStudyTime')}:{' '}
                  <strong className="text-[var(--sf-text)]">
                    {formatDurationHM(stats.actualTotalMinutes, settings.language)}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setChartMetric('hours')}
                    className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      chartMetric === 'hours'
                        ? 'bg-violet-600 text-white'
                        : 'text-[var(--sf-text-secondary)] hover:text-[var(--sf-text)]'
                    }`}
                  >
                    {t('common.hours')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMetric('sessions')}
                    className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      chartMetric === 'sessions'
                        ? 'bg-violet-600 text-white'
                        : 'text-[var(--sf-text-secondary)] hover:text-[var(--sf-text)]'
                    }`}
                  >
                    {t('nav.studyPlan')}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPage('timer')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-text)] hover:border-violet-500/40"
                >
                  <Clock className="h-3.5 w-3.5 text-violet-400" />
                  {t('dash.logTime')}
                </button>
              </div>
            </div>

            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                {chartMetric === 'hours' ? (
                  <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="purpleAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.55} />
                        <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(139, 92, 246, 0.14)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#8B7FB2', fontSize: 12 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#8B7FB2', fontSize: 11 }}
                      unit="h"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: settings.theme === 'dark' ? '#17112E' : '#FFFFFF',
                        borderColor: settings.theme === 'dark' ? '#2E2356' : '#E3DEF2',
                        borderRadius: '12px',
                        color: settings.theme === 'dark' ? '#F5F3FF' : '#17122C',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="actualHours"
                      name={t('dash.actualShort')}
                      stroke="#A78BFA"
                      strokeWidth={2.8}
                      fill="url(#purpleAreaGrad)"
                      activeDot={{ r: 6, fill: '#C4B5FD', stroke: '#7C3AED', strokeWidth: 2 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="plannedHours"
                      name={t('dash.plannedShort')}
                      stroke="#38BDF8"
                      strokeWidth={1.8}
                      strokeDasharray="4 4"
                      fill="transparent"
                    />
                  </AreaChart>
                ) : (
                  <BarChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(139, 92, 246, 0.14)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#8B7FB2', fontSize: 12 }}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#8B7FB2', fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: settings.theme === 'dark' ? '#17112E' : '#FFFFFF',
                        borderColor: settings.theme === 'dark' ? '#2E2356' : '#E3DEF2',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="completedSessions" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>

            {/* Module mini legend */}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--sf-border)] pt-4 text-xs text-[var(--sf-text-secondary)]">
              {moduleStats.map((ms) => (
                <div key={ms.module.id} className="flex items-center gap-1.5 tabular-nums">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: ms.module.color }}
                  />
                  <span className="font-semibold text-[var(--sf-text)]">{ms.module.code}</span>
                  <span className="text-[var(--sf-text-muted)]">
                    {formatDurationHM(ms.actualMinutes, settings.language)}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* RIGHT RAIL: Quick Actions + Mini Calendar & Today's Focus */}
        <div className="flex flex-col gap-5 xl:col-span-3">
          {/* Quick Actions */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="sf-card p-5"
          >
            <h3 className="mb-3.5 text-sm font-bold text-[var(--sf-text)]">
              {t('dash.quickActions')}
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => openAddSession()}
                className="flex flex-col items-center gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/60 p-3 text-center transition-colors hover:border-violet-500/45 hover:bg-violet-500/10"
              >
                <CalendarPlus className="h-5 w-5 text-violet-500 dark:text-violet-300" />
                <span className="text-[11px] font-semibold text-[var(--sf-text)] leading-tight">
                  {t('common.addSession')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPage('timer')}
                className="flex flex-col items-center gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/60 p-3 text-center transition-colors hover:border-blue-500/45 hover:bg-blue-500/10"
              >
                <Timer className="h-5 w-5 text-blue-500 dark:text-blue-300" />
                <span className="text-[11px] font-semibold text-[var(--sf-text)] leading-tight">
                  {t('common.startTimer')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => openExamModal()}
                className="flex flex-col items-center gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/60 p-3 text-center transition-colors hover:border-pink-500/45 hover:bg-pink-500/10"
              >
                <GraduationCap className="h-5 w-5 text-pink-500 dark:text-pink-300" />
                <span className="text-[11px] font-semibold text-[var(--sf-text)] leading-tight">
                  {t('dash.addExam')}
                </span>
              </button>
            </div>
          </motion.div>

          {/* Mini Calendar & Today's Focus */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14 }}
            className="sf-card flex-1 p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setWeekOffset((v) => v - 1)}
                className="rounded-lg p-1.5 text-[var(--sf-text-muted)] hover:bg-[var(--sf-surface-2)]"
                aria-label="Previous week"
              >
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              </button>
              <span className="text-xs font-bold text-[var(--sf-text)]">
                {formatShortDate(weekDays[0], settings.language)} –{' '}
                {formatShortDate(weekDays[6], settings.language)}
              </span>
              <button
                type="button"
                onClick={() => setWeekOffset((v) => v + 1)}
                className="rounded-lg p-1.5 text-[var(--sf-text-muted)] hover:bg-[var(--sf-surface-2)]"
                aria-label="Next week"
              >
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              </button>
            </div>

            {/* 7-day selector */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {weekDays.map((day) => {
                const isSelected = day === selectedDay;
                const isToday = day === today;
                const hasSess = activeSessions.some((s) => s.activeDate === day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] transition-colors ${
                      isSelected
                        ? 'bg-gradient-to-b from-violet-600 to-indigo-600 font-bold text-white shadow-md shadow-violet-600/30'
                        : isToday
                          ? 'bg-violet-500/15 font-semibold text-violet-600 dark:text-violet-300'
                          : 'text-[var(--sf-text-secondary)] hover:bg-[var(--sf-surface-2)]'
                    }`}
                  >
                    <span className="text-[10px] opacity-80">
                      {formatWeekdayShort(day, settings.language).slice(0, 2)}
                    </span>
                    <span className="tabular-nums">{Number(day.slice(-2))}</span>
                    <span
                      className={`h-1 w-1 rounded-full ${
                        hasSess
                          ? isSelected
                            ? 'bg-white'
                            : 'bg-violet-500'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Day sessions list */}
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--sf-text-secondary)]">
                  {selectedDay === today ? t('dash.todaysFocus') : formatShortDate(selectedDay, settings.language)}
                </span>
                <span className="text-[11px] text-[var(--sf-text-muted)] tabular-nums">
                  {selectedDaySessions.filter((s) => s.status !== 'completed' && s.type !== 'blocked').length}{' '}
                  {t('dash.remainingForToday')}
                </span>
              </div>

              {selectedDaySessions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--sf-border)] py-5 text-center">
                  <p className="text-xs text-[var(--sf-text-muted)]">
                    {t('dash.noSessionsToday')}
                  </p>
                  <button
                    type="button"
                    onClick={() => openAddSession({ date: selectedDay })}
                    className="mt-2 text-xs font-semibold text-violet-500 hover:underline"
                  >
                    + {t('common.addSession')}
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedDaySessions.map((sess) => {
                    const mod = sess.moduleId ? modules.find((m) => m.id === sess.moduleId) : null;
                    return (
                      <button
                        key={sess.id}
                        type="button"
                        onClick={() => openSessionDetail(sess)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/50 p-3 text-start transition-colors hover:border-violet-500/45"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[var(--sf-text)]">
                            {getSessionDisplayLabel(sess, modules)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--sf-text-muted)]">
                            {t(`common.${sess.activePeriod}`)} ·{' '}
                            {sess.type === 'blocked' ? t('type.blocked') : t(`status.${sess.status}`)}
                          </p>
                        </div>
                        {sess.type === 'blocked' ? (
                          <CalendarOff className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                        ) : sess.status === 'completed' ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                        ) : (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: mod?.color ?? '#F59E0B' }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPage('study-plan')}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white transition-all hover:brightness-110"
            >
              <CalendarDays className="h-4 w-4" />
              {t('common.openPlan')}
            </button>
          </motion.div>
        </div>
      </div>

      {/* Smart Alerts Bar (only shown when real alerts exist) */}
      {(pendingProposals.length > 0 || conflicts.length > 0) && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {pendingProposals.length > 0 && (
            <button
              type="button"
              onClick={() => setPage('smart-schedule')}
              className="flex items-center justify-between gap-3 rounded-2xl border border-violet-500/35 bg-violet-500/10 p-4 text-start transition-colors hover:bg-violet-500/15"
            >
              <div className="flex items-center gap-3">
                <GitCompareArrows className="h-5 w-5 text-violet-500" />
                <div>
                  <p className="text-sm font-semibold text-[var(--sf-text)]">
                    {pendingProposals.length} {t('dash.pendingProposalsAlert')}
                  </p>
                  <p className="text-xs text-[var(--sf-text-secondary)]">
                    {t('smart.previewSubtitle')}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-violet-400 rtl:rotate-180" />
            </button>
          )}
          {conflicts.length > 0 && (
            <button
              type="button"
              onClick={() => setPage('smart-schedule')}
              className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-start transition-colors hover:bg-rose-500/15"
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-5 w-5 text-rose-500" />
                <div>
                  <p className="text-sm font-semibold text-[var(--sf-text)]">
                    {conflicts.length} {t('dash.conflictsAlert')}
                  </p>
                  <p className="text-xs text-[var(--sf-text-secondary)]">{conflicts[0]?.message}</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-rose-400 rtl:rotate-180" />
            </button>
          )}
        </div>
      )}

      {/* Module Progress (All 6 Fixed Academic Modules) */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--sf-text)]">{t('dash.moduleProgress')}</h2>
          <button
            type="button"
            onClick={() => setPage('analytics')}
            className="text-xs font-semibold text-violet-500 hover:underline dark:text-violet-300"
          >
            {t('dash.viewAll')}
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {moduleStats.map((ms) => (
            <div
              key={ms.module.id}
              onClick={() => setPage('analytics')}
              className="sf-card sf-card-interactive cursor-pointer p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-xs font-bold tracking-wide"
                      style={{ color: ms.module.color }}
                    >
                      {ms.module.code}
                    </span>
                    <span className="text-xs text-[var(--sf-text-muted)]">·</span>
                    <span className="text-xs text-[var(--sf-text-muted)] tabular-nums">
                      {ms.completedChapters}/{ms.totalChapters} {t('plan.chaptersLabel')}
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-sm font-semibold text-[var(--sf-text)]">
                    {ms.module.name}
                  </h3>
                </div>
                <span className="text-base font-bold text-[var(--sf-text)] tabular-nums">
                  {ms.chapterPercent}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--sf-surface-2)]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${ms.chapterPercent}%`,
                    backgroundColor: ms.module.color,
                  }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--sf-text-muted)] tabular-nums">
                <span>
                  {ms.completedSessions}/{ms.totalSessions} {t('nav.studyPlan')}
                </span>
                <span>{formatDurationHM(ms.actualMinutes, settings.language)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Row: Upcoming Sessions, Upcoming Exams, Recent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Upcoming Sessions */}
        <div className="sf-card p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--sf-text)]">{t('dash.upcomingSessions')}</h3>
            <button
              type="button"
              onClick={() => setPage('study-plan')}
              className="text-xs font-semibold text-violet-500 hover:underline"
            >
              {t('dash.viewAll')}
            </button>
          </div>
          {upcomingSessions.length === 0 ? (
            <EmptyState
              compact
              icon={<BookOpen className="h-5 w-5" />}
              title={t('plan.noSessionsYet')}
              description={t('dash.scheduleFirstSession')}
            />
          ) : (
            <div className="space-y-2.5">
              {upcomingSessions.map((s) => {
                const mod = s.moduleId ? modules.find((m) => m.id === s.moduleId) : null;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => openSessionDetail(s)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/40 p-3 text-start transition-colors hover:border-violet-500/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--sf-text)]">
                        {getSessionDisplayLabel(s, modules)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--sf-text-muted)] tabular-nums">
                        {formatShortDate(s.activeDate, settings.language)} · {t(`common.${s.activePeriod}`)}
                      </p>
                    </div>
                    <span
                      className="text-[11px] font-semibold"
                      style={{ color: mod?.color ?? '#F59E0B' }}
                    >
                      {t(`type.${s.type}`)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Upcoming Exams */}
        <div className="sf-card p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--sf-text)]">{t('dash.upcomingExams')}</h3>
            <button
              type="button"
              onClick={() => openExamModal()}
              className="text-xs font-semibold text-violet-500 hover:underline"
            >
              + {t('dash.addExam')}
            </button>
          </div>
          {upcomingExams.length === 0 ? (
            <EmptyState
              compact
              icon={<GraduationCap className="h-5 w-5" />}
              title={t('dash.noExams')}
              description={t('plan.manageExams')}
            />
          ) : (
            <div className="space-y-2.5">
              {upcomingExams.map((ex) => {
                const mod = modules.find((m) => m.id === ex.moduleId);
                const ms = moduleStats.find((m) => m.module.id === ex.moduleId);
                const dLeft = daysUntil(ex.date);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => openExamModal(ex)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/40 p-3 text-start transition-colors hover:border-violet-500/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--sf-text)]">
                        {mod?.code} · {mod?.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--sf-text-muted)] tabular-nums">
                        {formatShortDate(ex.date, settings.language)} · {ex.time}
                      </p>
                    </div>
                    <div className="shrink-0 text-end tabular-nums">
                      <p className="text-xs font-bold text-rose-500 dark:text-rose-400">
                        {dLeft === 0 ? t('dash.examToday') : `${dLeft}d`}
                      </p>
                      <p className="text-[10px] text-[var(--sf-text-muted)]">
                        {ms?.readinessPercent ?? 0}%
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="sf-card p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--sf-text)]">{t('dash.recentActivity')}</h3>
            <button
              type="button"
              onClick={() => setPage('history')}
              className="text-xs font-semibold text-violet-500 hover:underline"
            >
              {t('dash.viewAll')}
            </button>
          </div>
          {activityLogs.length === 0 ? (
            <EmptyState
              compact
              icon={<Clock className="h-5 w-5" />}
              title={t('history.empty')}
              description={t('dash.noActivity')}
            />
          ) : (
            <div className="space-y-3">
              {activityLogs.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-2 border-b border-[var(--sf-border)]/70 pb-2.5 last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--sf-text)]">
                      {t(`history.action.${log.action}`)}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--sf-text-secondary)]">
                      {log.description}
                    </p>
                  </div>
                  <span className="shrink-0 text-[10px] text-[var(--sf-text-muted)] tabular-nums">
                    {formatDateTime(log.timestamp, settings.language)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
