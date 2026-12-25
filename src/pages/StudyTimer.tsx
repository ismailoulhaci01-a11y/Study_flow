import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Pause, Square, RotateCcw, Plus, Clock, AlertCircle, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatClock, formatDateTime } from '../utils/dateUtils';
import { getActiveNonDeletedSessions, getSessionDisplayLabel } from '../services/schedulerEngine';
import { TimerPhase } from '../types';
import { Modal } from '../components/ui/Modal';

export const StudyTimer: React.FC = () => {
  const {
    timer,
    timerWasRestoredPaused,
    dismissTimerRestoredBanner,
    modules,
    sessions,
    studyLogs,
    settings,
    startTimer,
    pauseTimer,
    resumeTimer,
    stopAndLogTimer,
    resetTimer,
    setTimerPhase,
    setTimerPomodoroMode,
    linkTimerContext,
    addManualStudyLog,
    t,
  } = useApp();

  const [manualOpen, setManualOpen] = useState(false);
  const [manualMinutes, setManualMinutes] = useState(45);
  const [manualModuleId, setManualModuleId] = useState<string>('');
  const [manualNotes, setManualNotes] = useState('');

  const activeSessions = getActiveNonDeletedSessions(sessions).filter(
    (s) => s.status !== 'completed' && s.type !== 'blocked'
  );
  const linkedSession = timer.sessionId
    ? sessions.find((s) => s.id === timer.sessionId && !s.isDeleted)
    : null;
  const linkedMod = timer.moduleId ? modules.find((m) => m.id === timer.moduleId) : null;

  const displayedSeconds = timer.pomodoroEnabled
    ? Math.max(0, timer.targetSeconds - timer.elapsedSeconds)
    : timer.elapsedSeconds;

  const progressRatio = timer.pomodoroEnabled
    ? Math.min(1, timer.elapsedSeconds / Math.max(1, timer.targetSeconds))
    : Math.min(1, (timer.elapsedSeconds % 3600) / 3600);

  // Glowing ring SVG dimensions
  const size = 280;
  const stroke = 11;
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - progressRatio);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await addManualStudyLog({
      moduleId: manualModuleId || null,
      sessionId: null,
      chapterNumber: null,
      durationMinutes: manualMinutes,
      notes: manualNotes,
    });
    setManualNotes('');
    setManualOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Restored Paused Warning Banner */}
      {timerWasRestoredPaused && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-700 dark:text-amber-200"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
            {t('timer.restoredPaused')}
          </span>
          <button
            type="button"
            onClick={dismissTimerRestoredBanner}
            className="rounded-lg p-1 hover:bg-amber-500/15"
          >
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Main Immersive Glowing Timer Card (inspired by Reference #7) */}
        <div className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-gradient-to-b from-[#170F2E] via-[#120B24] to-[#0D091B] p-6 text-white shadow-2xl shadow-purple-950/40 sm:p-10 xl:col-span-8">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(168,85,247,0.22),transparent_60%)]" />

          <div className="relative z-10 flex flex-col items-center">
            {/* Mode Switch & Phase Tabs */}
            <div className="mb-8 flex flex-wrap items-center justify-center gap-2">
              {timer.pomodoroEnabled ? (
                (['focus', 'short_break', 'long_break'] as TimerPhase[]).map((ph) => {
                  const active = timer.phase === ph;
                  return (
                    <button
                      key={ph}
                      type="button"
                      onClick={() => setTimerPhase(ph)}
                      className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                        active
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-600/40'
                          : 'border border-white/10 bg-white/5 text-purple-200/80 hover:bg-white/10'
                      }`}
                    >
                      {t(`timer.${ph === 'short_break' ? 'shortBreak' : ph === 'long_break' ? 'longBreak' : 'focus'}`)}
                    </button>
                  );
                })
              ) : (
                <span className="rounded-xl bg-violet-600/25 px-4 py-2 text-xs font-semibold text-purple-200">
                  {t('timer.freeMode')}
                </span>
              )}
            </div>

            {/* Glowing Circular Progress Ring */}
            <div className="relative flex items-center justify-center">
              <svg width={size} height={size} className="-rotate-90 drop-shadow-[0_0_24px_rgba(168,85,247,0.45)]">
                <defs>
                  <linearGradient id="timerGlowGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#E9D5FF" />
                    <stop offset="45%" stopColor="#C084FC" />
                    <stop offset="100%" stopColor="#7C3AED" />
                  </linearGradient>
                </defs>
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth={stroke}
                />
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke="url(#timerGlowGrad)"
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-500 ease-out"
                />
              </svg>

              <div className="absolute flex flex-col items-center text-center">
                <span className="font-mono-nums text-5xl font-bold tracking-tight text-white sm:text-6xl">
                  {formatClock(displayedSeconds)}
                </span>
                <span className="mt-2 text-xs font-medium text-purple-200/75">
                  {timer.pomodoroEnabled ? t('timer.remaining') : t('timer.elapsed')}
                </span>

                {/* Controls directly beneath clock */}
                <div className="mt-5 flex items-center gap-3">
                  {timer.status === 'idle' && (
                    <button
                      type="button"
                      onClick={startTimer}
                      className="inline-flex h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-6 text-sm font-bold text-white shadow-lg shadow-violet-600/40 transition-transform hover:scale-105"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      {t('timer.start')}
                    </button>
                  )}
                  {timer.status === 'running' && (
                    <button
                      type="button"
                      onClick={pauseTimer}
                      className="inline-flex h-12 items-center gap-2 rounded-2xl bg-amber-500 px-6 text-sm font-bold text-white shadow-lg shadow-amber-600/30 transition-transform hover:scale-105"
                    >
                      <Pause className="h-4 w-4 fill-current" />
                      {t('timer.pause')}
                    </button>
                  )}
                  {timer.status === 'paused' && (
                    <button
                      type="button"
                      onClick={resumeTimer}
                      className="inline-flex h-12 items-center gap-2 rounded-2xl bg-emerald-500 px-6 text-sm font-bold text-white shadow-lg shadow-emerald-600/30 transition-transform hover:scale-105"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      {t('timer.resume')}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Secondary Controls */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={timer.elapsedSeconds < 10}
                onClick={stopAndLogTimer}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15 disabled:opacity-40"
              >
                <Square className="h-3.5 w-3.5 fill-current text-rose-400" />
                {t('timer.stop')}
              </button>
              <button
                type="button"
                onClick={resetTimer}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-purple-100 transition-colors hover:bg-white/15"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('timer.reset')}
              </button>
              <button
                type="button"
                onClick={() => setTimerPomodoroMode(!timer.pomodoroEnabled)}
                className="rounded-xl border border-purple-400/30 bg-purple-500/15 px-4 py-2 text-xs font-semibold text-purple-200 transition-colors hover:bg-purple-500/25"
              >
                {timer.pomodoroEnabled ? t('timer.freeMode') : t('timer.pomodoroMode')}
              </button>
            </div>

            {/* Current Task Pill (matching Reference #7 bottom card) */}
            <div className="mt-8 w-full max-w-md rounded-2xl border border-white/12 bg-white/5 p-4 text-center backdrop-blur">
              <p className="text-[11px] font-medium text-purple-200/70">{t('timer.currentTask')}</p>
              <p className="mt-1 text-sm font-bold text-white">
                {linkedSession
                  ? getSessionDisplayLabel(linkedSession, modules)
                  : linkedMod
                    ? `${linkedMod.code} — ${linkedMod.name}`
                    : t('timer.noTaskLinked')}
              </p>
              <p className="mt-1 text-[11px] text-purple-200/60 tabular-nums">
                {t('timer.completedCycles')}: {timer.completedPomodoros}
              </p>
            </div>
          </div>
        </div>

        {/* Right Side: Link Context & Recent Study Logs */}
        <div className="space-y-5 xl:col-span-4">
          <div className="sf-card space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--sf-text)]">{t('timer.linkSession')}</h3>
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-500 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('timer.manualLog')}
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
                {t('timer.linkModule')}
              </label>
              <select
                value={timer.moduleId ?? ''}
                onChange={(e) =>
                  linkTimerContext({ moduleId: e.target.value || null, sessionId: null })
                }
                className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-xs text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
              >
                <option value="">{t('common.none')}</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
                {t('timer.linkSession')}
              </label>
              <select
                value={timer.sessionId ?? ''}
                onChange={(e) => {
                  const sid = e.target.value || null;
                  const found = sid ? activeSessions.find((s) => s.id === sid) : null;
                  linkTimerContext({
                    sessionId: sid,
                    moduleId: found ? found.moduleId : timer.moduleId,
                    chapterNumber: found?.chapters[0] ?? null,
                  });
                }}
                className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-xs text-[var(--sf-text)] focus:border-violet-500 focus:outline-none"
              >
                <option value="">{t('common.none')}</option>
                {activeSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {getSessionDisplayLabel(s, modules)} ({s.activeDate})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
                {t('timer.linkChapter')}
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={timer.chapterNumber ?? ''}
                onChange={(e) =>
                  linkTimerContext({
                    chapterNumber: e.target.value ? Number(e.target.value) : null,
                  })
                }
                placeholder="1"
                className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-xs text-[var(--sf-text)] tabular-nums focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="sf-card p-5">
            <h3 className="mb-3.5 text-sm font-bold text-[var(--sf-text)]">
              {t('timer.recentLogs')}
            </h3>
            {studyLogs.length === 0 ? (
              <p className="text-xs text-[var(--sf-text-muted)]">{t('timer.noLogs')}</p>
            ) : (
              <div className="max-h-72 space-y-2.5 overflow-y-auto pe-1">
                {studyLogs.slice(0, 12).map((log) => {
                  const mod = log.moduleId ? modules.find((m) => m.id === log.moduleId) : null;
                  const min = Math.max(1, Math.round(log.durationSeconds / 60));
                  return (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/40 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--sf-text)]">
                          {mod ? `${mod.code}` : t('timer.noTaskLinked')}
                          {log.chapterNumber ? ` · Ch. ${log.chapterNumber}` : ''}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[var(--sf-text-muted)] tabular-nums">
                          {formatDateTime(log.endTime, settings.language)} · {log.mode}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono-nums text-xs font-bold text-violet-500 dark:text-violet-300">
                        <Clock className="h-3 w-3" />
                        {min}m
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Manual Study Log Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title={t('timer.manualLogTitle')}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('sessionModal.module')}
            </label>
            <select
              value={manualModuleId}
              onChange={(e) => setManualModuleId(e.target.value)}
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-sm text-[var(--sf-text)]"
            >
              <option value="">{t('common.none')}</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('sessionModal.actualMinutes')}
            </label>
            <input
              type="number"
              min={1}
              max={600}
              value={manualMinutes}
              onChange={(e) => setManualMinutes(Number(e.target.value))}
              required
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-sm text-[var(--sf-text)] tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('common.notes')}
            </label>
            <input
              type="text"
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3 py-2 text-sm text-[var(--sf-text)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2 text-xs font-semibold"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-violet-600 px-5 py-2 text-xs font-semibold text-white"
            >
              {t('common.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
