import React from 'react';
import { ArrowRight, Lock, AlertTriangle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useApp } from '../../context/AppContext';
import { getSessionDisplayLabel } from '../../services/schedulerEngine';
import { formatShortDate } from '../../utils/dateUtils';

export const ShiftPreviewModal: React.FC = () => {
  const {
    previewProposal,
    setPreviewProposal,
    applyProposedShifts,
    dismissProposal,
    modules,
    settings,
    t,
  } = useApp();

  if (!previewProposal) return null;
  const { analysis } = previewProposal;

  return (
    <Modal
      open={Boolean(previewProposal)}
      onClose={() => setPreviewProposal(null)}
      title={t('smart.previewTitle')}
      subtitle={t('smart.previewSubtitle')}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-4 text-xs text-[var(--sf-text-secondary)]">
          <span>
            <strong className="text-[var(--sf-text)] tabular-nums">{analysis.proposals.length}</strong>{' '}
            {t('smart.movedCount')}
          </span>
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3.5 w-3.5 text-violet-500" />
            <strong className="text-[var(--sf-text)] tabular-nums">{analysis.fixedReviews.length}</strong>{' '}
            {t('smart.unchangedReviews')}
          </span>
        </div>

        {analysis.conflicts.length > 0 && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-600 dark:text-rose-200">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              {t('smart.conflictsTitle')}
            </div>
            <ul className="space-y-1">
              {analysis.conflicts.map((c) => (
                <li key={c.id}>{c.message}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="max-h-72 space-y-2 overflow-y-auto pe-1">
          {analysis.proposals.map((p) => {
            const label = getSessionDisplayLabel(p.session, modules);
            return (
              <div
                key={p.sessionId}
                className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/50 p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--sf-text)]">{label}</p>
                  <p className="text-[11px] text-[var(--sf-text-muted)]">{p.reason}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                  <span className="text-[var(--sf-text-secondary)]">
                    {formatShortDate(p.fromDate, settings.language)} · {t(`common.${p.fromPeriod}`)}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-violet-500" />
                  <span className="font-semibold text-violet-600 dark:text-violet-300">
                    {formatShortDate(p.toDate, settings.language)} · {t(`common.${p.toPeriod}`)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => dismissProposal(previewProposal.id)}
            className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--sf-text)]"
          >
            {t('common.reject')}
          </button>
          <button
            type="button"
            disabled={analysis.proposals.length === 0}
            onClick={() => applyProposedShifts(analysis.proposals, previewProposal.id)}
            className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-md shadow-violet-600/25 hover:brightness-110 disabled:opacity-50"
          >
            {t('common.apply')}
          </button>
        </div>
      </div>
    </Modal>
  );
};
