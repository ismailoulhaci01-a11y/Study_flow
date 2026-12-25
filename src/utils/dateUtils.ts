import { addDays, format, isValid, parseISO, startOfWeek, differenceInCalendarDays } from 'date-fns';
import { Language, SessionPeriod } from '../types';

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function safeParseDate(dateKey: string): Date {
  const parsed = parseISO(dateKey);
  return isValid(parsed) ? parsed : new Date();
}

export function getWeekDays(anchorDateKey: string): string[] {
  const anchor = safeParseDate(anchorDateKey);
  const start = startOfWeek(anchor, { weekStartsOn: 0 });
  return Array.from({ length: 7 }, (_, i) => toDateKey(addDays(start, i)));
}

export function shiftDateKey(dateKey: string, days: number): string {
  return toDateKey(addDays(safeParseDate(dateKey), days));
}

export function daysUntil(dateKey: string): number {
  return differenceInCalendarDays(safeParseDate(dateKey), safeParseDate(getTodayKey()));
}

export function formatShortDate(dateKey: string, lang: Language): string {
  const d = safeParseDate(dateKey);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatWeekdayShort(dateKey: string, lang: Language): string {
  const d = safeParseDate(dateKey);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
    weekday: 'short',
  }).format(d);
}

export function formatFullDate(dateKey: string, lang: Language): string {
  const d = safeParseDate(dateKey);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d);
}

export function formatDateTime(isoString: string, lang: Language): string {
  const d = new Date(isoString);
  if (!isValid(d)) return isoString;
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDurationHM(totalMinutes: number, lang: Language): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return lang === 'ar' ? `${m} د` : `${m}m`;
  if (m === 0) return lang === 'ar' ? `${h} سا` : `${h}h`;
  return lang === 'ar' ? `${h} سا ${m} د` : `${h}h ${m}m`;
}

export function formatClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function slotOrderValue(dateKey: string, period: SessionPeriod): string {
  return `${dateKey}_${period === 'morning' ? '0' : '1'}`;
}

export function nextSlot(dateKey: string, period: SessionPeriod): { date: string; period: SessionPeriod } {
  if (period === 'morning') {
    return { date: dateKey, period: 'evening' };
  }
  return { date: shiftDateKey(dateKey, 1), period: 'morning' };
}

export function prevSlot(dateKey: string, period: SessionPeriod): { date: string; period: SessionPeriod } {
  if (period === 'evening') {
    return { date: dateKey, period: 'morning' };
  }
  return { date: shiftDateKey(dateKey, -1), period: 'evening' };
}

export function getLast7DayKeys(): string[] {
  const today = new Date();
  return Array.from({ length: 7 }, (_, i) => toDateKey(addDays(today, i - 6)));
}
