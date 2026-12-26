/** Date helpers working with local ISO dates (YYYY-MM-DD), the format used across bookings. */

const pad = (n: number): string => String(n).padStart(2, '0');

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now);
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / 86_400_000);
}

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

const SHORT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const WEEKDAY = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });
const DAY_MONTH = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

export function formatDate(iso: string): string {
  return SHORT.format(parseIsoDate(iso));
}

export function formatDateRange(start: string, end: string): string {
  return start === end ? formatDate(start) : `${DAY_MONTH.format(parseIsoDate(start))} – ${formatDate(end)}`;
}

export function weekdayShort(iso: string): string {
  return WEEKDAY.format(parseIsoDate(iso));
}

const RELATIVE = /^@today([+-]\d+)d$/;

/**
 * Mock fixtures store dates as "@today+3d" so demo data always looks current.
 * Recursively replaces such strings with real ISO dates.
 */
export function resolveRelativeDates<T>(value: T, now: Date = new Date()): T {
  if (typeof value === 'string') {
    const match = RELATIVE.exec(value);
    return (match ? addDays(todayIso(now), Number(match[1])) : value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => resolveRelativeDates(item, now)) as T;
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, resolveRelativeDates(v, now)]),
    ) as T;
  }
  return value;
}
