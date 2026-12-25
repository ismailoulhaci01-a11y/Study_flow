import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Trophy,
  Flame,
  Footprints,
  BookOpen,
  Clock,
  Target,
  CalendarCheck,
  ShieldCheck,
  Award,
  Lock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ACHIEVEMENTS_CATALOG } from '../constants/modules';
import { calculateXPAndLevel, evaluateAchievements } from '../services/achievementService';
import { calculateStreak } from '../services/analyticsService';
import { formatDateTime } from '../utils/dateUtils';

const ICON_MAP = {
  footprints: Footprints,
  flame: Flame,
  trophy: Trophy,
  target: Target,
  book: BookOpen,
  clock: Clock,
  sparkles: Award,
  shield: ShieldCheck,
  award: Award,
  calendar: CalendarCheck,
};

const RARITY_COLORS = {
  common: 'text-slate-500 dark:text-slate-300 border-slate-400/30 bg-slate-500/10',
  rare: 'text-blue-600 dark:text-blue-300 border-blue-500/35 bg-blue-500/12',
  epic: 'text-violet-600 dark:text-violet-300 border-violet-500/40 bg-violet-500/15',
  legendary: 'text-amber-600 dark:text-amber-300 border-amber-500/45 bg-amber-500/15',
};

export const Achievements: React.FC = () => {
  const { modules, sessions, chapters, studyLogs, achievements, settings, t } = useApp();

  const xpInfo = useMemo(
    () => calculateXPAndLevel(sessions, chapters, studyLogs, achievements),
    [sessions, chapters, studyLogs, achievements]
  );

  const evals = useMemo(
    () => evaluateAchievements(modules, sessions, chapters, studyLogs, achievements),
    [modules, sessions, chapters, studyLogs, achievements]
  );

  const streak = useMemo(() => calculateStreak(sessions, studyLogs), [sessions, studyLogs]);
  const earnedCount = evals.filter((e) => e.unlocked).length;

  return (
    <div className="space-y-6">
      {/* Hero XP & Level Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-violet-500/30 bg-gradient-to-br from-violet-600/20 via-indigo-600/15 to-[var(--sf-surface)] p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-600/30">
              <Trophy className="h-8 w-8" />
            </div>
            <div>
              <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">
                {t('ach.level')} {xpInfo.level}
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-[var(--sf-text)] tabular-nums">
                {xpInfo.totalXP} XP
              </h2>
              <p className="text-xs text-[var(--sf-text-secondary)] tabular-nums">
                {earnedCount} / {ACHIEVEMENTS_CATALOG.length} {t('ach.earned')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 tabular-nums">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <p className="text-lg font-bold text-[var(--sf-text)]">{streak.current}</p>
                <p className="text-[11px] text-[var(--sf-text-muted)]">{t('ach.currentStreak')}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <p className="text-lg font-bold text-[var(--sf-text)]">{streak.best}</p>
                <p className="text-[11px] text-[var(--sf-text-muted)]">{t('ach.bestStreak')}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <div className="mb-1.5 flex items-center justify-between text-xs text-[var(--sf-text-secondary)] tabular-nums">
            <span>
              {t('ach.level')} {xpInfo.level}
            </span>
            <span>
              {xpInfo.xpToNext} {t('ach.xpToNext')}
            </span>
            <span>
              {t('ach.level')} {xpInfo.level + 1}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--sf-surface-2)]">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${xpInfo.levelPercent}%` }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className="h-full rounded-full bg-gradient-to-r from-violet-500 via-purple-500 to-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Achievements Badge Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ACHIEVEMENTS_CATALOG.map((def, idx) => {
          const ev = evals.find((e) => e.id === def.id)!;
          const Icon = ICON_MAP[def.icon] ?? Trophy;
          const rarityClass = RARITY_COLORS[def.rarity];

          return (
            <motion.div
              key={def.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
              className={`sf-card p-5 transition-all ${
                ev.unlocked
                  ? 'border-violet-500/40 bg-gradient-to-br from-violet-500/8 to-[var(--sf-surface)]'
                  : 'opacity-80'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${
                    ev.unlocked
                      ? rarityClass
                      : 'border-[var(--sf-border)] bg-[var(--sf-surface-2)] text-[var(--sf-text-muted)]'
                  }`}
                >
                  {ev.unlocked ? <Icon className="h-6 w-6" /> : <Lock className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <h3 className="font-bold text-[var(--sf-text)]">{t(def.titleKey)}</h3>
                    <span className="text-[11px] text-[var(--sf-text-muted)]">
                      · {t(`ach.rarity.${def.rarity}`)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--sf-text-secondary)]">
                    {t(def.descKey)}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="font-semibold text-violet-600 dark:text-violet-300">
                    +{def.xpReward} XP
                  </span>
                  <span className="text-[var(--sf-text-muted)]">
                    {ev.unlocked && ev.unlockedAt
                      ? `${t('ach.unlockedOn')} ${formatDateTime(ev.unlockedAt, settings.language)}`
                      : `${ev.current} / ${ev.target}`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--sf-surface-2)]">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      ev.unlocked
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                        : 'bg-gradient-to-r from-violet-500 to-indigo-500'
                    }`}
                    style={{ width: `${ev.percent}%` }}
                  />
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
