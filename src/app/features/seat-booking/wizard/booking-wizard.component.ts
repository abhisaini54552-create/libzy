import { Component, DestroyRef, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, map, of } from 'rxjs';
import {
  MembershipPlan,
  SEAT_CATEGORY_META,
  SLOT_META,
  Seat,
  SeatCategory,
  SeatLayout,
  TimeSlot,
} from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingService } from '../../../core/services/booking.service';
import { GeolocationService } from '../../../core/services/geolocation.service';
import { LibraryService } from '../../../core/services/library.service';
import { MembershipService } from '../../../core/services/membership.service';
import { SeatService } from '../../../core/services/seat.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage, isApiError } from '../../../core/utils/api-error';
import { addDays, parseIsoDate, todayIso } from '../../../core/utils/date';
import { hoursFor, todayKey } from '../../../core/utils/opening-hours';
import { calculateBookingPrice } from '../../../core/utils/pricing';
import { trackRequestFrom } from '../../../core/utils/request-state';

type Step = 'plan' | 'seat' | 'review';

interface DateOption {
  iso: string;
  weekday: string;
  day: number;
  month: string;
  closed: boolean;
}

const BOOKING_WINDOW_DAYS = 14;
const WEEKDAY = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });
const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short' });

@Component({
  selector: 'app-booking-wizard',
  standalone: false,
  templateUrl: './booking-wizard.component.html',
  styleUrl: './booking-wizard.component.scss',
})
export class BookingWizardComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly libraries = inject(LibraryService);
  private readonly membershipService = inject(MembershipService);
  private readonly seatService = inject(SeatService);
  private readonly bookings = inject(BookingService);
  private readonly geo = inject(GeolocationService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly steps: ReadonlyArray<{ id: Step; label: string }> = [
    { id: 'plan', label: 'Plan & schedule' },
    { id: 'seat', label: 'Choose seat' },
    { id: 'review', label: 'Review & pay' },
  ];
  protected readonly slotOptions = Object.entries(SLOT_META).map(([value, meta]) => ({ value: value as TimeSlot, ...meta }));
  protected readonly categoryOptions: ReadonlyArray<{ value: SeatCategory | 'all'; label: string }> = [
    { value: 'all', label: 'All seats' },
    ...Object.entries(SEAT_CATEGORY_META).map(([value, meta]) => ({ value: value as SeatCategory, label: meta.label })),
  ];
  protected readonly slotMeta = SLOT_META;
  protected readonly categoryMeta = SEAT_CATEGORY_META;

  private readonly slug = toSignal(this.route.paramMap.pipe(map((p) => p.get('slug') ?? '')), { requireSync: true });
  private readonly preselectedPlan = this.route.snapshot.queryParamMap.get('plan');

  protected readonly library = trackRequestFrom(this.slug, (slug) => this.libraries.getBySlug(slug, this.geo.location()));
  protected readonly plans = trackRequestFrom(
    computed(() => this.library.data()?.id ?? null),
    (id) => (id ? this.membershipService.getPlansByLibrary(id) : of<MembershipPlan[]>([])),
  );

  protected readonly step = signal<Step>('plan');
  protected readonly submitting = signal(false);
  protected readonly categoryFilter = signal<SeatCategory | 'all'>('all');
  protected readonly slot = signal<TimeSlot>(this.auth.user()?.preferences?.preferredSlot ?? 'full-day');

  protected readonly planId = linkedSignal<MembershipPlan[] | null, string | null>({
    source: () => this.plans.data(),
    computation: (plans) => {
      if (!plans?.length) return null;
      return (plans.find((p) => p.id === this.preselectedPlan) ?? plans.find((p) => p.popular) ?? plans[0]).id;
    },
  });

  protected readonly dates = computed<DateOption[]>(() => {
    const lib = this.library.data();
    const today = todayIso();
    return Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => {
      const iso = addDays(today, i);
      const date = parseIsoDate(iso);
      const hours = lib ? hoursFor(lib, todayKey(date)) : undefined;
      return {
        iso,
        weekday: i === 0 ? 'Today' : WEEKDAY.format(date),
        day: date.getDate(),
        month: MONTH.format(date),
        closed: !!lib && !lib.isOpen24x7 && (!hours || hours.closed),
      };
    });
  });

  protected readonly startDate = linkedSignal(() => this.dates().find((d) => !d.closed)?.iso ?? todayIso());

  protected readonly layout = trackRequestFrom(
    computed(() => {
      const lib = this.library.data();
      return lib ? { lib, date: this.startDate(), slot: this.slot() } : null;
    }),
    (req) => (req ? this.seatService.getLayout(req.lib, req.date, req.slot) : of<SeatLayout | null>(null)),
  );

  /** Cleared whenever the date or slot changes, since availability differs. */
  protected readonly seatId = linkedSignal<string, string | null>({
    source: () => `${this.startDate()}|${this.slot()}`,
    computation: () => null,
  });

  protected readonly selectedPlan = computed(() => this.plans.data()?.find((p) => p.id === this.planId()) ?? null);
  protected readonly selectedSeat = computed<Seat | null>(
    () => this.layout.data()?.seats.find((s) => s.id === this.seatId()) ?? null,
  );
  protected readonly endDate = computed(() => {
    const plan = this.selectedPlan();
    return plan ? addDays(this.startDate(), plan.durationDays - 1) : this.startDate();
  });
  protected readonly seatCounts = computed(() => {
    const seats = this.layout.data()?.seats ?? [];
    return { available: seats.filter((s) => s.status === 'available').length, total: seats.length };
  });
  protected readonly price = computed(() => {
    const plan = this.selectedPlan();
    return plan ? calculateBookingPrice(plan, this.slot(), this.selectedSeat()?.category ?? 'standard') : null;
  });
  protected readonly startClosed = computed(() => this.dates().find((d) => d.iso === this.startDate())?.closed ?? false);
  protected readonly canContinue = computed(() => {
    switch (this.step()) {
      case 'plan':
        return !!this.selectedPlan() && !this.startClosed() && this.seatCounts().available > 0;
      case 'seat':
        return !!this.selectedSeat();
      default:
        return !!this.selectedPlan() && !!this.selectedSeat() && !this.submitting();
    }
  });
  protected readonly stepIndex = computed(() => this.steps.findIndex((s) => s.id === this.step()));

  constructor() {
    const title = inject(Title);
    effect(() => {
      const lib = this.library.data();
      if (lib) title.setTitle(`Book a seat at ${lib.name} · Libzy`);
    });
  }

  goTo(step: Step): void {
    if (this.steps.findIndex((s) => s.id === step) <= this.stepIndex()) {
      this.step.set(step);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  next(): void {
    if (!this.canContinue()) return;
    if (this.step() === 'review') {
      this.confirm();
      return;
    }
    this.step.set(this.step() === 'plan' ? 'seat' : 'review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  back(): void {
    this.goTo(this.step() === 'review' ? 'seat' : 'plan');
  }

  selectSeat(seat: Seat): void {
    this.seatId.set(seat.id === this.seatId() ? null : seat.id);
  }

  private confirm(): void {
    const lib = this.library.data();
    const plan = this.selectedPlan();
    const seat = this.selectedSeat();
    if (!lib || !plan || !seat) return;

    this.submitting.set(true);
    this.bookings
      .create({ libraryId: lib.id, planId: plan.id, seatId: seat.id, slot: this.slot(), startDate: this.startDate() })
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (booking) => {
          this.toast.success('Seat held for you', `Complete the payment to confirm seat ${booking.seatLabel}.`);
          void this.router.navigate(['/student/payments/checkout', booking.id]);
        },
        error: (err: unknown) => {
          this.toast.error('Booking failed', errorMessage(err));
          if (isApiError(err) && err.status === 409) {
            this.seatId.set(null);
            this.layout.reload();
            this.step.set('seat');
          }
        },
      });
  }
}
