import { Component, computed, input, output } from '@angular/core';
import { Booking, SEAT_CATEGORY_META, SLOT_META, Seat, SeatCategory } from '../../../core/models';

export type SeatPatch = Partial<Pick<Seat, 'category' | 'status' | 'features'>>;

/** Side panel for one seat: category, features, block/unblock, remove, and its bookings. */
@Component({
  selector: 'app-seat-inspector',
  standalone: false,
  templateUrl: './seat-inspector.component.html',
  styleUrl: './seat-inspector.component.scss',
})
export class SeatInspectorComponent {
  readonly seat = input.required<Seat>();
  /** Current and upcoming bookings for this seat. */
  readonly bookings = input<Booking[]>([]);
  readonly studentNames = input<ReadonlyMap<string, string>>(new Map());
  readonly showStudentLinks = input(true);
  readonly patch = output<SeatPatch>();
  readonly remove = output<Seat>();
  readonly closed = output<void>();

  protected readonly categories = (Object.keys(SEAT_CATEGORY_META) as SeatCategory[]).map((key) => ({ key, label: SEAT_CATEGORY_META[key].label }));
  protected readonly slotMeta = SLOT_META;
  protected readonly blocked = computed(() => this.seat().status === 'blocked');
  protected readonly featureText = computed(() => this.seat().features.join(', '));

  protected setCategory(event: Event): void {
    this.patch.emit({ category: (event.target as HTMLSelectElement).value as SeatCategory });
  }

  protected setFeatures(event: Event): void {
    const features = (event.target as HTMLInputElement).value.split(',').map((f) => f.trim()).filter(Boolean).slice(0, 5);
    this.patch.emit({ features });
  }

  protected toggleBlocked(): void {
    this.patch.emit({ status: this.blocked() ? 'available' : 'blocked' });
  }
}
