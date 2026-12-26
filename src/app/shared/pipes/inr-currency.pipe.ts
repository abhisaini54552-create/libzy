import { Pipe, PipeTransform } from '@angular/core';

const STANDARD = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const COMPACT = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const PRECISE = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `true` (or 'compact') abbreviates large values; 'precise' always shows paise. */
export type InrFormat = boolean | 'compact' | 'precise';

/** Formats a number as Indian Rupees: 386500 → ₹3,86,500 (or ₹3.9L when compact). */
@Pipe({ name: 'inr', standalone: false })
export class InrCurrencyPipe implements PipeTransform {
  transform(value: number | null | undefined, format: InrFormat = false): string {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return '—';
    }
    if (format === 'precise') return PRECISE.format(value);
    return (format ? COMPACT : STANDARD).format(value);
  }
}
