/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { GraduationCap, Trophy, X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginScreen } from './components/auth/LoginScreen';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { ToastContainer } from './components/ui/ToastContainer';
import { StrictDeleteModal } from './components/ui/StrictDeleteModal';
import { SessionModal } from './components/schedule/SessionModal';
import { SessionDetailModal } from './components/schedule/SessionDetailModal';
import { ExamModal } from './components/schedule/ExamModal';
import { ShiftPreviewModal } from './components/schedule/ShiftPreviewModal';
import { Dashboard } from './pages/Dashboard';
import { StudyPlan } from './pages/StudyPlan';
import { Analytics } from './pages/Analytics';
import { SmartSchedule } from './pages/SmartSchedule';
import { StudyTimer } from './pages/StudyTimer';
import { Achievements } from './pages/Achievements';
import { History } from './pages/History';
import { Settings } from './pages/Settings';
import { ACHIEVEMENTS_CATALOG } from './constants/modules';

const StudyFlowShell: React.FC = () => {
  const { ready, page, t, unlockBannerId, clearUnlockBanner } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!ready) {
    return (
      <div className="ambient-canvas flex min-h-screen flex-col items-center justify-center gap-4 text-[var(--sf-text)]">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-xl shadow-violet-600/30">
          <GraduationCap className="h-7 w-7" />
        </div>
        <p className="text-sm font-semibold text-[var(--sf-text-secondary)]">
          {t('common.loading')}
        </p>
      </div>
    );
  }

  const unlockedDef = unlockBannerId
    ? ACHIEVEMENTS_CATALOG.find((a) => a.id === unlockBannerId)
    : null;

  const renderPage = () => {
    switch (page) {
      case 'dashboard':
        return <Dashboard />;
      case 'study-plan':
        return <StudyPlan />;
      case 'analytics':
        return <Analytics />;
      case 'smart-schedule':
        return <SmartSchedule />;
      case 'timer':
        return <StudyTimer />;
      case 'achievements':
        return <Achievements />;
      case 'history':
        return <History />;
      case 'settings':
        return <Settings />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="ambient-canvas min-h-screen text-[var(--sf-text)]">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-h-screen flex-col lg:ps-64">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Achievement Unlock Celebration Overlay */}
      <AnimatePresence>
        {unlockedDef && (
          <div className="pointer-events-none fixed inset-x-0 top-20 z-[65] flex justify-center px-4">
            <motion.div
              initial={{ opacity: 0, y: -24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.94 }}
              className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-amber-400/50 bg-gradient-to-r from-[#241645] to-[#1A1033] px-5 py-3.5 text-white shadow-2xl shadow-purple-900/50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-amber-300">{t('ach.unlockedToast')}</p>
                <p className="text-sm font-bold">
                  {t(unlockedDef.titleKey)} (+{unlockedDef.xpReward} XP)
                </p>
              </div>
              <button
                type="button"
                onClick={clearUnlockBanner}
                className="ms-2 rounded-lg p-1 text-white/70 hover:bg-white/10"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Interactive Modals */}
      <SessionModal />
      <SessionDetailModal />
      <ExamModal />
      <ShiftPreviewModal />
      <StrictDeleteModal />
      <ToastContainer />
    </div>
  );
};

const AuthGate: React.FC = () => {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="ambient-canvas flex min-h-screen flex-col items-center justify-center gap-4 text-[var(--sf-text)]">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-xl shadow-violet-600/30">
          <GraduationCap className="h-7 w-7" />
        </div>
        <p className="text-sm font-semibold text-[var(--sf-text-secondary)]">StudyFlow</p>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <AppProvider key={user.uid}>
      <StudyFlowShell />
    </AppProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
