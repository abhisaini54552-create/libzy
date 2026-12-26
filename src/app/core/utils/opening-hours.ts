import { DayOfWeek, Library, OpeningHours } from '../models';

const JS_DAYS: readonly DayOfWeek[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const DAY_LABEL: Readonly<Record<DayOfWeek, string>> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

export function todayKey(now: Date = new Date()): DayOfWeek {
  return JS_DAYS[now.getDay()];
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${period}`;
}

export function hoursLabel(hours: OpeningHours | undefined, open24x7 = false): string {
  if (open24x7) return 'Open 24 hours';
  if (!hours || hours.closed) return 'Closed';
  return `${formatTime(hours.open)} – ${formatTime(hours.close)}`;
}

export function hoursFor(library: Library, day: DayOfWeek): OpeningHours | undefined {
  return library.openingHours.find((h) => h.day === day);
}

export function isOpenNow(library: Library, now: Date = new Date()): boolean {
  if (library.isOpen24x7) return true;
  const hours = hoursFor(library, todayKey(now));
  if (!hours || hours.closed) return false;
  const minutes = now.getHours() * 60 + now.getMinutes();
  return minutes >= toMinutes(hours.open) && minutes < toMinutes(hours.close);
}

export const WEEK: readonly DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
