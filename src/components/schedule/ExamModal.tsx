import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useApp } from '../../context/AppContext';
import { getTodayKey, shiftDateKey } from '../../utils/dateUtils';

export const ExamModal: React.FC = () => {
  const { examModalState, closeExamModal, modules, saveExam, deleteExam, t } = useApp();
  const { open, exam } = examModalState;

  const [moduleId, setModuleId] = useState('');
  const [date, setDate] = useState(shiftDateKey(getTodayKey(), 14));
  const [time, setTime] = useState('09:00');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (exam) {
      setModuleId(exam.moduleId);
      setDate(exam.date);
      setTime(exam.time);
      setLocation(exam.location ?? '');
      setNotes(exam.notes ?? '');
    } else {
      setModuleId(modules[0]?.id ?? '');
      setDate(shiftDateKey(getTodayKey(), 14));
      setTime('09:00');
      setLocation('');
      setNotes('');
    }
  }, [open, exam, modules]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleId || !date) return;
    await saveExam({ id: exam?.id, moduleId, date, time, location, notes });
    closeExamModal();
  };

  return (
    <Modal
      open={open}
      onClose={closeExamModal}
      title={exam ? t('exam.titleEdit') : t('exam.titleAdd')}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
            {t('sessionModal.module')}
          </label>
          <select
            value={moduleId}
            onChange={(e) => setModuleId(e.target.value)}
            required
            className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          >
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('exam.date')}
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
              {t('exam.time')}
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
            {t('exam.location')} ({t('common.optional')})
          </label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
            {t('exam.notes')} ({t('common.optional')})
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2 text-sm text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          {exam ? (
            <button
              type="button"
              onClick={async () => {
                await deleteExam(exam.id);
                closeExamModal();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t('common.delete')}
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeExamModal}
              className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--sf-text)]"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              {t('common.save')}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
