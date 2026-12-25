import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useApp } from '../../context/AppContext';
import { SessionPeriod, SessionType } from '../../types';
import { getTodayKey } from '../../utils/dateUtils';

export const SessionModal: React.FC = () => {
  const {
    sessionModalState,
    closeSessionModal,
    modules,
    settings,
    createSession,
    updateSession,
    t,
  } = useApp();

  const { open, mode, session, defaults } = sessionModalState;

  const [type, setType] = useState<SessionType>('chapter');
  const [moduleId, setModuleId] = useState<string>('');
  const [chaptersInput, setChaptersInput] = useState<string>('1');
  const [title, setTitle] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayKey());
  const [period, setPeriod] = useState<SessionPeriod>('morning');
  const [duration, setDuration] = useState<number>(settings.defaultSessionMinutes);
  const [notes, setNotes] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (mode === 'edit' && session) {
      setType(session.type);
      setModuleId(session.moduleId ?? '');
      setChaptersInput(session.chapters.join(', '));
      setTitle(session.title ?? '');
      setDate(session.activeDate);
      setPeriod(session.activePeriod);
      setDuration(session.plannedDurationMinutes || settings.defaultSessionMinutes);
      setNotes(session.notes);
    } else {
      setType(defaults?.type ?? 'chapter');
      setModuleId(defaults?.moduleId ?? (defaults?.type === 'flex' ? '' : modules[0]?.id ?? ''));
      setChaptersInput('1');
      setTitle('');
      setDate(defaults?.date ?? getTodayKey());
      setPeriod(defaults?.period ?? 'morning');
      setDuration(settings.defaultSessionMinutes);
      setNotes('');
    }
  }, [open, mode, session, defaults, modules, settings.defaultSessionMinutes]);

  const parseChapters = (raw: string): number[] => {
    return raw
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => Number(s))
      .filter((n) => Number.isInteger(n) && n > 0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const chapters = type === 'chapter' ? parseChapters(chaptersInput) : [];
      if (mode === 'edit' && session) {
        const res = await updateSession({
          id: session.id,
          moduleId: moduleId || null,
          chapters,
          title,
          activeDate: date,
          activePeriod: period,
          plannedDurationMinutes: duration,
          notes,
        });
        if (!res.ok) {
          setError(res.error ?? 'Error');
          return;
        }
      } else {
        const res = await createSession({
          moduleId: moduleId || null,
          type,
          chapters,
          title,
          date,
          period,
          plannedDurationMinutes: duration,
          notes,
        });
        if (!res.ok) {
          setError(res.error ?? 'Error');
          return;
        }
      }
      closeSessionModal();
    } finally {
      setSaving(false);
    }
  };

  const selectedMod = modules.find((m) => m.id === moduleId);
  const typeLocked = mode === 'edit';

  return (
    <Modal
      open={open}
      onClose={closeSessionModal}
      title={mode === 'edit' ? t('sessionModal.editTitle') : t('sessionModal.addTitle')}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Session Type Selector (locked in edit mode to enforce Flex rule) */}
        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--sf-text-secondary)]">
            {t('sessionModal.type')}
            {typeLocked && <Lock className="h-3.5 w-3.5 text-violet-400" />}
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['chapter', 'review', 'flex', 'blocked'] as SessionType[]).map((st) => {
              const active = type === st;
              const disabled = typeLocked && !active;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (typeLocked) return;
                    setType(st);
                    if (st === 'blocked') {
                      setModuleId('');
                    } else if (st === 'flex') {
                      // optional module
                    } else if (!moduleId && modules[0]) {
                      setModuleId(modules[0].id);
                    }
                  }}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? st === 'chapter'
                        ? 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-300'
                        : st === 'review'
                          ? 'border-violet-500 bg-violet-500/18 text-violet-700 dark:text-violet-300'
                          : st === 'flex'
                            ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'border-slate-500 bg-slate-500/20 text-slate-700 dark:text-slate-200'
                      : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)]/50 text-[var(--sf-text-secondary)] hover:border-violet-500/40'
                  } ${disabled ? 'cursor-not-allowed opacity-40' : ''}`}
                >
                  {t(`type.${st}`)}
                </button>
              );
            })}
          </div>
          {type === 'blocked' && (
            <p className="mt-1.5 text-[11px] text-[var(--sf-text-muted)]">
              {t('sessionModal.blockedHint')}
            </p>
          )}
          {typeLocked && (
            <p className="mt-1.5 text-[11px] text-[var(--sf-text-muted)]">
              {type === 'flex'
                ? t('sessionModal.flexLocked')
                : type === 'blocked'
                  ? t('sessionModal.blockedLocked')
                  : t('sessionModal.typeLocked')}
            </p>
          )}
        </div>

        {/* Module Selector (hidden for Blocked slots) */}
        {type !== 'blocked' && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('sessionModal.module')} {type === 'flex' ? `(${t('common.optional')})` : '*'}
            </label>
            <select
              value={moduleId}
              onChange={(e) => setModuleId(e.target.value)}
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
            >
              {type === 'flex' ? (
                <option value="">{t('sessionModal.noModule')}</option>
              ) : (
                <option value="">{t('sessionModal.selectModule')}</option>
              )}
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Chapter Input (only for Chapter sessions) */}
        {type === 'chapter' && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('sessionModal.chapters')} *
              {selectedMod && (
                <span className="ms-2 font-normal text-[var(--sf-text-muted)] tabular-nums">
                  (1–{selectedMod.totalChapters})
                </span>
              )}
            </label>
            <input
              type="text"
              value={chaptersInput}
              onChange={(e) => setChaptersInput(e.target.value)}
              placeholder="1 or 1, 2"
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums focus:border-violet-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[var(--sf-text-muted)]">
              {t('sessionModal.chaptersHint')}
            </p>
          </div>
        )}

        {/* Custom label for Review, Flex, or Blocked */}
        {type !== 'chapter' && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('sessionModal.customTitle')} ({t('common.optional')})
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'blocked'
                  ? t('sessionModal.blockedTitlePlaceholder')
                  : t('sessionModal.customTitlePlaceholder')
              }
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
            />
          </div>
        )}

        {/* Date & Period */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {mode === 'edit' ? t('sessionModal.activeSchedule') : t('sessionModal.date')}
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('sessionModal.period')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['morning', 'evening'] as SessionPeriod[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    period === p
                      ? 'border-violet-500 bg-violet-500/18 text-violet-700 dark:text-violet-200'
                      : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)]/50 text-[var(--sf-text-secondary)]'
                  }`}
                >
                  {t(`common.${p}`)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Planned Duration */}
        {type !== 'blocked' && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('sessionModal.duration')}
            </label>
            <input
              type="number"
              min={15}
              max={480}
              step={15}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums focus:border-violet-500 focus:outline-none"
            />
          </div>
        )}

        {/* Notes */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
            {t('common.notes')} ({t('common.optional')})
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('sessionModal.notesPlaceholder')}
            className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2 text-sm text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={closeSessionModal}
            className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2.5 text-sm font-medium text-[var(--sf-text)]"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-violet-600/25 transition-all hover:brightness-110 disabled:opacity-60"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
};
