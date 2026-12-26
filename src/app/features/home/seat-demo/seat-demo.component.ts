import { Component, computed, signal } from '@angular/core';
import { MembershipPlan, SEAT_CATEGORY_META, SLOT_META, SeatCategory, TimeSlot } from '../../../core/models';
import { calculateBookingPrice } from '../../../core/utils/pricing';

interface DemoSeat {
  label: string;
  category: SeatCategory;
  taken: boolean;
}

const ROWS: ReadonlyArray<{ row: string; category: SeatCategory }> = [
  { row: 'A', category: 'standard' },
  { row: 'B', category: 'standard' },
  { row: 'C', category: 'premium' },
  { row: 'D', category: 'cabin' },
];
const SEATS_PER_ROW = 8;
const TAKEN: ReadonlySet<string> = new Set(['A2', 'A3', 'A7', 'B1', 'B5', 'B6', 'C4', 'C8', 'D2', 'D3', 'D7']);

const EXAMPLE_PLAN: MembershipPlan = {
  id: 'example', libraryId: 'example', name: 'Monthly', duration: 'monthly', durationDays: 30,
  price: 1500, seatType: 'reserved', features: [], popular: false,
};

/** Try-it seat picker for the landing page. Sample hall, but priced with the real booking rules. */
@Component({
  selector: 'app-seat-demo',
  standalone: false,
  templateUrl: './seat-demo.component.html',
  styleUrl: './seat-demo.component.scss',
})
export class SeatDemoComponent {
  protected readonly plan = EXAMPLE_PLAN;
  protected readonly slotMeta = SLOT_META;
  protected readonly categoryMeta = SEAT_CATEGORY_META;
  protected readonly slots = Object.keys(SLOT_META) as TimeSlot[];
  protected readonly rows = ROWS.map(({ row, category }) => ({
    row,
    seats: Array.from({ length: SEATS_PER_ROW }, (_, i): DemoSeat => {
      const label = `${row}${i + 1}`;
      return { label, category, taken: TAKEN.has(label) };
    }),
  }));

  protected readonly slot = signal<TimeSlot>('full-day');
  protected readonly seat = signal<DemoSeat>(this.rows[2].seats[1]);
  protected readonly price = computed(() => calculateBookingPrice(this.plan, this.slot(), this.seat().category));
}
