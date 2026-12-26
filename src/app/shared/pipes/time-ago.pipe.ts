import { Pipe, PipeTransform } from '@angular/core';

const DATE_FORMAT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const UNITS: ReadonlyArray<[limitSeconds: number, divisor: number, unit: string]> = [
  [60, 1, 'sec'],
  [3600, 60, 'min'],
  [86400, 3600, 'hr'],
  [604800, 86400, 'day'],
];

/** ISO date → "5 min ago", "3 days ago", or "12 Dec 2026" for older dates. */
@Pipe({ name: 'timeAgo', standalone: false })
export class TimeAgoPipe implements PipeTransform {
  transform(value: string | Date | null | undefined): string {
    if (!value) {
      return '';
    }
    const date = value instanceof Date ? value : new Date(value);
    const seconds = Math.round((Date.now() - date.getTime()) / 1000);
    if (Number.isNaN(seconds)) {
      return '';
    }
    if (seconds < 30) {
      return 'just now';
    }
    for (const [limit, divisor, unit] of UNITS) {
      if (seconds < limit) {
        const amount = Math.floor(seconds / divisor);
        return `${amount} ${unit}${amount === 1 ? '' : 's'} ago`;
      }
    }
    return DATE_FORMAT.format(date);
  }
}
