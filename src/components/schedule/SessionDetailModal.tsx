import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  Trash2,
  CalendarClock,
  AlertCircle,
  Lock,
  Timer,
  ArrowRight,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useApp } from '../../context/AppContext';
import { getSessionDisplayLabel, isSessionShifted } from '../../services/schedulerEngine';
import { formatDateTime, formatFullDate, shiftDateKey } from '../../utils/dateUtils';
import { SessionPeriod } from '../../types';

export const SessionDetailModal: React.FC = () => {
  const {
    detailSession,
    closeSessionDetail,
    modules,
    settings,
    openEditSession,
    requestDeleteSession,
    completeSession,
    markSessionMissed,
    postponeSession,
    openSessionInTimer,
    t,
  } = useApp();

  const [mode, setMode] = useState<'view' | 'complete' | 'postpone'>('view');
  const [actualMinutes, setActualMinutes] = useState<number>(60);
  const [selectedChapters, setSelectedChapters] = useState<number[]>([]);
  const [checkAdvancement, setCheckAdvancement] = useState<boolean>(true);
  const [completionNotes, setCompletionNotes] = useState<string>('');
  const [newDate, setNewDate] = useState<string>('');
  const [newPeriod, setNewPeriod] = useState<SessionPeriod>('morning');
  const [reason, setReason] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!detailSession) return;
    setMode('view');
    setError(null);
    setActualMinutes(detailSession.actualDurationMinutes ?? detailSession.plannedDurationMinutes ?? 90);
    setSelectedChapters([...detailSession.chapters]);
    setCheckAdvancement(detailSession.type !== 'review');
    setCompletionNotes(detailSession.notes);
    setNewDate(shiftDateKey(detailSession.activeDate, 1));
    setNewPeriod(detailSession.activePeriod);
    setReason('');
  }, [detailSession]);

  if (!detailSession) return null;

  const mod = detailSession.moduleId ? modules.find((m) => m.id === detailSession.moduleId) : null;
  const label = getSessionDisplayLabel(detailSession, modules);
  const shifted = isSessionShifted(detailSession);

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await completeSession(
      detailSession.id,
      actualMinutes,
      detailSession.type === 'chapter' ? selectedChapters : [],
      checkAdvancement,
      completionNotes
    );
    closeSessionDetail();
  };

  const handlePostponeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await postponeSession(detailSession.id, newDate, newPeriod, reason);
    if (!res.ok) {
      setError(res.error ?? 'Error');
      return;
    }
    closeSessionDetail();
  };

  return (
    <Modal
      open={Boolean(detailSession)}
      onClose={closeSessionDetail}
      title={
        mode === 'complete'
          ? t('sessionModal.completeTitle')
          : mode === 'postpone'
            ? t('sessionModal.postponeTitle')
            : t('sessionModal.detailsTitle')
      }
      subtitle={label}
      maxWidth="max-w-lg"
    >
      {mode === 'view' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--sf-text-secondary)]">
            {mod && (
              <span
                className="font-semibold"
                style={{ color: mod.color }}
              >
                {mod.code} · {mod.name}
              </span>
            )}
            <span>·</span>
            <span>{t(`type.${detailSession.type}Full`)}</span>
            <span>·</span>
            <span className="font-medium text-[var(--sf-text)]">
              {t(`status.${detailSession.status}`)}
            </span>
            {(detailSession.type === 'review' || detailSession.type === 'blocked') && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-violet-500 dark:text-violet-300">
                  <Lock className="h-3 w-3" />
                  {t('status.fixed')}
                </span>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/50 p-3.5">
              <p className="text-[11px] font-medium text-[var(--sf-text-muted)]">
                {t('sessionModal.originalSchedule')}
              </p>
              <p className="mt-1 text-sm font-semibold text-[var(--sf-text)]">
                {formatFullDate(detailSession.originalDate, settings.language)}
              </p>
              <p className="text-xs text-[var(--sf-text-secondary)]">
                {t(`common.${detailSession.originalPeriod}`)}
              </p>
            </div>
            <div
              className={`rounded-xl border p-3.5 ${
                shifted
                  ? 'border-violet-500/40 bg-violet-500/10'
                  : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)]/50'
              }`}
            >
              <p className="text-[11px] font-medium text-[var(--sf-text-muted)]">
                {t('sessionModal.activeSchedule')}
                {shifted && (
                  <span className="ms-1.5 text-violet-600 dark:text-violet-300">
                    · {t('status.shifted')}
                  </span>
                )}
              </p>
              <p className="mt-1 text-sm font-semibold text-[var(--sf-text)]">
                {formatFullDate(detailSession.activeDate, settings.language)}
              </p>
              <p className="text-xs text-[var(--sf-text-secondary)]">
                {t(`common.${detailSession.activePeriod}`)}
              </p>
            </div>
          </div>

          {detailSession.type !== 'blocked' && (
            <div className="flex flex-wrap gap-5 text-xs text-[var(--sf-text-secondary)] tabular-nums">
              <div className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[var(--sf-text-muted)]" />
                <span>
                  {t('sessionModal.plannedDuration')}: {detailSession.plannedDurationMinutes} {t('common.minutes')}
                </span>
              </div>
              {detailSession.actualDurationMinutes !== undefined && (
                <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {t('sessionModal.actualDuration')}: {detailSession.actualDurationMinutes} {t('common.minutes')}
                  </span>
                </div>
              )}
              {detailSession.completedAt && (
                <div className="w-full text-[var(--sf-text-muted)]">
                  {t('sessionModal.completedAt')}: {formatDateTime(detailSession.completedAt, settings.language)}
                </div>
              )}
            </div>
          )}

          {detailSession.notes && (
            <div className="rounded-xl bg-[var(--sf-surface-2)]/60 p-3.5 text-sm text-[var(--sf-text-secondary)]">
              <p className="mb-1 text-[11px] font-semibold text-[var(--sf-text-muted)]">
                {t('common.notes')}
              </p>
              <p className="whitespace-pre-wrap">{detailSession.notes}</p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-3">
            {detailSession.type !== 'blocked' && detailSession.status !== 'completed' && (
              <button
                type="button"
                onClick={() => setMode('complete')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-4 w-4" />
                {t('common.markCompleted')}
              </button>
            )}
            {detailSession.type !== 'blocked' && (
              <button
                type="button"
                onClick={() => openSessionInTimer(detailSession)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600/15 px-3 py-2.5 text-xs font-semibold text-violet-700 dark:text-violet-200 transition-colors hover:bg-violet-600/25"
              >
                <Timer className="h-4 w-4" />
                {t('sessionModal.openInTimer')}
              </button>
            )}
            {detailSession.status !== 'completed' && (
              <button
                type="button"
                onClick={() => setMode('postpone')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 px-3 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-500/25"
              >
                <CalendarClock className="h-4 w-4" />
                {t('common.postpone')}
              </button>
            )}
            {detailSession.type !== 'blocked' && detailSession.status !== 'completed' && detailSession.status !== 'missed' && (
              <button
                type="button"
                onClick={async () => {
                  await markSessionMissed(detailSession.id);
                  closeSessionDetail();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:border-rose-500/40"
              >
                <AlertCircle className="h-4 w-4" />
                {t('common.markMissed')}
              </button>
            )}
            <button
              type="button"
              onClick={() => openEditSession(detailSession)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2.5 text-xs font-semibold text-[var(--sf-text)] hover:border-violet-500/40"
            >
              <Edit3 className="h-4 w-4" />
              {t('common.edit')}
            </button>
            <button
              type="button"
              onClick={() => requestDeleteSession(detailSession)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-4 w-4" />
              {t('common.delete')}
            </button>
          </div>
        </div>
      )}

      {mode === 'complete' && (
        <form onSubmit={handleCompleteSubmit} className="space-y-4">
          <p className="text-xs text-[var(--sf-text-secondary)]">
            {t('sessionModal.completeDesc')}
          </p>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('sessionModal.actualMinutes')}
            </label>
            <input
              type="number"
              min={1}
              max={600}
              value={actualMinutes}
              onChange={(e) => setActualMinutes(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums focus:border-violet-500 focus:outline-none"
            />
          </div>

          {detailSession.type === 'chapter' && detailSession.chapters.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/40 p-3.5">
              <p className="text-xs font-semibold text-[var(--sf-text)]">
                {t('sessionModal.confirmChapters')}
              </p>
              <div className="flex flex-wrap gap-2">
                {detailSession.chapters.map((ch) => {
                  const checked = selectedChapters.includes(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() =>
                        setSelectedChapters((prev) =>
                          prev.includes(ch) ? prev.filter((n) => n !== ch) : [...prev, ch]
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        checked
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-secondary)]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t('plan.chaptersLabel')} {ch}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {detailSession.type !== 'review' && (
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--sf-text-secondary)]">
              <input
                type="checkbox"
                checked={checkAdvancement}
                onChange={(e) => setCheckAdvancement(e.target.checked)}
                className="h-4 w-4 rounded accent-violet-600"
              />
              {t('sessionModal.earlyCompletion')}
            </label>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('common.notes')}
            </label>
            <textarea
              rows={2}
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2 text-sm text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMode('view')}
              className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--sf-text)]"
            >
              {t('common.back')}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              {t('common.confirm')}
            </button>
          </div>
        </form>
      )}

      {mode === 'postpone' && (
        <form onSubmit={handlePostponeSubmit} className="space-y-4">
          <p className="text-xs text-[var(--sf-text-secondary)]">
            {t('sessionModal.postponeDesc')}
          </p>
          <div className="flex items-center gap-2 text-xs text-[var(--sf-text-muted)]">
            <span>
              {detailSession.activeDate} ({t(`common.${detailSession.activePeriod}`)})
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-violet-500 dark:text-violet-300">
              {newDate} ({t(`common.${newPeriod}`)})
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
                {t('sessionModal.newDate')}
              </label>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                required
                className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums focus:border-violet-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
                {t('sessionModal.newPeriod')}
              </label>
              <select
                value={newPeriod}
                onChange={(e) => setNewPeriod(e.target.value as SessionPeriod)}
                className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
              >
                <option value="morning">{t('common.morning')}</option>
                <option value="evening">{t('common.evening')}</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('sessionModal.reason')}
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('sessionModal.reasonPlaceholder')}
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
            />
          </div>
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMode('view')}
              className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--sf-text)]"
            >
              {t('common.back')}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-amber-600 px-5 py-2 text-xs font-semibold text-white hover:bg-amber-500"
            >
              {t('common.postpone')}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
