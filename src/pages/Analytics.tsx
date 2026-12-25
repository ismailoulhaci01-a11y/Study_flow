import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  LineChart,
  Line,
} from 'recharts';
import { CheckCircle2, AlertTriangle, Clock, BookOpen, Minus, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateModuleAnalytics,
  calculateOverallStats,
  calculateWeeklyActivitySeries,
  detectDelays,
} from '../services/analyticsService';
import { getActiveNonDeletedSessions } from '../services/schedulerEngine';
import { formatDurationHM, formatWeekdayShort } from '../utils/dateUtils';
import { EmptyState } from '../components/ui/EmptyState';

export const Analytics: React.FC = () => {
  const {
    modules,
    sessions,
    chapters,
    exams,
    studyLogs,
    settings,
    setChapterStatus,
    updateModuleTotalChapters,
    t,
  } = useApp();

  const [selectedModuleId, setSelectedModuleId] = useState<string>(modules[0]?.id ?? 'mod_se');

  const activeSessions = useMemo(() => getActiveNonDeletedSessions(sessions), [sessions]);
  const overall = useMemo(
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
  const delays = useMemo(
    () => detectDelays(modules, sessions, chapters, exams),
    [modules, sessions, chapters, exams]
  );

  const tooltipStyle = {
    backgroundColor: settings.theme === 'dark' ? '#17112E' : '#FFFFFF',
    borderColor: settings.theme === 'dark' ? '#2E2356' : '#E3DEF2',
    borderRadius: '12px',
    color: settings.theme === 'dark' ? '#F5F3FF' : '#17122C',
    fontSize: '12px',
  };

  const statusData = useMemo(() => {
    const counts = {
      completed: activeSessions.filter((s) => s.status === 'completed').length,
      planned: activeSessions.filter((s) => s.status === 'planned').length,
      postponed: activeSessions.filter((s) => s.status === 'postponed').length,
      missed: activeSessions.filter((s) => s.status === 'missed').length,
    };
    return [
      { name: t('status.completed'), value: counts.completed, color: '#10B981' },
      { name: t('status.planned'), value: counts.planned, color: '#6366F1' },
      { name: t('status.postponed'), value: counts.postponed, color: '#F59E0B' },
      { name: t('status.missed'), value: counts.missed, color: '#F43F5E' },
    ].filter((d) => d.value > 0);
  }, [activeSessions, t]);

  const plannedVsActualData = moduleStats.map((ms) => ({
    code: ms.module.code,
    planned: Math.round((ms.plannedMinutes / 60) * 10) / 10,
    actual: Math.round((ms.actualMinutes / 60) * 10) / 10,
  }));

  const radarData = moduleStats.map((ms) => ({
    subject: ms.module.code,
    progress: ms.chapterPercent,
  }));

  const completionLineData = weeklySeries.map((pt) => ({
    label: formatWeekdayShort(pt.date, settings.language),
    completed: pt.completedSessions,
    hours: pt.actualHours,
  }));

  const selectedMod = modules.find((m) => m.id === selectedModuleId) ?? modules[0];

  return (
    <div className="space-y-6">
      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="sf-card p-5">
          <p className="text-xs font-semibold text-[var(--sf-text-secondary)]">
            {t('analytics.overallCompletion')}
          </p>
          <p className="mt-2 text-3xl font-bold text-violet-500 dark:text-violet-300 tabular-nums">
            {overall.overallProgress}%
          </p>
          <p className="mt-1 text-xs text-[var(--sf-text-muted)] tabular-nums">
            {overall.completedSessions}/{overall.totalActiveSessions} {t('nav.studyPlan')}
          </p>
        </div>

        <div className="sf-card p-5">
          <p className="text-xs font-semibold text-[var(--sf-text-secondary)]">
            {t('analytics.chaptersCompleted')}
          </p>
          <p className="mt-2 text-3xl font-bold text-blue-500 dark:text-blue-300 tabular-nums">
            {overall.completedChapters}
            <span className="text-base font-normal text-[var(--sf-text-muted)]">
              /{overall.totalChapters}
            </span>
          </p>
          <p className="mt-1 text-xs text-[var(--sf-text-muted)] tabular-nums">
            {overall.remainingChapters} {t('dash.remainingChapters').toLowerCase()}
          </p>
        </div>

        <div className="sf-card p-5">
          <p className="text-xs font-semibold text-[var(--sf-text-secondary)]">
            {t('analytics.adherenceRate')}
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-500 dark:text-emerald-400 tabular-nums">
            {overall.adherenceRate}%
          </p>
          <p className="mt-1 text-xs text-[var(--sf-text-muted)] tabular-nums">
            {overall.missedSessions} {t('analytics.missedSessions').toLowerCase()}
          </p>
        </div>

        <div className="sf-card p-5">
          <p className="text-xs font-semibold text-[var(--sf-text-secondary)]">
            {t('dash.totalStudyTime')}
          </p>
          <p className="mt-2 text-3xl font-bold text-pink-500 dark:text-pink-400 tabular-nums">
            {formatDurationHM(overall.actualTotalMinutes, settings.language)}
          </p>
          <p className="mt-1 text-xs text-[var(--sf-text-muted)] tabular-nums">
            {t('analytics.plannedLabel')}: {formatDurationHM(overall.plannedTotalMinutes, settings.language)}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Status Distribution Donut */}
        <div className="sf-card p-5 lg:col-span-5">
          <h3 className="mb-4 text-sm font-bold text-[var(--sf-text)]">
            {t('analytics.statusDistribution')}
          </h3>
          {statusData.length === 0 ? (
            <EmptyState
              compact
              icon={<BookOpen className="h-5 w-5" />}
              title={t('common.noData')}
              description={t('plan.noSessionsDesc')}
            />
          ) : (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="h-52 w-52 shrink-0" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {statusData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 space-y-2.5 text-xs">
                {statusData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-2 text-[var(--sf-text-secondary)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="font-bold text-[var(--sf-text)] tabular-nums">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Planned vs Actual Time Bar Chart */}
        <div className="sf-card p-5 lg:col-span-7">
          <h3 className="mb-4 text-sm font-bold text-[var(--sf-text)]">
            {t('analytics.plannedVsActual')} ({t('common.hours')})
          </h3>
          <div className="h-56 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={plannedVsActualData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(139, 92, 246, 0.14)" vertical={false} />
                <XAxis dataKey="code" axisLine={false} tickLine={false} tick={{ fill: '#8B7FB2', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8B7FB2', fontSize: 11 }} unit="h" />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="planned" name={t('analytics.plannedLabel')} fill="#4F46E5" radius={[6, 6, 0, 0]} />
                <Bar dataKey="actual" name={t('analytics.actualLabel')} fill="#A78BFA" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Completed Sessions Over Time */}
        <div className="sf-card p-5 lg:col-span-7">
          <h3 className="mb-4 text-sm font-bold text-[var(--sf-text)]">
            {t('analytics.completedOverTime')}
          </h3>
          <div className="h-56 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={completionLineData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(139, 92, 246, 0.14)" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#8B7FB2', fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#8B7FB2', fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line
                  type="monotone"
                  dataKey="completed"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#10B981' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Module Completion Radar */}
        <div className="sf-card p-5 lg:col-span-5">
          <h3 className="mb-4 text-sm font-bold text-[var(--sf-text)]">
            {t('analytics.moduleComparison')}
          </h3>
          <div className="h-56 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="rgba(139, 92, 246, 0.25)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: '#A99EC9', fontSize: 12 }} />
                <Radar
                  name="%"
                  dataKey="progress"
                  stroke="#A78BFA"
                  fill="#8B5CF6"
                  fillOpacity={0.35}
                />
                <Tooltip contentStyle={tooltipStyle} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Delay Detection */}
      <section className="sf-card p-5">
        <h3 className="mb-3.5 text-sm font-bold text-[var(--sf-text)]">
          {t('analytics.delayDetection')}
        </h3>
        {delays.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl bg-emerald-500/10 p-4 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {t('analytics.noDelays')}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {delays.map((d) => {
              const mod = d.moduleId ? modules.find((m) => m.id === d.moduleId) : null;
              return (
                <div
                  key={d.id}
                  className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/8 p-3.5 text-xs"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div>
                    <p className="font-semibold text-[var(--sf-text)]">
                      {d.kind === 'session'
                        ? t('analytics.sessionDelay')
                        : d.kind === 'chapter'
                          ? t('analytics.chapterDelay')
                          : t('analytics.reviewDelay')}
                      {mod && <span className="ms-1.5" style={{ color: mod.color }}>· {mod.code}</span>}
                    </p>
                    <p className="mt-0.5 text-[var(--sf-text-secondary)]">{d.message}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Independent Chapter Tracker */}
      <section className="sf-card p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-[var(--sf-text)]">
              {t('analytics.chapterTracker')}
            </h3>
            <p className="text-xs text-[var(--sf-text-secondary)]">
              {t('analytics.chapterTrackerDesc')}
            </p>
          </div>
          {selectedMod && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--sf-text-muted)]">{t('analytics.editTotalChapters')}:</span>
              <button
                type="button"
                onClick={() =>
                  updateModuleTotalChapters(selectedMod.id, Math.max(1, selectedMod.totalChapters - 1))
                }
                className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface-2)] p-1.5 hover:border-violet-500/40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-6 text-center font-bold tabular-nums">{selectedMod.totalChapters}</span>
              <button
                type="button"
                onClick={() =>
                  updateModuleTotalChapters(selectedMod.id, Math.min(30, selectedMod.totalChapters + 1))
                }
                className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface-2)] p-1.5 hover:border-violet-500/40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Module tabs */}
        <div className="mb-5 flex flex-wrap gap-2">
          {modules.map((m) => {
            const active = selectedMod?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedModuleId(m.id)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  active
                    ? 'border-violet-500 bg-violet-600 text-white shadow-sm'
                    : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)]/60 text-[var(--sf-text-secondary)] hover:border-violet-500/40'
                }`}
              >
                {m.code}
              </button>
            );
          })}
        </div>

        {selectedMod && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-[var(--sf-text)]">
                {selectedMod.name} ({selectedMod.code})
              </span>
              <span className="text-xs text-[var(--sf-text-muted)] tabular-nums">
                {
                  chapters.filter(
                    (c) =>
                      c.moduleId === selectedMod.id &&
                      c.status === 'completed' &&
                      c.chapterNumber <= selectedMod.totalChapters
                  ).length
                }
                /{selectedMod.totalChapters} {t('status.completed')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {Array.from({ length: selectedMod.totalChapters }, (_, idx) => {
                const num = idx + 1;
                const rec = chapters.find(
                  (c) => c.moduleId === selectedMod.id && c.chapterNumber === num
                );
                const done = rec?.status === 'completed';
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() =>
                      setChapterStatus(selectedMod.id, num, done ? 'not_started' : 'completed')
                    }
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3.5 text-center transition-all ${
                      done
                        ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)]/40 text-[var(--sf-text-secondary)] hover:border-violet-500/45'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                    ) : (
                      <Clock className="h-5 w-5 text-[var(--sf-text-muted)]" />
                    )}
                    <span className="text-xs font-bold tabular-nums">
                      {t('plan.chaptersLabel')} {num}
                    </span>
                    <span className="text-[10px] opacity-80">
                      {done ? t('status.completed') : t('status.not_started')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
