import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Lock,
  GitCompareArrows,
  CheckCircle2,
  AlertCircle,
  CalendarClock,
  CalendarOff,
  GraduationCap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getActiveNonDeletedSessions,
  getSessionDisplayLabel,
  isSessionShifted,
} from '../services/schedulerEngine';
import { SESSION_TYPE_META } from '../constants/modules';
import {
  formatShortDate,
  formatWeekdayShort,
  getTodayKey,
  getWeekDays,
  shiftDateKey,
} from '../utils/dateUtils';
import { SessionPeriod, SessionStatus, SessionType, StudySession } from '../types';

export const StudyPlan: React.FC = () => {
  const {
    modules,
    sessions,
    exams,
    settings,
    openAddSession,
    openSessionDetail,
    openExamModal,
    t,
  } = useApp();

  const [viewMode, setViewMode] = useState<'weekly' | 'full'>('weekly');
  const [weekOffset, setWeekOffset] = useState(0);
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const today = getTodayKey();
  const activeSessions = useMemo(() => getActiveNonDeletedSessions(sessions), [sessions]);

  const filteredSessions = useMemo(() => {
    return activeSessions.filter((s) => {
      if (moduleFilter !== 'all' && s.moduleId !== moduleFilter) return false;
      if (typeFilter !== 'all' && s.type !== (typeFilter as SessionType)) return false;
      if (statusFilter !== 'all' && s.status !== (statusFilter as SessionStatus)) return false;
      return true;
    });
  }, [activeSessions, moduleFilter, typeFilter, statusFilter]);

  const daysToShow = useMemo(() => {
    if (viewMode === 'weekly') {
      return getWeekDays(shiftDateKey(today, weekOffset * 7));
    }
    // Full plan: union of all active session dates + today + upcoming week, sorted
    const dateSet = new Set<string>(getWeekDays(today));
    for (const s of activeSessions) {
      dateSet.add(s.activeDate);
    }
    for (const ex of exams) {
      dateSet.add(ex.date);
    }
    return Array.from(dateSet).sort();
  }, [viewMode, today, weekOffset, activeSessions, exams]);

  const renderSessionCard = (sess: StudySession) => {
    const mod = sess.moduleId ? modules.find((m) => m.id === sess.moduleId) : null;
    const typeMeta = SESSION_TYPE_META[sess.type];
    const shifted = isSessionShifted(sess);

    return (
      <button
        key={sess.id}
        type="button"
        onClick={() => openSessionDetail(sess)}
        className={`group flex w-full flex-col gap-1.5 rounded-xl border p-3 text-start transition-all hover:-translate-y-0.5 ${typeMeta.bgClass} ${typeMeta.borderClass}`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            {mod && (
              <span
                className="text-[11px] font-bold"
                style={{ color: mod.color }}
              >
                {mod.code}
              </span>
            )}
            <span className={`text-[11px] font-semibold ${typeMeta.textClass}`}>
              {t(`type.${sess.type}`)}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {sess.type === 'review' && (
              <Lock className="h-3 w-3 text-violet-500" aria-label={t('status.fixed')} />
            )}
            {sess.type === 'blocked' && (
              <CalendarOff className="h-3 w-3 text-slate-500 dark:text-slate-400" aria-label={t('status.fixed')} />
            )}
            {shifted && (
              <GitCompareArrows
                className="h-3 w-3 text-indigo-400"
                aria-label={t('status.shifted')}
              />
            )}
            {sess.status === 'completed' && (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            )}
            {sess.status === 'missed' && (
              <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
            )}
            {sess.status === 'postponed' && (
              <CalendarClock className="h-3.5 w-3.5 text-amber-500" />
            )}
          </div>
        </div>

        <p className="line-clamp-2 text-xs font-semibold text-[var(--sf-text)]">
          {getSessionDisplayLabel(sess, modules)}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--sf-text-muted)] tabular-nums">
          <span>{sess.type === 'blocked' ? t('status.fixed') : t(`status.${sess.status}`)}</span>
          {sess.type !== 'blocked' && <span>{sess.plannedDurationMinutes}m</span>}
        </div>

        {shifted && (
          <p className="text-[10px] text-indigo-500 dark:text-indigo-300 tabular-nums">
            {t('plan.originalLabel')}: {formatShortDate(sess.originalDate, settings.language)}
          </p>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="sf-card flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {/* View Toggle */}
          <div className="flex items-center rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('weekly')}
              className={`rounded-lg px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'weekly'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-[var(--sf-text-secondary)] hover:text-[var(--sf-text)]'
              }`}
            >
              {t('plan.weeklyView')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('full')}
              className={`rounded-lg px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'full'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-[var(--sf-text-secondary)] hover:text-[var(--sf-text)]'
              }`}
            >
              {t('plan.fullPlanView')}
            </button>
          </div>

          {/* Week Navigation */}
          {viewMode === 'weekly' && (
            <div className="flex items-center gap-1 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-1 py-1">
              <button
                type="button"
                onClick={() => setWeekOffset((v) => v - 1)}
                className="rounded-lg p-1.5 text-[var(--sf-text-secondary)] hover:bg-[var(--sf-surface)]"
              >
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className="px-2.5 text-xs font-semibold text-[var(--sf-text)] whitespace-nowrap"
              >
                {t('common.today')}
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset((v) => v + 1)}
                className="rounded-lg p-1.5 text-[var(--sf-text-secondary)] hover:bg-[var(--sf-surface)]"
              >
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              </button>
            </div>
          )}

          {viewMode === 'weekly' && (
            <span className="text-xs font-semibold text-[var(--sf-text-secondary)] tabular-nums">
              {formatShortDate(daysToShow[0], settings.language)} –{' '}
              {formatShortDate(daysToShow[daysToShow.length - 1], settings.language)}
            </span>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            aria-label={t('plan.filterModule')}
            className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          >
            <option value="all">{t('plan.allModules')}</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label={t('plan.filterType')}
            className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          >
            <option value="all">{t('plan.allTypes')}</option>
            <option value="chapter">{t('type.chapter')}</option>
            <option value="review">{t('type.review')}</option>
            <option value="flex">{t('type.flex')}</option>
            <option value="blocked">{t('type.blocked')}</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label={t('plan.filterStatus')}
            className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          >
            <option value="all">{t('plan.allStatuses')}</option>
            <option value="planned">{t('status.planned')}</option>
            <option value="in_progress">{t('status.in_progress')}</option>
            <option value="completed">{t('status.completed')}</option>
            <option value="missed">{t('status.missed')}</option>
            <option value="postponed">{t('status.postponed')}</option>
          </select>

          <button
            type="button"
            onClick={() => openExamModal()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-text)] hover:border-violet-500/40 whitespace-nowrap"
          >
            <GraduationCap className="h-3.5 w-3.5 text-pink-500" />
            {t('dash.addExam')}
          </button>
        </div>
      </div>

      {/* Type legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--sf-text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
          {t('type.chapterFull')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
          {t('type.reviewFull')} ({t('status.fixed')})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          {t('type.flexFull')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
          {t('type.blockedFull')} ({t('status.fixed')})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <GitCompareArrows className="h-3.5 w-3.5 text-indigo-400" />
          {t('status.shifted')}
        </span>
      </div>

      {/* Schedule Grid */}
      <div className="sf-card overflow-x-auto">
        <div
          className="grid min-w-[780px]"
          style={{
            gridTemplateColumns: `110px repeat(${Math.min(daysToShow.length, viewMode === 'weekly' ? 7 : daysToShow.length)}, minmax(150px, 1fr))`,
          }}
        >
          {/* Header Row */}
          <div className="sticky start-0 z-10 border-b border-e border-[var(--sf-border)] bg-[var(--sf-surface)] p-3 text-xs font-semibold text-[var(--sf-text-muted)]">
            {t('sessionModal.period')}
          </div>
          {daysToShow.map((day) => {
            const isToday = day === today;
            const dayExams = exams.filter((e) => e.date === day);
            return (
              <div
                key={day}
                className={`border-b border-e border-[var(--sf-border)] p-3 last:border-e-0 ${
                  isToday ? 'bg-violet-500/12' : 'bg-[var(--sf-surface)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div>
                    <p
                      className={`text-[11px] font-semibold ${
                        isToday ? 'text-violet-600 dark:text-violet-300' : 'text-[var(--sf-text-muted)]'
                      }`}
                    >
                      {formatWeekdayShort(day, settings.language)}
                    </p>
                    <p className="text-sm font-bold text-[var(--sf-text)] tabular-nums">
                      {formatShortDate(day, settings.language)}
                    </p>
                  </div>
                  {isToday && (
                    <span className="text-[10px] font-bold text-violet-600 dark:text-violet-300">
                      {t('common.today')}
                    </span>
                  )}
                </div>
                {dayExams.map((ex) => {
                  const mod = modules.find((m) => m.id === ex.moduleId);
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => openExamModal(ex)}
                      className="mt-1.5 flex w-full items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:text-rose-300"
                    >
                      <GraduationCap className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {mod?.code} {ex.time}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Morning & Evening Rows */}
          {(['morning', 'evening'] as SessionPeriod[]).map((period) => (
            <React.Fragment key={period}>
              <div className="sticky start-0 z-10 flex items-center border-b border-e border-[var(--sf-border)] bg-[var(--sf-surface)] p-3 text-xs font-bold text-[var(--sf-text-secondary)] last:border-b-0">
                {t(`common.${period}`)}
              </div>
              {daysToShow.map((day) => {
                const slotSessions = filteredSessions.filter(
                  (s) => s.activeDate === day && s.activePeriod === period
                );
                const isToday = day === today;
                return (
                  <div
                    key={`${day}_${period}`}
                    className={`min-h-[126px] space-y-2 border-b border-e border-[var(--sf-border)] p-2.5 last:border-e-0 ${
                      isToday ? 'bg-violet-500/5' : ''
                    }`}
                  >
                    {slotSessions.map(renderSessionCard)}
                    {slotSessions.length === 0 && (
                      <button
                        type="button"
                        onClick={() => openAddSession({ date: day, period })}
                        className="flex h-full min-h-[100px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--sf-border)]/80 text-[11px] text-[var(--sf-text-muted)] transition-colors hover:border-violet-500/45 hover:bg-violet-500/8 hover:text-violet-500"
                      >
                        <Plus className="h-4 w-4" />
                        <span>{t('common.add')}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};
