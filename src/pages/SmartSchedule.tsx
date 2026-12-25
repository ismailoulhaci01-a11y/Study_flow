import React, { useMemo, useState } from 'react';
import {
  GitCompareArrows,
  Lock,
  Layers,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  CalendarOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  detectScheduleConflicts,
  getActiveNonDeletedSessions,
  getSessionDisplayLabel,
  isSessionShifted,
  sortSessionsChronologically,
} from '../services/schedulerEngine';
import { formatShortDate } from '../utils/dateUtils';
import { EmptyState } from '../components/ui/EmptyState';

export const SmartSchedule: React.FC = () => {
  const {
    modules,
    sessions,
    settings,
    pendingProposals,
    updateSettings,
    scanForAdvancements,
    setPreviewProposal,
    applyProposedShifts,
    dismissProposal,
    openSessionDetail,
    t,
  } = useApp();

  const [onlyChanged, setOnlyChanged] = useState(false);

  const active = useMemo(() => sortSessionsChronologically(getActiveNonDeletedSessions(sessions)), [sessions]);
  const conflicts = useMemo(() => detectScheduleConflicts(sessions), [sessions]);
  const fixedReviews = useMemo(() => active.filter((s) => s.type === 'review'), [active]);
  const flexPool = useMemo(() => active.filter((s) => s.type === 'flex'), [active]);
  const blockedSlots = useMemo(() => active.filter((s) => s.type === 'blocked'), [active]);
  const comparisonRows = useMemo(
    () => (onlyChanged ? active.filter(isSessionShifted) : active),
    [active, onlyChanged]
  );

  return (
    <div className="space-y-6">
      {/* Mode Control Header */}
      <div className="sf-card flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[var(--sf-text)]">{t('smart.modeLabel')}</h2>
          <p className="text-xs text-[var(--sf-text-secondary)]">
            {settings.scheduleMode === 'automatic' ? t('smart.autoDesc') : t('smart.manualDesc')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] p-1 text-xs">
            <button
              type="button"
              onClick={() => updateSettings({ scheduleMode: 'automatic' })}
              className={`rounded-lg px-3.5 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                settings.scheduleMode === 'automatic'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-[var(--sf-text-secondary)]'
              }`}
            >
              {t('smart.autoMode')}
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ scheduleMode: 'manual' })}
              className={`rounded-lg px-3.5 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                settings.scheduleMode === 'manual'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-[var(--sf-text-secondary)]'
              }`}
            >
              {t('smart.manualMode')}
            </button>
          </div>

          <button
            type="button"
            onClick={scanForAdvancements}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-violet-600/25 hover:brightness-110 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t('smart.runCheck')}
          </button>
        </div>
      </div>

      {/* Conflicts & Pending Proposals */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Pending Shift Proposals */}
        <div className="sf-card p-5">
          <h3 className="mb-3.5 flex items-center gap-2 text-sm font-bold text-[var(--sf-text)]">
            <GitCompareArrows className="h-4 w-4 text-violet-500" />
            {t('smart.pendingProposals')}
          </h3>
          {pendingProposals.length === 0 ? (
            <EmptyState
              compact
              icon={<CheckCircle2 className="h-5 w-5" />}
              title={t('smart.noProposals')}
              description={t('smart.previewSubtitle')}
            />
          ) : (
            <div className="space-y-3">
              {pendingProposals.map((prop) => (
                <div
                  key={prop.id}
                  className="rounded-xl border border-violet-500/35 bg-violet-500/8 p-4"
                >
                  <p className="text-xs font-semibold text-[var(--sf-text)]">
                    {prop.analysis.proposals.length} {t('smart.movedCount')} ·{' '}
                    {prop.analysis.fixedReviews.length} {t('smart.unchangedReviews')}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--sf-text-secondary)]">
                    {prop.analysis.summary}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewProposal(prop)}
                      className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-text)]"
                    >
                      {t('common.viewDetails')}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyProposedShifts(prop.analysis.proposals, prop.id)}
                      className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {t('common.apply')}
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissProposal(prop.id)}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--sf-text-muted)] hover:text-[var(--sf-text)]"
                    >
                      {t('common.reject')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Detected Conflicts */}
        <div className="sf-card p-5">
          <h3 className="mb-3.5 flex items-center gap-2 text-sm font-bold text-[var(--sf-text)]">
            <AlertTriangle className="h-4 w-4 text-rose-500" />
            {t('smart.conflictsTitle')}
          </h3>
          {conflicts.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-emerald-500/10 p-4 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {t('smart.noConflicts')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {conflicts.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-200"
                >
                  <p className="font-semibold">
                    {formatShortDate(c.date, settings.language)} · {t(`common.${c.period}`)}
                  </p>
                  <p className="mt-0.5">{c.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Original vs Active Comparison Table */}
      <section className="sf-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sf-border)] p-5">
          <h3 className="text-sm font-bold text-[var(--sf-text)]">
            {t('smart.originalVsActive')}
          </h3>
          <div className="flex items-center rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setOnlyChanged(false)}
              className={`rounded-lg px-3 py-1 font-semibold ${
                !onlyChanged ? 'bg-violet-600 text-white' : 'text-[var(--sf-text-secondary)]'
              }`}
            >
              {t('smart.showAll')}
            </button>
            <button
              type="button"
              onClick={() => setOnlyChanged(true)}
              className={`rounded-lg px-3 py-1 font-semibold ${
                onlyChanged ? 'bg-violet-600 text-white' : 'text-[var(--sf-text-secondary)]'
              }`}
            >
              {t('smart.onlyChanged')}
            </button>
          </div>
        </div>

        {comparisonRows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              compact
              icon={<GitCompareArrows className="h-5 w-5" />}
              title={t('smart.noDifferences')}
              description={t('dash.insight1Body')}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--sf-border)] bg-[var(--sf-surface-2)]/50 text-[var(--sf-text-muted)]">
                  <th className="px-5 py-3 text-start font-semibold">{t('sessionModal.detailsTitle')}</th>
                  <th className="px-5 py-3 text-start font-semibold">{t('sessionModal.type')}</th>
                  <th className="px-5 py-3 text-start font-semibold">{t('plan.originalLabel')}</th>
                  <th className="px-5 py-3 text-center font-semibold" />
                  <th className="px-5 py-3 text-start font-semibold">{t('plan.activeLabel')}</th>
                  <th className="px-5 py-3 text-start font-semibold">{t('plan.filterStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border)]/70">
                {comparisonRows.map((s) => {
                  const shifted = isSessionShifted(s);
                  return (
                    <tr
                      key={s.id}
                      onClick={() => openSessionDetail(s)}
                      className="cursor-pointer transition-colors hover:bg-[var(--sf-surface-2)]/40"
                    >
                      <td className="px-5 py-3.5 font-semibold text-[var(--sf-text)]">
                        {getSessionDisplayLabel(s, modules)}
                      </td>
                      <td className="px-5 py-3.5 text-[var(--sf-text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          {s.type === 'review' && <Lock className="h-3 w-3 text-violet-500" />}
                          {s.type === 'blocked' && (
                            <CalendarOff className="h-3 w-3 text-slate-500 dark:text-slate-400" />
                          )}
                          {t(`type.${s.type}`)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-[var(--sf-text-secondary)] tabular-nums">
                        {formatShortDate(s.originalDate, settings.language)} · {t(`common.${s.originalPeriod}`)}
                      </td>
                      <td className="px-2 py-3.5 text-center">
                        <ArrowRight
                          className={`mx-auto h-3.5 w-3.5 rtl:rotate-180 ${
                            shifted ? 'text-violet-500' : 'text-[var(--sf-text-muted)]/40'
                          }`}
                        />
                      </td>
                      <td
                        className={`px-5 py-3.5 tabular-nums ${
                          shifted
                            ? 'font-bold text-violet-600 dark:text-violet-300'
                            : 'text-[var(--sf-text-secondary)]'
                        }`}
                      >
                        {formatShortDate(s.activeDate, settings.language)} · {t(`common.${s.activePeriod}`)}
                      </td>
                      <td className="px-5 py-3.5 text-[var(--sf-text-secondary)]">
                        {t(`status.${s.status}`)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Fixed Reviews, Flex Pool & Blocked Slots */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="sf-card p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--sf-text)]">
            <Lock className="h-4 w-4 text-violet-500" />
            {t('smart.fixedReviews')}
          </h3>
          <p className="mt-1 mb-4 text-xs text-[var(--sf-text-secondary)]">
            {t('smart.fixedReviewsDesc')}
          </p>
          {fixedReviews.length === 0 ? (
            <p className="text-xs text-[var(--sf-text-muted)]">{t('smart.noReviews')}</p>
          ) : (
            <div className="space-y-2">
              {fixedReviews.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => openSessionDetail(r)}
                  className="flex w-full items-center justify-between rounded-xl border border-violet-500/30 bg-violet-500/8 p-3 text-start text-xs hover:bg-violet-500/14"
                >
                  <span className="font-semibold text-[var(--sf-text)]">
                    {getSessionDisplayLabel(r, modules)}
                  </span>
                  <span className="text-[var(--sf-text-secondary)] tabular-nums">
                    {formatShortDate(r.activeDate, settings.language)} · {t(`common.${r.activePeriod}`)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sf-card p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--sf-text)]">
            <Layers className="h-4 w-4 text-amber-500" />
            {t('smart.flexSessions')}
          </h3>
          <p className="mt-1 mb-4 text-xs text-[var(--sf-text-secondary)]">
            {t('smart.flexSessionsDesc')}
          </p>
          {flexPool.length === 0 ? (
            <p className="text-xs text-[var(--sf-text-muted)]">{t('smart.noFlex')}</p>
          ) : (
            <div className="space-y-2">
              {flexPool.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => openSessionDetail(f)}
                  className="flex w-full items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/8 p-3 text-start text-xs hover:bg-amber-500/14"
                >
                  <span className="font-semibold text-[var(--sf-text)]">
                    {getSessionDisplayLabel(f, modules)}
                  </span>
                  <span className="text-[var(--sf-text-secondary)] tabular-nums">
                    {formatShortDate(f.activeDate, settings.language)} · {t(`common.${f.activePeriod}`)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sf-card p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--sf-text)]">
            <CalendarOff className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            {t('smart.blockedSlots')}
          </h3>
          <p className="mt-1 mb-4 text-xs text-[var(--sf-text-secondary)]">
            {t('smart.blockedSlotsDesc')}
          </p>
          {blockedSlots.length === 0 ? (
            <p className="text-xs text-[var(--sf-text-muted)]">{t('smart.noBlocked')}</p>
          ) : (
            <div className="space-y-2">
              {blockedSlots.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => openSessionDetail(b)}
                  className="flex w-full items-center justify-between rounded-xl border border-dashed border-slate-500/40 bg-slate-500/8 p-3 text-start text-xs hover:bg-slate-500/15"
                >
                  <span className="font-semibold text-[var(--sf-text)]">
                    {getSessionDisplayLabel(b, modules)}
                  </span>
                  <span className="text-[var(--sf-text-secondary)] tabular-nums">
                    {formatShortDate(b.activeDate, settings.language)} · {t(`common.${b.activePeriod}`)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
