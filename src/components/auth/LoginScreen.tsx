import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { GraduationCap, ShieldCheck, Globe, Sun, Moon, Cloud, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Language, ThemeMode } from '../../types';
import { getTranslator } from '../../locales';

const PREF_LANG_KEY = 'sf_login_lang';
const PREF_THEME_KEY = 'sf_login_theme';

export const LoginScreen: React.FC = () => {
  const { signInWithGoogle, authBusy, authError, clearAuthError } = useAuth();
  const [lang, setLang] = useState<Language>(() => {
    try {
      return localStorage.getItem(PREF_LANG_KEY) === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(PREF_THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(PREF_LANG_KEY, lang);
      localStorage.setItem(PREF_THEME_KEY, theme);
    } catch {
      // Ignore storage failures
    }
  }, [lang, theme]);

  const t = getTranslator(lang);

  return (
    <div className="ambient-canvas relative flex min-h-screen flex-col items-center justify-center overflow-hidden p-4 text-[var(--sf-text)] sm:p-6">
      {/* Subtle decorative purple ambient glow */}
      <div className="pointer-events-none absolute -top-32 start-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl rtl:translate-x-1/2" />
      <div className="pointer-events-none absolute -bottom-32 end-10 h-80 w-80 rounded-full bg-indigo-600/20 blur-3xl" />

      {/* Top right quick toggles */}
      <div className="fixed end-4 top-4 z-10 flex items-center gap-2 sm:end-6 sm:top-6">
        <button
          type="button"
          onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)]/85 px-3 text-xs font-semibold text-[var(--sf-text)] backdrop-blur-md hover:border-violet-500/40"
        >
          <Globe className="h-3.5 w-3.5 text-violet-500" />
          <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
        </button>
        <button
          type="button"
          onClick={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
          aria-label="Toggle theme"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)]/85 text-[var(--sf-text-secondary)] backdrop-blur-md hover:border-violet-500/40"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-violet-600" />
          )}
        </button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="sf-card relative z-10 w-full max-w-md space-y-6 p-7 sm:p-9"
      >
        {/* Brand */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-600 text-white shadow-xl shadow-violet-600/35">
            <GraduationCap className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--sf-text)]">
            StudyFlow
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--sf-text-secondary)]">
            {t('auth.subtitle')}
          </p>
        </div>

        {/* Security & Sync Highlights */}
        <div className="space-y-2.5 rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface-2)]/50 p-4 text-xs text-[var(--sf-text-secondary)]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
            <span>{t('auth.pointPrivate')}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Cloud className="h-4 w-4 shrink-0 text-violet-500" />
            <span>{t('auth.pointSync')}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 shrink-0 text-blue-500" />
            <span>{t('auth.pointIsolated')}</span>
          </div>
        </div>

        {authError && (
          <div className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
            <span className="break-words">{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="shrink-0 font-bold opacity-70 hover:opacity-100"
            >
              ×
            </button>
          </div>
        )}

        {/* Google Sign-In Button */}
        <button
          type="button"
          disabled={authBusy}
          onClick={() => void signInWithGoogle()}
          className="flex w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 transition-all hover:brightness-110 disabled:opacity-60"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-extrabold text-violet-700">
            G
          </span>
          <span>{authBusy ? t('auth.signingIn') : t('auth.signInGoogle')}</span>
        </button>

        <p className="text-center text-[11px] text-[var(--sf-text-muted)]">
          {t('auth.footerNote')}
        </p>
      </motion.div>
    </div>
  );
};
