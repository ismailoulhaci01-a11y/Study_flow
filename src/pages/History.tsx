import React, { useMemo, useState } from 'react';
import {
  History as HistoryIcon,
  Search,
  CheckCircle2,
  Trash2,
  CalendarClock,
  GitCompareArrows,
  PlusCircle,
  Edit3,
  Clock,
  Trophy,
  Database,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ActivityAction } from '../types';
import { formatDateTime } from '../utils/dateUtils';
import { EmptyState } from '../components/ui/EmptyState';

function getActionIcon(action: ActivityAction) {
  switch (action) {
    case 'session_created':
    case 'exam_created':
      return <PlusCircle className="h-4 w-4 text-blue-500" />;
    case 'session_updated':
    case 'exam_updated':
    case 'flex_assigned':
      return <Edit3 className="h-4 w-4 text-violet-500" />;
    case 'session_deleted':
    case 'exam_deleted':
    case 'data_reset':
      return <Trash2 className="h-4 w-4 text-rose-500" />;
    case 'session_completed':
    case 'chapter_completed':
      return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
    case 'session_postponed':
      return <CalendarClock className="h-4 w-4 text-amber-500" />;
    case 'session_missed':
      return <AlertCircle className="h-4 w-4 text-rose-400" />;
    case 'schedule_shifted':
      return <GitCompareArrows className="h-4 w-4 text-indigo-400" />;
    case 'timer_started':
    case 'timer_stopped':
    case 'timer_completed':
      return <Clock className="h-4 w-4 text-cyan-400" />;
    case 'achievement_unlocked':
      return <Trophy className="h-4 w-4 text-amber-400" />;
    case 'backup_created':
    case 'backup_restored':
    case 'data_imported':
      return <Database className="h-4 w-4 text-purple-400" />;
    default:
      return <HistoryIcon className="h-4 w-4 text-[var(--sf-text-muted)]" />;
  }
}

export const History: React.FC = () => {
  const { activityLogs, modules, settings, t } = useApp();
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');

  const uniqueActions = useMemo(() => {
    const set = new Set<ActivityAction>();
    for (const log of activityLogs) set.add(log.action);
    return Array.from(set);
  }, [activityLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activityLogs.filter((log) => {
      if (moduleFilter !== 'all' && log.moduleId !== moduleFilter) return false;
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (q && !log.description.toLowerCase().includes(q) && !log.action.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activityLogs, moduleFilter, actionFilter, search]);

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="sf-card flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('common.search')}
            className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] py-2 ps-9 pe-3 text-xs text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            aria-label={t('history.filterModule')}
            className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-xs text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          >
            <option value="all">{t('plan.allModules')}</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label={t('history.filterAction')}
            className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-xs text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          >
            <option value="all">{t('common.all')}</option>
            {uniqueActions.map((act) => (
              <option key={act} value={act}>
                {t(`history.action.${act}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Activity Feed */}
      <div className="sf-card p-5">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<HistoryIcon className="h-6 w-6" />}
            title={t('history.empty')}
            description={t('dash.noActivity')}
          />
        ) : (
          <div className="divide-y divide-[var(--sf-border)]/70">
            {filtered.map((log) => {
              const mod = log.moduleId ? modules.find((m) => m.id === log.moduleId) : null;
              return (
                <div key={log.id} className="flex items-start gap-3.5 py-4 first:pt-1 last:pb-1">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--sf-surface-2)]">
                    {getActionIcon(log.action)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[var(--sf-text)]">
                          {t(`history.action.${log.action}`)}
                        </span>
                        {mod && (
                          <span className="font-semibold" style={{ color: mod.color }}>
                            · {mod.code}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[var(--sf-text-muted)] tabular-nums">
                        {formatDateTime(log.timestamp, settings.language)}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--sf-text-secondary)]">{log.description}</p>

                    {log.reason && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-300">
                        {t('history.reason')}: {log.reason}
                      </p>
                    )}

                    {(log.oldValue || log.newValue) && (
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-mono-nums">
                        {log.oldValue && (
                          <span className="rounded-lg bg-rose-500/8 px-2 py-1 text-rose-600 dark:text-rose-300">
                            {t('history.oldValue')}: {JSON.stringify(log.oldValue)}
                          </span>
                        )}
                        {log.newValue && (
                          <span className="rounded-lg bg-emerald-500/8 px-2 py-1 text-emerald-600 dark:text-emerald-300">
                            {t('history.newValue')}: {JSON.stringify(log.newValue)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
