import type { RecurrenceFrequency } from '../types/database';

/**
 * Returns today's business date (YYYY-MM-DD) in the specified IANA timezone without UTC conversion bugs.
 */
export function getTodayBusinessDate(timezone = 'Asia/Manila', now: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local calendar date
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimeHHMM(timezone = 'Asia/Manila', now: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return formatter.format(now);
  } catch {
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }
}

export function parseBusinessDate(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function formatBusinessDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Pure calendar arithmetic on YYYY-MM-DD strings (immune to local DST or UTC shifts).
 */
export function addDaysToBusinessDate(dateStr: string, days: number): string {
  const { year, month, day } = parseBusinessDate(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return formatBusinessDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Adds months while clamping to end of shorter months (e.g. Jan 31 + 1 month -> Feb 28/29).
 */
export function addMonthsToBusinessDate(dateStr: string, months: number, anchorDay?: number): string {
  const { year, month, day } = parseBusinessDate(dateStr);
  const totalMonths = (year * 12 + (month - 1)) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const targetDay = Math.min(anchorDay ?? day, maxDay);
  return formatBusinessDate(targetYear, targetMonth, targetDay);
}

export function getNextRecurrenceDate(
  currentDate: string,
  frequency: RecurrenceFrequency,
  anchorStartDate?: string
): string {
  const anchorDay = anchorStartDate ? parseBusinessDate(anchorStartDate).day : undefined;
  switch (frequency) {
    case 'daily':
      return addDaysToBusinessDate(currentDate, 1);
    case 'weekly':
      return addDaysToBusinessDate(currentDate, 7);
    case 'biweekly':
      return addDaysToBusinessDate(currentDate, 14);
    case 'monthly':
      return addMonthsToBusinessDate(currentDate, 1, anchorDay);
    case 'quarterly':
      return addMonthsToBusinessDate(currentDate, 3, anchorDay);
    case 'annually':
      return addMonthsToBusinessDate(currentDate, 12, anchorDay);
  }
}

export function getWeekdayOfBusinessDate(dateStr: string): number {
  const { year, month, day } = parseBusinessDate(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
}

export function diffBusinessDays(dateA: string, dateB: string): number {
  const a = parseBusinessDate(dateA);
  const b = parseBusinessDate(dateB);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msA - msB) / 86_400_000);
}

/**
 * Computes financial month start and end YYYY-MM-DD boundaries for a given reference date
 * and configurable start day (1..28).
 */
export function getFinancialMonthRange(
  referenceDate: string,
  startDay = 1
): { startDate: string; endDate: string; label: string } {
  const safeStart = Math.max(1, Math.min(28, Math.floor(startDay)));
  const { year, month, day } = parseBusinessDate(referenceDate);

  let periodStartYear = year;
  let periodStartMonth = month;
  if (day < safeStart) {
    periodStartMonth -= 1;
    if (periodStartMonth < 1) {
      periodStartMonth = 12;
      periodStartYear -= 1;
    }
  }

  const startDate = formatBusinessDate(
    periodStartYear,
    periodStartMonth,
    Math.min(safeStart, daysInMonth(periodStartYear, periodStartMonth))
  );
  const nextPeriodStart = addMonthsToBusinessDate(startDate, 1, safeStart);
  const endDate = addDaysToBusinessDate(nextPeriodStart, -1);

  const labelDate = new Date(Date.UTC(periodStartYear, periodStartMonth - 1, 1));
  const label = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(labelDate);

  return { startDate, endDate, label };
}

export function getWeekRange(referenceDate: string, weekStartDay: 0 | 1 = 1): { startDate: string; endDate: string } {
  const dow = getWeekdayOfBusinessDate(referenceDate);
  const diff = (dow - weekStartDay + 7) % 7;
  const startDate = addDaysToBusinessDate(referenceDate, -diff);
  const endDate = addDaysToBusinessDate(startDate, 6);
  return { startDate, endDate };
}

export function formatDisplayDate(dateStr: string, locale = 'en-PH'): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '—';
  const { year, month, day } = parseBusinessDate(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  try {
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '—';
  const { year, month, day } = parseBusinessDate(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatDisplayTime(timeStr: string | undefined, format: '12h' | '24h' = '12h'): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  if (format === '24h') return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function isDateWithinRange(dateStr: string, startDate: string, endDate: string): boolean {
  return dateStr >= startDate && dateStr <= endDate;
}
