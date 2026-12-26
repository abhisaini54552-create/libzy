import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { ApiResponse, Booking, BookingDraft, Payment } from '../models';
import { createApiError } from '../utils/api-error';
import { canCancel, normalizeBooking } from '../utils/booking';
import { addDays, todayIso } from '../utils/date';
import { createBookingCode, createId } from '../utils/id';
import { calculateBookingPrice } from '../utils/pricing';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { LibraryService } from './library.service';
import { MembershipService } from './membership.service';
import { MockDbService } from './mock-db.service';
import { NotificationService } from './notification.service';
import { SeatService } from './seat.service';

const COLLECTION = 'bookings';
const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/** Seat bookings for the signed-in student. Maps to Laravel `/api/bookings`. */
@Injectable({ providedIn: 'root' })
export class BookingService {
  private readonly api = inject(ApiService);
  private readonly db = inject(MockDbService);
  private readonly auth = inject(AuthService);
  private readonly libraries = inject(LibraryService);
  private readonly memberships = inject(MembershipService);
  private readonly seats = inject(SeatService);
  private readonly notifications = inject(NotificationService);

  listMine(): Observable<Booking[]> {
    const request$ = this.api.useMock
      ? this.db.list<Booking>(COLLECTION).pipe(map((all) => all.filter((b) => b.userId === this.auth.user()?.id)))
      : this.api.get<ApiResponse<Booking[]>>('bookings').pipe(map((res) => res.data));
    return request$.pipe(
      map((list) => list.map((b) => normalizeBooking(b)).sort((a, b) => b.startDate.localeCompare(a.startDate))),
    );
  }

  /** Owner: bookings at the given libraries. Laravel `GET /api/owners/me/bookings`. */
  listForLibraries(libraryIds: readonly string[]): Observable<Booking[]> {
    const request$ = this.api.useMock
      ? this.db.list<Booking>(COLLECTION).pipe(map((all) => all.filter((b) => libraryIds.includes(b.libraryId))))
      : this.api.get<ApiResponse<Booking[]>>('owners/me/bookings').pipe(map((res) => res.data));
    return request$.pipe(map((list) => list.map((b) => normalizeBooking(b)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
  }

  getById(id: string): Observable<Booking> {
    if (!this.api.useMock) {
      return this.api.get<ApiResponse<Booking>>(`bookings/${id}`).pipe(map((res) => normalizeBooking(res.data)));
    }
    return this.listMine().pipe(
      map((list) => {
        const booking = list.find((b) => b.id === id);
        if (!booking) throw createApiError(404, 'We could not find that booking.');
        return booking;
      }),
    );
  }

  /** Creates a booking awaiting payment. The seat is held until payment succeeds or the booking is cancelled. */
  create(draft: BookingDraft): Observable<Booking> {
    if (!this.api.useMock) {
      return this.api.post<ApiResponse<Booking>>('bookings', draft).pipe(map((res) => res.data));
    }
    const user = this.auth.user();
    if (!user) return throwError(() => createApiError(401, 'Please sign in to book a seat.'));
    if (draft.startDate < todayIso()) {
      return throwError(() => createApiError(422, 'The start date cannot be in the past.'));
    }

    return forkJoin({
      library: this.libraries.getById(draft.libraryId),
      plans: this.memberships.getPlansByLibrary(draft.libraryId),
    }).pipe(
      switchMap(({ library, plans }) => {
        const plan = plans.find((p) => p.id === draft.planId);
        if (!plan) throw createApiError(422, 'Please choose a valid membership plan.');
        return this.seats.getLayout(library, draft.startDate, draft.slot).pipe(map((layout) => ({ library, plan, layout })));
      }),
      switchMap(({ library, plan, layout }) => {
        const seat = layout.seats.find((s) => s.id === draft.seatId);
        if (!seat || seat.status !== 'available') {
          throw createApiError(409, 'That seat was just taken. Please choose another seat.');
        }
        const booking: Booking = {
          id: createId('bkg'),
          code: createBookingCode(),
          userId: user.id,
          libraryId: library.id,
          libraryName: library.name,
          librarySlug: library.slug,
          libraryArea: library.address.area,
          planId: plan.id,
          planName: plan.name,
          planDuration: plan.duration,
          seatId: seat.id,
          seatLabel: seat.label,
          seatCategory: seat.category,
          slot: draft.slot,
          startDate: draft.startDate,
          endDate: addDays(draft.startDate, plan.durationDays - 1),
          status: 'pending_payment',
          price: calculateBookingPrice(plan, draft.slot, seat.category),
          createdAt: new Date().toISOString(),
        };
        return this.db.save(COLLECTION, booking);
      }),
    );
  }

  /** Mock backend: marks a booking paid. With the real API the payment webhook does this. */
  confirm(booking: Booking, paymentId: string): Observable<Booking> {
    if (!this.api.useMock) return this.getById(booking.id);
    return this.db.save(COLLECTION, { ...booking, status: 'confirmed' as const, paymentId });
  }

  cancel(booking: Booking): Observable<Booking> {
    if (!canCancel(booking)) {
      return throwError(() => createApiError(422, 'This booking can no longer be cancelled.'));
    }
    if (!this.api.useMock) {
      return this.api.post<ApiResponse<Booking>>(`bookings/${booking.id}/cancel`, {}).pipe(map((res) => res.data));
    }
    const cancelled: Booking = { ...booking, status: 'cancelled' };
    const wasPaid = booking.status === 'confirmed' && !!booking.paymentId;

    return this.db.save(COLLECTION, cancelled).pipe(
      switchMap(() => (wasPaid ? this.refundPayment(booking.paymentId ?? '') : of(null))),
      switchMap(() => this.memberships.cancelForBooking(booking.id)),
      switchMap(() =>
        this.notifications.push({
          type: 'booking',
          title: 'Booking cancelled',
          message: wasPaid
            ? `Your booking ${booking.code} at ${booking.libraryName} was cancelled. A refund of ${INR.format(booking.price.total)} will reach you in 5–7 working days.`
            : `Your booking ${booking.code} at ${booking.libraryName} was cancelled.`,
          link: `/student/bookings/${booking.id}`,
        }),
      ),
      map(() => cancelled),
    );
  }

  private refundPayment(paymentId: string): Observable<Payment | null> {
    return this.db.list<Payment>('payments').pipe(
      switchMap((payments) => {
        const payment = payments.find((p) => p.id === paymentId);
        return payment ? this.db.save('payments', { ...payment, status: 'refunded' as const }) : of(null);
      }),
    );
  }
}
