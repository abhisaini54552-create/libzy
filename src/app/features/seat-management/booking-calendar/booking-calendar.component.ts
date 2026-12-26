import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { Booking, SLOT_META } from '../../../core/models';
import { OwnerWorkspaceService } from '../../../core/services/owner/owner-workspace.service';
import { addDays, parseIsoDate, toIsoDate, todayIso } from '../../../core/utils/date';
import { trackRequest } from '../../../core/utils/request-state';

interface CalendarDay {
  date: string;
  day: number;
  inMonth: boolean;
  active: number;
  starting: number;
  occupancy: number;
}

const MONTH_TITLE = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });
const DAY_TITLE = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
export const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const isActiveOn = (b: Booking, date: string): boolean => b.status === 'confirmed' && b.startDate <= date && b.endDate >= date;

/** Month view of bookings per day for one library (or all), with the chosen day's booking list. */
@Component({
  selector: 'app-booking-calendar',
  standalone: false,
  templateUrl: './booking-calendar.component.html',
  styleUrl: './booking-calendar.component.scss',
})
export class BookingCalendarComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly workspaceService = inject(OwnerWorkspaceService);
  protected readonly today = todayIso();

  protected readonly workspace = trackRequest(() => this.workspaceService.load());
  protected readonly libraryId = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('library') ?? 'all')), { initialValue: 'all' });
  protected readonly weekdays = WEEKDAY_HEADERS;
  protected readonly slotMeta = SLOT_META;

  /** First day of the shown month. */
  protected readonly month = signal(`${this.today.slice(0, 7)}-01`);
  protected readonly selectedDate = signal(this.today);
  protected readonly monthTitle = computed(() => MONTH_TITLE.format(parseIsoDate(this.month())));
  protected readonly dayTitle = computed(() => DAY_TITLE.format(parseIsoDate(this.selectedDate())));

  private readonly scope = computed(() => {
    const ws = this.workspace.data();
    if (!ws) return { bookings: [] as Booking[], seats: 0 };
    const id = this.libraryId();
    const libs = id === 'all' ? ws.libraries : ws.libraries.filter((l) => l.id === id);
    const ids = new Set(libs.map((l) => l.id));
    return { bookings: ws.bookings.filter((b) => ids.has(b.libraryId)), seats: libs.reduce((s, l) => s + l.totalSeats, 0) };
  });

  protected readonly days = computed<CalendarDay[]>(() => {
    const first = parseIsoDate(this.month());
    const offset = (first.getDay() + 6) % 7; // Monday-first grid
    const start = addDays(this.month(), -offset);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const cells = Math.ceil((offset + last.getDate()) / 7) * 7;
    const { bookings, seats } = this.scope();
    return Array.from({ length: cells }, (_, i) => {
      const date = addDays(start, i);
      const active = bookings.filter((b) => isActiveOn(b, date));
      const seatsUsed = new Set(active.map((b) => b.seatId)).size;
      return {
        date,
        day: parseIsoDate(date).getDate(),
        inMonth: date.slice(0, 7) === this.month().slice(0, 7),
        active: active.length,
        starting: bookings.filter((b) => b.status === 'confirmed' && b.startDate === date).length,
        occupancy: seats ? Math.round((seatsUsed / seats) * 100) : 0,
      };
    });
  });

  protected readonly dayBookings = computed(() =>
    this.scope().bookings.filter((b) => isActiveOn(b, this.selectedDate())).sort((a, b) => a.seatLabel.localeCompare(b.seatLabel, 'en', { numeric: true })),
  );
  protected readonly studentNames = computed(() => new Map((this.workspace.data()?.students ?? []).map((s) => [s.id, s.name])));

  protected shiftMonth(delta: number): void {
    const d = parseIsoDate(this.month());
    this.month.set(toIsoDate(new Date(d.getFullYear(), d.getMonth() + delta, 1)));
  }

  protected goToday(): void {
    this.month.set(`${this.today.slice(0, 7)}-01`);
    this.selectedDate.set(this.today);
  }

  protected onLibrary(event: Event): void {
    const library = (event.target as HTMLSelectElement).value;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { library: library === 'all' ? null : library }, replaceUrl: true });
  }

  protected heat(day: CalendarDay): string {
    if (!day.active) return '0';
    if (day.occupancy >= 75) return '3';
    if (day.occupancy >= 40) return '2';
    return '1';
  }
}
