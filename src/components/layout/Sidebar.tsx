import React from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  BarChart3,
  GitCompareArrows,
  Timer,
  Trophy,
  History,
  Settings,
  X,
  GraduationCap,
  LogOut,
} from 'lucide-react';
import { PageId } from '../../types';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { calculateXPAndLevel } from '../../services/achievementService';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: PageId; labelKey: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { id: 'study-plan', labelKey: 'nav.studyPlan', icon: CalendarDays },
  { id: 'analytics', labelKey: 'nav.analytics', icon: BarChart3 },
  { id: 'smart-schedule', labelKey: 'nav.smartSchedule', icon: GitCompareArrows },
  { id: 'timer', labelKey: 'nav.timer', icon: Timer },
  { id: 'achievements', labelKey: 'nav.achievements', icon: Trophy },
  { id: 'history', labelKey: 'nav.history', icon: History },
  { id: 'settings', labelKey: 'nav.settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const {
    page,
    setPage,
    t,
    sessions,
    chapters,
    studyLogs,
    achievements,
    pendingProposals,
    timer,
    flushCloudSync,
  } = useApp();
  const { user, signOutUser } = useAuth();
  const xpInfo = calculateXPAndLevel(sessions, chapters, studyLogs, achievements);

  const handleSignOut = async () => {
    await flushCloudSync().catch(() => {});
    await signOutUser();
  };

  const handleNav = (id: PageId) => {
    setPage(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full flex-col border-e border-[var(--sf-border)] bg-[var(--sf-surface)]/95 backdrop-blur-md">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between px-5 border-b border-[var(--sf-border)]">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-3 text-start focus:outline-none"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-600 text-white shadow-lg shadow-violet-600/30">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-[var(--sf-text)] whitespace-nowrap">
            StudyFlow
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="rounded-lg p-1.5 text-[var(--sf-text-muted)] hover:bg-[var(--sf-surface-2)] lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Nav links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          const showBadge =
            (item.id === 'smart-schedule' && pendingProposals.length > 0) ||
            (item.id === 'timer' && timer.status === 'running');

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`group relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-600/25'
                  : 'text-[var(--sf-text-secondary)] hover:bg-[var(--sf-surface-2)] hover:text-[var(--sf-text)]'
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] shrink-0 transition-transform ${
                  active ? 'text-white' : 'text-[var(--sf-text-muted)] group-hover:text-violet-400'
                }`}
              />
              <span className="truncate">{t(item.labelKey)}</span>
              {showBadge && (
                <span
                  className={`ms-auto font-mono-nums text-[11px] font-semibold ${
                    active ? 'text-white/90' : 'text-violet-500 dark:text-violet-300'
                  }`}
                >
                  {item.id === 'smart-schedule' ? pendingProposals.length : 'ON'}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Level Progress Summary */}
      <div className="border-t border-[var(--sf-border)] p-4">
        <button
          type="button"
          onClick={() => handleNav('achievements')}
          className="w-full rounded-xl bg-[var(--sf-surface-2)]/80 p-3.5 text-start transition-colors hover:bg-[var(--sf-surface-2)]"
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[var(--sf-text)]">
              {t('ach.level')} {xpInfo.level}
            </span>
            <span className="font-mono-nums text-violet-600 dark:text-violet-300">
              {xpInfo.totalXP} XP
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-violet-500/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-all duration-500"
              style={{ width: `${xpInfo.levelPercent}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--sf-text-muted)] tabular-nums">
            {xpInfo.xpToNext} {t('ach.xpToNext')}
          </p>
        </button>

        {user && (
          <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/50 px-3 py-2.5">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName ?? user.email ?? 'User'}
                referrerPolicy="no-referrer"
                className="h-8 w-8 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white">
                {(user.displayName ?? user.email ?? 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--sf-text)]">
                {user.displayName || user.email?.split('@')[0]}
              </p>
              <p className="truncate text-[10px] text-[var(--sf-text-muted)]">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title={t('settings.signOut')}
              aria-label={t('settings.signOut')}
              className="rounded-lg p-1.5 text-[var(--sf-text-muted)] transition-colors hover:bg-rose-500/15 hover:text-rose-500"
            >
              <LogOut className="h-4 w-4 rtl:rotate-180" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:start-0 lg:z-30 lg:block lg:w-64">
        {content}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            onClick={onCloseMobile}
            className="absolute inset-0 bg-[#080510]/65 backdrop-blur-sm"
          />
          <aside className="absolute inset-y-0 start-0 w-72 max-w-[85vw]">
            {content}
          </aside>
        </div>
      )}
    </>
  );
};
