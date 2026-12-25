import React, { useState } from 'react';
import { AlertTriangle, History, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { useApp } from '../../context/AppContext';
import { getSessionDisplayLabel } from '../../services/schedulerEngine';
import { formatFullDate } from '../../utils/dateUtils';

export const StrictDeleteModal: React.FC = () => {
  const { deleteTarget, cancelDeleteSession, confirmDeleteSession, modules, settings, t } = useApp();
  const [submitting, setSubmitting] = useState(false);

  if (!deleteTarget) return null;

  const mod = deleteTarget.moduleId ? modules.find((m) => m.id === deleteTarget.moduleId) : null;
  const label = getSessionDisplayLabel(deleteTarget, modules);

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await confirmDeleteSession(deleteTarget.id);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(deleteTarget)}
      onClose={cancelDeleteSession}
      title={t('delete.title')}
      strict
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
          <div className="space-y-1">
            <p className="font-semibold">{label}</p>
            <p className="text-xs opacity-90">
              {mod ? `${mod.name} · ` : ''}
              {formatFullDate(deleteTarget.activeDate, settings.language)} ·{' '}
              {t(`common.${deleteTarget.activePeriod}`)}
            </p>
          </div>
        </div>

        <p className="text-sm text-[var(--sf-text-secondary)]">{t('delete.warning')}</p>

        <div className="flex items-start gap-2.5 rounded-xl border border-violet-500/25 bg-violet-500/8 p-3.5 text-xs text-[var(--sf-text-secondary)]">
          <History className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
          <div className="space-y-1">
            <p>{t('delete.historyNote')}</p>
            <p className="text-[var(--sf-text-muted)]">{t('delete.strictNote')}</p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={submitting}
            onClick={cancelDeleteSession}
            className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2.5 text-sm font-medium text-[var(--sf-text)] transition-colors hover:border-violet-500/40 disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
            {submitting ? t('delete.deleting') : t('delete.confirmBtn')}
          </button>
        </div>
      </div>
    </Modal>
  );
};
