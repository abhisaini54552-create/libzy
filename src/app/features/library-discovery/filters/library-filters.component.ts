import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { AcFilter, AreaSummary, HoursFilter, LibraryQuery } from '../../../core/models';

export const PRICE_MIN = 500;
export const PRICE_MAX = 3000;

interface Option<T> {
  value: T;
  label: string;
}

@Component({
  selector: 'app-library-filters',
  standalone: false,
  templateUrl: './library-filters.component.html',
  styleUrl: './library-filters.component.scss',
})
export class LibraryFiltersComponent {
  readonly query = input.required<LibraryQuery>();
  readonly areas = input<AreaSummary[]>([]);
  readonly cities = input<string[]>([]);

  readonly filtersChange = output<Partial<LibraryQuery>>();
  readonly clear = output<void>();

  protected readonly priceMin = PRICE_MIN;
  protected readonly priceMax = PRICE_MAX;
  /** Live slider value while dragging; resets whenever the applied query changes. */
  protected readonly priceDraft = linkedSignal(() => this.query().maxPrice ?? PRICE_MAX);

  protected readonly visibleAreas = computed(() => {
    const city = this.query().city;
    return city ? this.areas().filter((a) => a.city === city) : this.areas();
  });

  protected readonly acOptions: readonly Option<AcFilter>[] = [
    { value: 'any', label: 'Any' },
    { value: 'ac', label: 'AC' },
    { value: 'non-ac', label: 'Non-AC' },
  ];
  protected readonly hoursOptions: readonly Option<HoursFilter>[] = [
    { value: 'any', label: 'Any time' },
    { value: 'open-now', label: 'Open now' },
    { value: '24x7', label: '24×7' },
  ];
  protected readonly ratingOptions: readonly Option<number>[] = [
    { value: 0, label: 'Any' },
    { value: 3.5, label: '3.5+' },
    { value: 4, label: '4.0+' },
    { value: 4.5, label: '4.5+' },
  ];

  emit(patch: Partial<LibraryQuery>): void {
    this.filtersChange.emit(patch);
  }

  commitPrice(value: string): void {
    const price = Number(value);
    this.emit({ maxPrice: price >= PRICE_MAX ? null : price });
  }
}
