import { Component, computed, input, output } from '@angular/core';
import { FACILITY_META, Library } from '../../../core/models';

export type LibraryCardLayout = 'grid' | 'list';

/** Presentational card for a library. Emits events; parents decide navigation and persistence. */
@Component({
  selector: 'app-library-card',
  standalone: false,
  templateUrl: './library-card.component.html',
  styleUrl: './library-card.component.scss',
})
export class LibraryCardComponent {
  readonly library = input.required<Library>();
  readonly layout = input<LibraryCardLayout>('grid');
  readonly saved = input(false);

  readonly viewDetails = output<Library>();
  readonly toggleSave = output<Library>();

  protected readonly facilities = computed(() =>
    this.library().facilities.slice(0, 3).map((key) => ({ key, ...FACILITY_META[key] })),
  );
  protected readonly extraFacilities = computed(() => Math.max(0, this.library().facilities.length - 3));
  protected readonly seatTone = computed(() => {
    const { availableSeats, totalSeats } = this.library();
    if (availableSeats === 0) return 'danger';
    return availableSeats / totalSeats < 0.15 ? 'warning' : 'success';
  });
}
