import { Component, computed, input, output } from '@angular/core';
import { SEAT_CATEGORY_META, Seat, SeatCategory } from '../../../core/models';

interface SeatRow {
  row: string;
  left: Seat[];
  right: Seat[];
}

/** Interactive seat plan: rows with a centre aisle, colour-coded by status and category. */
@Component({
  selector: 'app-seat-map',
  standalone: false,
  templateUrl: './seat-map.component.html',
  styleUrl: './seat-map.component.scss',
})
export class SeatMapComponent {
  readonly seats = input.required<Seat[]>();
  readonly selectedId = input<string | null>(null);
  readonly categoryFilter = input<SeatCategory | 'all'>('all');
  /** 'available' for booking (students); 'any' lets owners pick blocked or occupied seats to manage them. */
  readonly selectMode = input<'available' | 'any'>('available');
  readonly seatSelect = output<Seat>();

  protected readonly rows = computed<SeatRow[]>(() => {
    const byRow = new Map<string, Seat[]>();
    for (const seat of this.seats()) {
      byRow.set(seat.row, [...(byRow.get(seat.row) ?? []), seat]);
    }
    return [...byRow.entries()].map(([row, seats]) => {
      const sorted = [...seats].sort((a, b) => a.number - b.number);
      const half = Math.ceil(sorted.length / 2);
      return { row, left: sorted.slice(0, half), right: sorted.slice(half) };
    });
  });

  isSelectable(seat: Seat): boolean {
    const filter = this.categoryFilter();
    const matches = filter === 'all' || seat.category === filter;
    return matches && (this.selectMode() === 'any' || seat.status === 'available');
  }

  describe(seat: Seat): string {
    const status =
      seat.id === this.selectedId() ? 'selected' : seat.status === 'blocked' ? 'unavailable' : seat.status;
    const extras = seat.features.length ? `, ${seat.features.join(', ')}` : '';
    return `Seat ${seat.label}, ${SEAT_CATEGORY_META[seat.category].label}, ${status}${extras}`;
  }

  select(seat: Seat): void {
    if (this.isSelectable(seat)) this.seatSelect.emit(seat);
  }
}
