import {
  AcademicModule,
  ProposedShift,
  ScheduleAnalysis,
  ScheduleConflict,
  SessionPeriod,
  StudySession,
} from '../types';
import { slotOrderValue, getTodayKey } from '../utils/dateUtils';

export function getActiveNonDeletedSessions(sessions: StudySession[]): StudySession[] {
  return sessions.filter((s) => !s.isDeleted);
}

export function sortSessionsChronologically(sessions: StudySession[]): StudySession[] {
  return [...sessions].sort((a, b) =>
    slotOrderValue(a.activeDate, a.activePeriod).localeCompare(
      slotOrderValue(b.activeDate, b.activePeriod)
    )
  );
}

export function isSessionShifted(session: StudySession): boolean {
  return (
    session.activeDate !== session.originalDate ||
    session.activePeriod !== session.originalPeriod
  );
}

/**
 * Formats a clear display label for a session while keeping module names/codes untouched.
 */
export function getSessionDisplayLabel(
  session: StudySession,
  modules: AcademicModule[]
): string {
  const mod = session.moduleId ? modules.find((m) => m.id === session.moduleId) : null;
  const code = mod?.code ?? '';

  if (session.type === 'chapter') {
    const chList = session.chapters.length > 0 ? session.chapters.join(', ') : '?';
    return code ? `${code} · Ch. ${chList}` : `Ch. ${chList}`;
  }
  if (session.type === 'review') {
    if (session.title) return code ? `${code} · ${session.title}` : session.title;
    return code ? `Review · ${code}` : 'Review';
  }
  if (session.type === 'blocked') {
    return session.title ? `Blocked · ${session.title}` : 'Blocked (Busy)';
  }
  // Flex session
  if (session.title) return code ? `Flex · ${code} — ${session.title}` : `Flex · ${session.title}`;
  return code ? `Flex · ${code}` : 'Flex Session';
}

/**
 * Detects any slot conflicts where more than one non-deleted session occupies
 * the exact same activeDate + activePeriod.
 */
export function detectScheduleConflicts(sessions: StudySession[]): ScheduleConflict[] {
  const active = getActiveNonDeletedSessions(sessions);
  const slotMap = new Map<string, StudySession[]>();

  for (const s of active) {
    const key = `${s.activeDate}__${s.activePeriod}`;
    const list = slotMap.get(key) ?? [];
    list.push(s);
    slotMap.set(key, list);
  }

  const conflicts: ScheduleConflict[] = [];
  for (const [key, list] of slotMap.entries()) {
    if (list.length > 1) {
      const [date, period] = key.split('__') as [string, SessionPeriod];
      conflicts.push({
        id: `conflict_${key}`,
        date,
        period,
        sessionIds: list.map((s) => s.id),
        message: `${list.length} sessions share ${date} (${period})`,
      });
    }
  }
  return conflicts.sort((a, b) =>
    slotOrderValue(a.date, a.period).localeCompare(slotOrderValue(b.date, b.period))
  );
}

/**
 * Validates that a chapter number is not already assigned to another active
 * non-deleted Chapter Session of the same module (no splitting a single chapter).
 */
export function findDuplicateChapters(
  sessions: StudySession[],
  moduleId: string,
  chapterNumbers: number[],
  excludeSessionId?: string
): number[] {
  const active = getActiveNonDeletedSessions(sessions).filter(
    (s) => s.type === 'chapter' && s.moduleId === moduleId && s.id !== excludeSessionId
  );
  const used = new Set<number>();
  for (const s of active) {
    for (const ch of s.chapters) {
      used.add(ch);
    }
  }
  return chapterNumbers.filter((n) => used.has(n));
}

/**
 * Computes proposed schedule advancement when a slot opens early.
 *
 * STRICT BUSINESS RULES ENFORCED:
 * 1. Review sessions are FIXED — they never move during automatic advancement.
 * 2. Flex sessions remain type-locked; only movable non-Review planned/postponed
 *    sessions advance into the vacated slot chain (specifically chapter sessions
 *    and subsequent movable study sessions in chronological order).
 * 3. Every subsequent movable session shifts forward into the preceding movable
 *    slot (cascade shift of ALL subsequent movable sessions, not just one!).
 * 4. Original schedule (originalDate / originalPeriod) is NEVER altered.
 * 5. No session is dropped or merged onto an occupied Review slot.
 * 6. Any pre-existing slot conflict is surfaced instead of silently overwritten.
 */
export function computeAutoAdvancement(
  allSessions: StudySession[],
  earlyCompletedSessionId?: string
): ScheduleAnalysis {
  const active = sortSessionsChronologically(getActiveNonDeletedSessions(allSessions));
  const conflicts = detectScheduleConflicts(active);
  const fixedReviews = active.filter((s) => s.type === 'review');

  const today = getTodayKey();
  const sourceSession = earlyCompletedSessionId
    ? active.find((s) => s.id === earlyCompletedSessionId)
    : undefined;

  // Determine the vacated slot (if completed early before its activeDate, or explicitly selected)
  let vacatedSlot: { date: string; period: SessionPeriod } | null = null;
  let candidateMovable: StudySession[] = [];

  if (sourceSession && sourceSession.status === 'completed' && sourceSession.type !== 'review' && sourceSession.type !== 'blocked') {
    const isCompletedEarly =
      sourceSession.activeDate > today ||
      (sourceSession.activeDate === today && sourceSession.activePeriod === 'evening');

    if (isCompletedEarly) {
      const sourceOrder = slotOrderValue(sourceSession.activeDate, sourceSession.activePeriod);
      // All subsequent movable (chapter) sessions after the vacated slot
      const subsequent = active.filter(
        (s) =>
          s.id !== sourceSession.id &&
          s.type === 'chapter' &&
          (s.status === 'planned' || s.status === 'postponed') &&
          slotOrderValue(s.activeDate, s.activePeriod) > sourceOrder
      );

      if (subsequent.length > 0) {
        vacatedSlot = { date: sourceSession.activeDate, period: sourceSession.activePeriod };
        candidateMovable = subsequent;
      }
    }
  } else {
    // Manual scan: find any early-completed non-review session whose slot is still open
    // (or where no other session occupies its slot) before upcoming chapter sessions.
    const completedEarly = active.filter(
      (s) =>
        s.status === 'completed' &&
        s.type === 'chapter' &&
        s.activeDate >= today
    );
    for (const done of completedEarly) {
      const doneOrder = slotOrderValue(done.activeDate, done.activePeriod);
      const laterChapters = active.filter(
        (s) =>
          s.id !== done.id &&
          s.type === 'chapter' &&
          (s.status === 'planned' || s.status === 'postponed') &&
          slotOrderValue(s.activeDate, s.activePeriod) > doneOrder
      );
      if (laterChapters.length > 0) {
        vacatedSlot = { date: done.activeDate, period: done.activePeriod };
        candidateMovable = laterChapters;
        break;
      }
    }
  }

  if (!vacatedSlot || candidateMovable.length === 0) {
    return {
      proposals: [],
      conflicts,
      fixedReviews,
      vacatedSlot: null,
      summary: 'No eligible early-completion advancement found.',
    };
  }

  // Build slot chain starting at the vacated slot, followed by each movable session's current slot.
  // Review sessions stay strictly pinned in place — we never take or overwrite a Review slot!
  const occupiedFixedKeys = new Set(
    active
      .filter((s) => s.type === 'review' || s.type === 'flex' || s.type === 'blocked')
      .map((s) => `${s.activeDate}__${s.activePeriod}`)
  );

  // Filter target slots to ensure none belong to a fixed review or flex session
  const slotChain: Array<{ date: string; period: SessionPeriod }> = [];
  if (!occupiedFixedKeys.has(`${vacatedSlot.date}__${vacatedSlot.period}`)) {
    slotChain.push(vacatedSlot);
  }
  for (const s of candidateMovable) {
    const key = `${s.activeDate}__${s.activePeriod}`;
    if (!occupiedFixedKeys.has(key)) {
      slotChain.push({ date: s.activeDate, period: s.activePeriod });
    }
  }

  const proposals: ProposedShift[] = [];
  for (let i = 0; i < candidateMovable.length; i++) {
    const target = slotChain[i];
    const current = candidateMovable[i];
    if (!target) continue;
    if (target.date === current.activeDate && target.period === current.activePeriod) continue;

    // Only emit shift if target slot is not already occupied by another fixed/non-moving session
    const targetKey = `${target.date}__${target.period}`;
    const conflictWithOther = active.some(
      (s) =>
        s.id !== current.id &&
        !candidateMovable.some((m) => m.id === s.id) &&
        s.status !== 'completed' &&
        `${s.activeDate}__${s.activePeriod}` === targetKey
    );

    if (conflictWithOther) {
      conflicts.push({
        id: `shift_conflict_${targetKey}_${current.id}`,
        date: target.date,
        period: target.period,
        sessionIds: [current.id],
        message: `Cannot move session into occupied slot ${target.date} (${target.period}).`,
      });
      continue;
    }

    proposals.push({
      sessionId: current.id,
      session: current,
      fromDate: current.activeDate,
      fromPeriod: current.activePeriod,
      toDate: target.date,
      toPeriod: target.period,
      reason: 'Early completion cascade (Reviews pinned)',
    });
  }

  return {
    proposals,
    conflicts,
    fixedReviews,
    vacatedSlot,
    summary:
      proposals.length > 0
        ? `${proposals.length} session(s) can advance while ${fixedReviews.length} review session(s) stay fixed.`
        : 'No shifts needed.',
  };
}
