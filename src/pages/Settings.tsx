import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  Database,
  RotateCcw,
  Trash2,
  AlertTriangle,
  Sun,
  Moon,
  Globe,
  HardDrive,
  Cloud,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { BackupFrequency, BackupRecord, BackupSnapshot } from '../types';
import {
  buildBackupSnapshot,
  createLocalBackup,
  downloadBackupFile,
  resetAllDataSafely,
  restoreFromSnapshot,
  validateBackupJson,
} from '../services/backupService';
import { formatDateTime } from '../utils/dateUtils';
import { Modal } from '../components/ui/Modal';

export const Settings: React.FC = () => {
  const {
    settings,
    backups,
    sessions,
    chapters,
    exams,
    studyLogs,
    activityLogs,
    projectStorage,
    cloudSync,
    flushCloudSync,
    updateSettings,
    reloadAll,
    pushToast,
    t,
  } = useApp();
  const { user, signOutUser } = useAuth();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [restorePreview, setRestorePreview] = useState<{
    snapshot: BackupSnapshot;
    source: 'backup_restored' | 'data_imported';
  } | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [busy, setBusy] = useState(false);

  const handleManualBackup = async () => {
    setBusy(true);
    try {
      await createLocalBackup('manual');
      await reloadAll();
      pushToast('success', t('history.action.backup_created'));
    } catch {
      pushToast('error', 'Backup failed');
    } finally {
      setBusy(false);
    }
  };

  const handleExportJson = async () => {
    const snap = await buildBackupSnapshot();
    downloadBackupFile(snap);
    pushToast('success', t('common.export'));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = validateBackupJson(text);
      if (!result.valid || !result.snapshot) {
        pushToast('error', t('settings.invalidBackup'), result.error);
        return;
      }
      setRestorePreview({ snapshot: result.snapshot, source: 'data_imported' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRestoreStored = (bkp: BackupRecord) => {
    const result = validateBackupJson(bkp.payloadJson);
    if (!result.valid || !result.snapshot) {
      pushToast('error', t('settings.invalidBackup'), result.error);
      return;
    }
    setRestorePreview({ snapshot: result.snapshot, source: 'backup_restored' });
  };

  const confirmRestore = async () => {
    if (!restorePreview) return;
    setBusy(true);
    try {
      await restoreFromSnapshot(restorePreview.snapshot, restorePreview.source);
      await reloadAll();
      pushToast(
        'success',
        t(
          restorePreview.source === 'data_imported'
            ? 'history.action.data_imported'
            : 'history.action.backup_restored'
        )
      );
      setRestorePreview(null);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    setBusy(true);
    try {
      await resetAllDataSafely();
      await reloadAll();
      setResetConfirmText('');
      setResetOpen(false);
      pushToast('info', t('history.action.data_reset'));
    } finally {
      setBusy(false);
    }
  };

  const totalRecords =
    sessions.length + chapters.length + exams.length + studyLogs.length + activityLogs.length;

  return (
    <div className="space-y-6">
      {/* Account & Cloud Security */}
      {user && (
        <section className="sf-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? user.email ?? 'User'}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 shrink-0 rounded-2xl object-cover border border-[var(--sf-border)]"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-base font-bold text-white">
                  {(user.displayName ?? user.email ?? 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h2 className="flex items-center gap-1.5 text-base font-bold text-[var(--sf-text)]">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  {t('settings.account')}
                </h2>
                <p className="truncate text-xs text-[var(--sf-text-secondary)]">
                  {t('settings.signedInAs')}: <strong className="text-[var(--sf-text)]">{user.email}</strong>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await flushCloudSync().catch(() => {});
                await signOutUser();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4 rtl:rotate-180" />
              {t('settings.signOut')}
            </button>
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
              cloudSync.error
                ? 'border-rose-500/35 bg-rose-500/8 text-rose-700 dark:text-rose-200'
                : cloudSync.connected
                  ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-200'
                  : 'border-amber-500/30 bg-amber-500/8 text-amber-700 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Cloud className="h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold text-[var(--sf-text)]">{t('settings.cloudSyncTitle')}</p>
                <p className="text-[11px] break-words">
                  {cloudSync.error
                    ? (() => {
                        try {
                          const parsed = JSON.parse(cloudSync.error) as {
                            error?: string;
                            operationType?: string;
                            path?: string | null;
                          };
                          const details = [parsed.operationType, parsed.path]
                            .filter(Boolean)
                            .join(' · ');
                          return `${t('settings.cloudSyncError')}: ${parsed.error ?? cloudSync.error}${details ? ` (${details})` : ''}`;
                        } catch {
                          return `${t('settings.cloudSyncError')}: ${cloudSync.error}`;
                        }
                      })()
                    : cloudSync.syncing
                      ? t('settings.cloudSyncing')
                      : t('settings.cloudSyncConnected')}
                </p>
              </div>
            </div>
            {cloudSync.lastSyncedAt && (
              <span className="text-[11px] text-[var(--sf-text-muted)] tabular-nums">
                {formatDateTime(cloudSync.lastSyncedAt, settings.language)}
              </span>
            )}
          </div>
        </section>
      )}

      {/* Language & Theme */}
      <section className="sf-card p-6 space-y-5">
        <h2 className="text-base font-bold text-[var(--sf-text)]">{t('settings.general')}</h2>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('settings.language')}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--sf-text-muted)]">
              {t('settings.languageDesc')}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => updateSettings({ language: 'en' })}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                  settings.language === 'en'
                    ? 'border-violet-500 bg-violet-600 text-white'
                    : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)] text-[var(--sf-text)]'
                }`}
              >
                <Globe className="h-4 w-4" />
                English (LTR)
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ language: 'ar' })}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                  settings.language === 'ar'
                    ? 'border-violet-500 bg-violet-600 text-white'
                    : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)] text-[var(--sf-text)]'
                }`}
              >
                <Globe className="h-4 w-4" />
                العربية (RTL)
              </button>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('settings.theme')}
            </p>
            <div className="mt-3 flex gap-2 pt-4">
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'dark' })}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                  settings.theme === 'dark'
                    ? 'border-violet-500 bg-violet-600 text-white'
                    : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)] text-[var(--sf-text)]'
                }`}
              >
                <Moon className="h-4 w-4" />
                {t('settings.dark')}
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'light' })}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                  settings.theme === 'light'
                    ? 'border-violet-500 bg-violet-600 text-white'
                    : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)] text-[var(--sf-text)]'
                }`}
              >
                <Sun className="h-4 w-4" />
                {t('settings.light')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Scheduling & Goals */}
      <section className="sf-card p-6 space-y-5">
        <h2 className="text-base font-bold text-[var(--sf-text)]">{t('settings.schedule')}</h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('settings.scheduleMode')}
            </label>
            <select
              value={settings.scheduleMode}
              onChange={(e) =>
                updateSettings({ scheduleMode: e.target.value as 'automatic' | 'manual' })
              }
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)]"
            >
              <option value="automatic">{t('smart.autoMode')}</option>
              <option value="manual">{t('smart.manualMode')}</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('settings.weeklyGoal')}
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={settings.weeklyGoalHours}
              onChange={(e) =>
                updateSettings({ weeklyGoalHours: Math.max(1, Number(e.target.value)) })
              }
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('settings.defaultDuration')}
            </label>
            <input
              type="number"
              min={15}
              max={360}
              step={15}
              value={settings.defaultSessionMinutes}
              onChange={(e) =>
                updateSettings({ defaultSessionMinutes: Math.max(15, Number(e.target.value)) })
              }
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <label className="flex cursor-pointer items-center gap-3 text-xs text-[var(--sf-text-secondary)]">
            <input
              type="checkbox"
              checked={settings.autoAdvanceEnabled}
              onChange={(e) => updateSettings({ autoAdvanceEnabled: e.target.checked })}
              className="h-4 w-4 accent-violet-600"
            />
            {t('settings.autoAdvance')}
          </label>
          <label className="flex cursor-pointer items-center gap-3 text-xs text-[var(--sf-text-secondary)]">
            <input
              type="checkbox"
              checked={settings.smartAlertsEnabled}
              onChange={(e) => updateSettings({ smartAlertsEnabled: e.target.checked })}
              className="h-4 w-4 accent-violet-600"
            />
            {t('settings.smartAlerts')}
          </label>
        </div>
      </section>

      {/* Timer & Pomodoro Settings */}
      <section className="sf-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[var(--sf-text)]">{t('settings.timer')}</h2>

        <label className="flex cursor-pointer items-center gap-3 text-xs text-[var(--sf-text-secondary)]">
          <input
            type="checkbox"
            checked={settings.pomodoroEnabled}
            onChange={(e) => updateSettings({ pomodoroEnabled: e.target.checked })}
            className="h-4 w-4 accent-violet-600"
          />
          {t('settings.pomodoroEnabled')}
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('settings.focusMin')}
            </label>
            <input
              type="number"
              min={5}
              max={180}
              value={settings.pomodoroFocusMinutes}
              onChange={(e) =>
                updateSettings({ pomodoroFocusMinutes: Math.max(5, Number(e.target.value)) })
              }
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('settings.shortBreakMin')}
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={settings.pomodoroShortBreakMinutes}
              onChange={(e) =>
                updateSettings({ pomodoroShortBreakMinutes: Math.max(1, Number(e.target.value)) })
              }
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('settings.longBreakMin')}
            </label>
            <input
              type="number"
              min={5}
              max={90}
              value={settings.pomodoroLongBreakMinutes}
              onChange={(e) =>
                updateSettings({ pomodoroLongBreakMinutes: Math.max(5, Number(e.target.value)) })
              }
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)] tabular-nums"
            />
          </div>
        </div>
      </section>

      {/* Backup & Restore */}
      <section className="sf-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--sf-text)]">{t('settings.backup')}</h2>
            <p className="mt-1 max-w-2xl text-xs text-[var(--sf-text-secondary)]">
              {t('settings.backupNote')}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[var(--sf-text-muted)] tabular-nums">
            <HardDrive className="h-4 w-4 text-violet-400" />
            <span>
              {t('settings.storageInfo')}: <strong className="text-[var(--sf-text)]">{totalRecords}</strong>{' '}
              {t('settings.records')}
            </span>
          </div>
        </div>

        {/* Project Folder Shared Storage Status */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            projectStorage.available
              ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-200'
              : 'border-amber-500/30 bg-amber-500/8 text-amber-700 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <Database className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold text-[var(--sf-text)]">
                {t('settings.projectStorageTitle')}
              </p>
              <p className="mt-0.5 text-[11px]">
                {projectStorage.available
                  ? t('settings.projectStorageConnected')
                  : t('settings.projectStorageFallback')}
              </p>
            </div>
          </div>
          <div className="text-end text-[11px] tabular-nums">
            <p className="font-mono-nums font-semibold text-[var(--sf-text)]">
              {projectStorage.filePath}
            </p>
            {projectStorage.updatedAt && (
              <p className="text-[var(--sf-text-muted)]">
                {formatDateTime(projectStorage.updatedAt, settings.language)}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text-secondary)]">
              {t('settings.autoBackupFreq')}
            </label>
            <select
              value={settings.backupFrequency}
              onChange={(e) =>
                updateSettings({ backupFrequency: e.target.value as BackupFrequency })
              }
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm text-[var(--sf-text)]"
            >
              <option value="off">{t('settings.freq.off')}</option>
              <option value="on_change">{t('settings.freq.on_change')}</option>
              <option value="hourly">{t('settings.freq.hourly')}</option>
              <option value="daily">{t('settings.freq.daily')}</option>
            </select>
            <p className="mt-1.5 text-[11px] text-[var(--sf-text-muted)] tabular-nums">
              {t('settings.lastBackup')}:{' '}
              {settings.lastAutoBackupAt
                ? formatDateTime(settings.lastAutoBackupAt, settings.language)
                : t('settings.neverBackedUp')}
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleManualBackup}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
            >
              <Database className="h-4 w-4" />
              {t('settings.createBackup')}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2.5 text-xs font-semibold text-[var(--sf-text)] hover:border-violet-500/40"
            >
              <Download className="h-4 w-4 text-blue-400" />
              {t('common.export')}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2.5 text-xs font-semibold text-[var(--sf-text)] hover:border-violet-500/40"
            >
              <Upload className="h-4 w-4 text-emerald-400" />
              {t('common.import')}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {/* Backup History List */}
        <div className="border-t border-[var(--sf-border)] pt-4">
          <h3 className="mb-3 text-xs font-bold text-[var(--sf-text-secondary)]">
            {t('settings.backupHistory')}
          </h3>
          {backups.length === 0 ? (
            <p className="text-xs text-[var(--sf-text-muted)]">{t('settings.noBackups')}</p>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto pe-1">
              {backups.slice(0, 12).map((bkp) => (
                <div
                  key={bkp.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/40 px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[var(--sf-text)]">
                      {t(`settings.type.${bkp.type}`)}
                    </span>
                    <span className="mx-2 text-[var(--sf-text-muted)]">·</span>
                    <span className="text-[var(--sf-text-secondary)] tabular-nums">
                      {formatDateTime(bkp.createdAt, settings.language)}
                    </span>
                    <span className="mx-2 text-[var(--sf-text-muted)]">·</span>
                    <span className="text-[var(--sf-text-muted)] tabular-nums">
                      {bkp.recordCount.sessions} sessions, {bkp.recordCount.exams} exams
                    </span>
                  </div>
                  {bkp.status === 'success' ? (
                    <button
                      type="button"
                      onClick={() => handleRestoreStored(bkp)}
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-600/15 px-3 py-1.5 text-[11px] font-semibold text-violet-600 dark:text-violet-300 hover:bg-violet-600/25"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {t('common.restore')}
                    </button>
                  ) : (
                    <span className="text-rose-500">{bkp.errorMessage}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Danger Zone */}
      <section className="rounded-2xl border border-rose-500/35 bg-rose-500/6 p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-rose-600 dark:text-rose-300">
              {t('settings.dangerZone')}
            </h2>
            <p className="mt-1 text-xs text-[var(--sf-text-secondary)]">
              {t('delete.resetBackupAdvice')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            <Trash2 className="h-4 w-4" />
            {t('settings.resetBtn')}
          </button>
        </div>
      </section>

      {/* Restore Preview Modal */}
      <Modal
        open={Boolean(restorePreview)}
        onClose={() => setRestorePreview(null)}
        title={t('settings.restorePreviewTitle')}
        strict
        maxWidth="max-w-md"
      >
        {restorePreview && (
          <div className="space-y-4">
            <p className="text-xs text-[var(--sf-text-secondary)]">
              {t('settings.restorePreviewDesc')}
            </p>
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/60 p-4 text-xs tabular-nums">
              <div>Sessions: <strong>{restorePreview.snapshot.sessions.length}</strong></div>
              <div>Chapters: <strong>{restorePreview.snapshot.chapters.length}</strong></div>
              <div>Exams: <strong>{restorePreview.snapshot.exams.length}</strong></div>
              <div>Study Logs: <strong>{restorePreview.snapshot.studyLogs.length}</strong></div>
              <div>History: <strong>{restorePreview.snapshot.activityLogs.length}</strong></div>
              <div>Achievements: <strong>{restorePreview.snapshot.achievements.length}</strong></div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestorePreview(null)}
                className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2 text-xs font-semibold"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={confirmRestore}
                className="rounded-xl bg-violet-600 px-5 py-2 text-xs font-semibold text-white"
              >
                {t('common.confirm')}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Strict Reset Confirmation Modal */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t('delete.resetTitle')}
        strict
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
            <p>{t('delete.resetWarning')}</p>
          </div>
          <p className="text-xs text-[var(--sf-text-secondary)]">
            {t('delete.resetBackupAdvice')}
          </p>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sf-text)]">
              {t('delete.resetTypePrompt')}
            </label>
            <input
              type="text"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="RESET"
              className="w-full rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-3.5 py-2.5 text-sm font-mono-nums text-[var(--sf-text)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setResetOpen(false);
                setResetConfirmText('');
              }}
              className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)] px-4 py-2 text-xs font-semibold"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={busy || resetConfirmText.trim().toUpperCase() !== 'RESET'}
              onClick={handleReset}
              className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              {t('settings.resetBtn')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
