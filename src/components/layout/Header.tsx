import React, { useState, useRef, useEffect } from 'react';
import { Bell, Globe, Menu, Moon, Plus, Sun, AlertTriangle, GitCompareArrows } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatFullDate, getTodayKey } from '../../utils/dateUtils';
import { detectScheduleConflicts } from '../../services/schedulerEngine';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

const PAGE_TITLE_KEYS: Record<string, string> = {
  dashboard: 'nav.dashboard',
  'study-plan': 'nav.studyPlan',
  analytics: 'nav.analytics',
  'smart-schedule': 'nav.smartSchedule',
  timer: 'nav.timer',
  achievements: 'nav.achievements',
  history: 'nav.history',
  settings: 'nav.settings',
};

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu }) => {
  const {
    page,
    setPage,
    t,
    settings,
    updateSettings,
    openAddSession,
    sessions,
    pendingProposals,
  } = useApp();
  const [alertsOpen, setAlertsOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const conflicts = detectScheduleConflicts(sessions);
  const missedCount = sessions.filter((s) => !s.isDeleted && s.status === 'missed').length;
  const alertCount =
    (settings.smartAlertsEnabled
      ? pendingProposals.length + conflicts.length + (missedCount > 0 ? 1 : 0)
      : 0);

  const toggleLanguage = () => {
    updateSettings({ language: settings.language === 'en' ? 'ar' : 'en' });
  };

  const toggleTheme = () => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[var(--sf-border)] bg-[var(--sf-bg)]/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
          className="rounded-xl p-2 text-[var(--sf-text-secondary)] hover:bg-[var(--sf-surface-2)] lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold tracking-tight text-[var(--sf-text)]">
            {t(PAGE_TITLE_KEYS[page] ?? 'nav.dashboard')}
          </h1>
          <p className="hidden truncate text-xs text-[var(--sf-text-muted)] sm:block">
            {formatFullDate(getTodayKey(), settings.language)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* Language Toggle */}
        <button
          type="button"
          onClick={toggleLanguage}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 text-xs font-semibold text-[var(--sf-text)] transition-colors hover:border-violet-500/40 whitespace-nowrap shrink-0"
          title={t('settings.language')}
        >
          <Globe className="h-3.5 w-3.5 text-violet-500 dark:text-violet-400" />
          <span>{t('header.switchLang')}</span>
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={settings.theme === 'dark' ? t('header.themeLight') : t('header.themeDark')}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-secondary)] transition-colors hover:border-violet-500/40 hover:text-[var(--sf-text)] shrink-0"
        >
          {settings.theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-violet-600" />
          )}
        </button>

        {/* Alerts Popover */}
        <div className="relative" ref={popRef}>
          <button
            type="button"
            onClick={() => setAlertsOpen((v) => !v)}
            aria-label={t('header.alerts')}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-secondary)] transition-colors hover:border-violet-500/40 hover:text-[var(--sf-text)] shrink-0"
          >
            <Bell className="h-4 w-4" />
            {alertCount > 0 && (
              <span className="absolute -end-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">
                {alertCount}
              </span>
            )}
          </button>

          {alertsOpen && (
            <div className="absolute end-0 top-11 z-40 w-80 max-w-[90vw] rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 shadow-2xl shadow-purple-950/30">
              <h3 className="text-sm font-semibold text-[var(--sf-text)]">{t('header.alerts')}</h3>
              <div className="mt-3 space-y-2">
                {alertCount === 0 ? (
                  <p className="text-xs text-[var(--sf-text-muted)]">{t('header.noAlerts')}</p>
                ) : (
                  <>
                    {pendingProposals.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          setPage('smart-schedule');
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl bg-violet-500/10 p-3 text-start text-xs transition-colors hover:bg-violet-500/18"
                      >
                        <GitCompareArrows className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                        <span>
                          <span className="font-semibold text-[var(--sf-text)]">
                            {pendingProposals.length}
                          </span>{' '}
                          {t('dash.pendingProposalsAlert')}
                        </span>
                      </button>
                    )}
                    {conflicts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          setPage('smart-schedule');
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl bg-rose-500/10 p-3 text-start text-xs transition-colors hover:bg-rose-500/18"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                        <span>
                          <span className="font-semibold text-[var(--sf-text)]">
                            {conflicts.length}
                          </span>{' '}
                          {t('dash.conflictsAlert')}
                        </span>
                      </button>
                    )}
                    {missedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          setPage('study-plan');
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl bg-amber-500/10 p-3 text-start text-xs transition-colors hover:bg-amber-500/18"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                        <span>
                          <span className="font-semibold text-[var(--sf-text)]">{missedCount}</span>{' '}
                          {t('dash.missedSessionsAlert')}
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Primary Add Session button */}
        <button
          type="button"
          onClick={() => openAddSession()}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 text-xs font-semibold text-white shadow-md shadow-violet-600/25 transition-all hover:brightness-110 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">{t('common.addSession')}</span>
        </button>
      </div>
    </header>
  );
};
