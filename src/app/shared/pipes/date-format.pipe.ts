import { Pipe, PipeTransform } from '@angular/core';
import { formatDate, formatDateRange, parseIsoDate } from '../../core/utils/date';

const SHORT_MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short' });

/** Optional single part of the date: day of month or short month name. */
export type IsoDatePart = 'd' | 'MMM';

/** "2026-12-24" → "24 Dec 2026" (or just "24" / "Dec"). Parsed as a local date, never shifted by time zone. */
@Pipe({ name: 'isoDate', standalone: false })
export class IsoDatePipe implements PipeTransform {
  transform(value: string | null | undefined, part?: IsoDatePart): string {
    if (!value) return '';
    if (part === 'd') return String(parseIsoDate(value).getDate());
    if (part === 'MMM') return SHORT_MONTH.format(parseIsoDate(value));
    return formatDate(value);
  }
}

/** ("2026-12-10", "2027-01-08") → "10 Dec – 8 Jan 2027"; single day when equal. */
@Pipe({ name: 'dateRange', standalone: false })
export class DateRangePipe implements PipeTransform {
  transform(start: string | null | undefined, end: string | null | undefined): string {
    if (!start) return '';
    return formatDateRange(start, end ?? start);
  }
}
