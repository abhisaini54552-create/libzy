import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { finalize, map, of } from 'rxjs';
import {
  BOOKING_STATUS_META,
  Booking,
  Library,
  SEAT_CATEGORY_META,
  SLOT_META,
} from '../../../../core/models';
import { BookingService } from '../../../../core/services/booking.service';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { LibraryService } from '../../../../core/services/library.service';
import { ToastService } from '../../../../core/services/toast.service';
import { errorMessage } from '../../../../core/utils/api-error';
import { bookingTab, canCancel } from '../../../../core/utils/booking';
import { daysBetween, todayIso } from '../../../../core/utils/date';
import { buildIcs, downloadFile } from '../../../../core/utils/download';
import { googleDirectionsUrl } from '../../../../core/utils/geo';
import { trackRequestFrom } from '../../../../core/utils/request-state';

@Component({
  selector: 'app-booking-detail',
  standalone: false,
  templateUrl: './booking-detail.component.html',
  styleUrl: './booking-detail.component.scss',
})
export class BookingDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly bookingService = inject(BookingService);
  private readonly libraries = inject(LibraryService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statusMeta = BOOKING_STATUS_META;
  protected readonly slotMeta = SLOT_META;
  protected readonly categoryMeta = SEAT_CATEGORY_META;

  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { requireSync: true });
  protected readonly justConfirmed = toSignal(
    this.route.queryParamMap.pipe(map((q) => q.get('confirmed') === '1')),
    { initialValue: false },
  );

  protected readonly request = trackRequestFrom(this.id, (id) => this.bookingService.getById(id));
  /** Local copy so a cancellation updates the view without a refetch. */
  private readonly updated = signal<Booking | null>(null);
  protected readonly booking = computed(() => {
    const fresh = this.request.data();
    const local = this.updated();
    return local && local.id === fresh?.id ? local : fresh;
  });

  protected readonly library = trackRequestFrom(
    computed(() => this.booking()?.libraryId ?? null),
    (id) => (id ? this.libraries.getById(id) : of<Library | null>(null)),
  );

  protected readonly cancelling = signal(false);
  protected readonly cancellable = computed(() => {
    const b = this.booking();
    return !!b && canCancel(b);
  });
  protected readonly phase = computed(() => {
    const b = this.booking();
    return b ? bookingTab(b) : null;
  });
  protected readonly daysToStart = computed(() => {
    const b = this.booking();
    return b ? daysBetween(todayIso(), b.startDate) : 0;
  });
  protected readonly daysLeft = computed(() => {
    const b = this.booking();
    return b ? daysBetween(todayIso(), b.endDate) + 1 : 0;
  });
  protected readonly directionsUrl = computed(() => {
    const lib = this.library.data();
    return lib ? googleDirectionsUrl(lib.location) : null;
  });

  async cancel(): Promise<void> {
    const b = this.booking();
    if (!b || !this.cancellable()) return;
    const paid = b.status === 'confirmed';
    const ok = await this.confirmDialog.ask({
      title: 'Cancel this booking?',
      message: paid
        ? `Seat ${b.seatLabel} at ${b.libraryName} will be released and the full amount refunded to your original payment method in 5–7 working days.`
        : `Seat ${b.seatLabel} at ${b.libraryName} will be released.`,
      confirmText: 'Cancel booking',
      cancelText: 'Keep booking',
      tone: 'danger',
      icon: 'event_busy',
    });
    if (!ok) return;

    this.cancelling.set(true);
    this.bookingService
      .cancel(b)
      .pipe(
        finalize(() => this.cancelling.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (cancelled) => {
          this.updated.set(cancelled);
          this.toast.success('Booking cancelled', paid ? 'Your refund has been initiated.' : undefined);
        },
        error: (err: unknown) => this.toast.error('Could not cancel', errorMessage(err)),
      });
  }

  addToCalendar(): void {
    const b = this.booking();
    if (!b) return;
    const lib = this.library.data();
    const ics = buildIcs({
      uid: b.id,
      title: `Study seat ${b.seatLabel} · ${b.libraryName}`,
      description: `${b.planName} · ${this.slotMeta[b.slot].label} (${this.slotMeta[b.slot].hours}) · Booking ${b.code}`,
      location: lib ? `${lib.name}, ${lib.address.line1}, ${lib.address.area}, ${lib.address.city}` : b.libraryName,
      startDate: b.startDate,
      endDate: b.endDate,
    });
    downloadFile(`${b.code}.ics`, ics, 'text/calendar');
    this.toast.info('Calendar file downloaded', 'Open it to add the booking to your calendar.');
  }
}
