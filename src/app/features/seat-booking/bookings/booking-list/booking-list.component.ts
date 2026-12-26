import { Component, computed, inject, linkedSignal } from '@angular/core';
import {
  BOOKING_STATUS_META,
  Booking,
  BookingTab,
  SEAT_CATEGORY_META,
  SLOT_META,
} from '../../../../core/models';
import { BookingService } from '../../../../core/services/booking.service';
import { bookingTab } from '../../../../core/utils/booking';
import { paginate } from '../../../../core/utils/library-query';
import { trackRequest } from '../../../../core/utils/request-state';

const PER_PAGE = 8;

const TABS: ReadonlyArray<{ id: BookingTab; label: string; empty: string }> = [
  { id: 'upcoming', label: 'Upcoming', empty: 'No upcoming bookings. Find a library and reserve your seat.' },
  { id: 'active', label: 'Active', empty: 'You have no bookings running today.' },
  { id: 'past', label: 'Past', empty: 'Completed bookings will appear here.' },
  { id: 'cancelled', label: 'Cancelled', empty: 'You have not cancelled any bookings.' },
];

@Component({
  selector: 'app-booking-list',
  standalone: false,
  templateUrl: './booking-list.component.html',
  styleUrl: './booking-list.component.scss',
})
export class BookingListComponent {
  private readonly bookingService = inject(BookingService);

  protected readonly tabs = TABS;
  protected readonly statusMeta = BOOKING_STATUS_META;
  protected readonly slotMeta = SLOT_META;
  protected readonly categoryMeta = SEAT_CATEGORY_META;
  protected readonly bookings = trackRequest(() => this.bookingService.listMine());

  private readonly grouped = computed(() => {
    const groups: Record<BookingTab, Booking[]> = { upcoming: [], active: [], past: [], cancelled: [] };
    for (const b of this.bookings.data() ?? []) groups[bookingTab(b)].push(b);
    groups.upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate));
    groups.active.sort((a, b) => a.endDate.localeCompare(b.endDate));
    groups.past.sort((a, b) => b.endDate.localeCompare(a.endDate));
    groups.cancelled.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return groups;
  });

  /** Opens on the first tab that has something in it. */
  protected readonly tab = linkedSignal<Record<BookingTab, Booking[]>, BookingTab>({
    source: this.grouped,
    computation: (groups, previous) =>
      previous?.value ?? TABS.find((t) => groups[t.id].length)?.id ?? 'upcoming',
  });
  protected readonly page = linkedSignal({ source: this.tab, computation: () => 1 });

  protected readonly counts = computed(() => {
    const g = this.grouped();
    return { upcoming: g.upcoming.length, active: g.active.length, past: g.past.length, cancelled: g.cancelled.length };
  });
  protected readonly current = computed(() => paginate(this.grouped()[this.tab()], this.page(), PER_PAGE));
  protected readonly emptyMessage = computed(() => TABS.find((t) => t.id === this.tab())?.empty ?? '');
}
