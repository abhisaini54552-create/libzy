import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap, throwError } from 'rxjs';
import { ApiResponse, Booking, Payment, PaymentMethodDetails } from '../../models';
import { createApiError } from '../../utils/api-error';
import { createId, createInvoiceNumber } from '../../utils/id';
import { ApiService } from '../api.service';
import { AuthService } from '../auth.service';
import { BookingService } from '../booking.service';
import { MembershipService } from '../membership.service';
import { MockDbService } from '../mock-db.service';
import { NotificationService } from '../notification.service';
import { GatewayOutcome, PAYMENT_GATEWAY } from './payment-gateway';

const COLLECTION = 'payments';
const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/** Payments, invoices and checkout. Maps to Laravel `/api/payments`. */
@Injectable({ providedIn: 'root' })
export class PaymentService {
  private readonly api = inject(ApiService);
  private readonly db = inject(MockDbService);
  private readonly auth = inject(AuthService);
  private readonly gateway = inject(PAYMENT_GATEWAY);
  private readonly bookings = inject(BookingService);
  private readonly memberships = inject(MembershipService);
  private readonly notifications = inject(NotificationService);

  /** True when the provider shows its own payment UI (Razorpay), so our form is not needed. */
  get hostedCheckout(): boolean {
    return this.gateway.hostedCheckout;
  }

  listMine(): Observable<Payment[]> {
    const request$ = this.api.useMock
      ? this.db.list<Payment>(COLLECTION).pipe(map((all) => all.filter((p) => p.userId === this.auth.user()?.id)))
      : this.api.get<ApiResponse<Payment[]>>('payments').pipe(map((res) => res.data));
    return request$.pipe(map((list) => [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
  }

  /** Owner: payments for the given bookings. Laravel `GET /api/owners/me/payments`. */
  listForBookings(bookingIds: ReadonlySet<string>): Observable<Payment[]> {
    if (!this.api.useMock) {
      return this.api.get<ApiResponse<Payment[]>>('owners/me/payments').pipe(map((res) => res.data));
    }
    return this.db.list<Payment>(COLLECTION).pipe(map((all) => all.filter((p) => bookingIds.has(p.bookingId))));
  }

  getById(id: string): Observable<Payment> {
    if (!this.api.useMock) {
      return this.api.get<ApiResponse<Payment>>(`payments/${id}`).pipe(map((res) => res.data));
    }
    return this.listMine().pipe(
      map((list) => {
        const payment = list.find((p) => p.id === id);
        if (!payment) throw createApiError(404, 'We could not find that payment.');
        return payment;
      }),
    );
  }

  /** Charges a pending booking. Resolves with the recorded payment, whether it succeeded or failed. */
  pay(booking: Booking, details?: PaymentMethodDetails): Observable<Payment> {
    const user = this.auth.user();
    if (!user) return throwError(() => createApiError(401, 'Please sign in to continue.'));
    if (booking.status !== 'pending_payment') {
      return throwError(() => createApiError(422, 'This booking does not need a payment.'));
    }

    return this.gateway
      .pay({
        bookingId: booking.id,
        amount: booking.price.total,
        description: `${booking.planName} · ${booking.libraryName}`,
        customer: { name: user.name, email: user.email, phone: user.phone },
        details,
      })
      .pipe(
        switchMap((outcome) => {
          if (this.api.useMock) return this.recordMockPayment(booking, outcome);
          if (!outcome.paymentId) throw createApiError(500, 'The payment could not be verified.');
          return this.getById(outcome.paymentId);
        }),
      );
  }

  /** Mock backend: store the payment, confirm the booking and notify the student. */
  private recordMockPayment(booking: Booking, outcome: GatewayOutcome): Observable<Payment> {
    const success = outcome.status === 'success';
    const payment: Payment = {
      id: createId('pay'),
      userId: booking.userId,
      bookingId: booking.id,
      description: `${booking.planName} · ${booking.libraryName}`,
      amount: booking.price.total,
      currency: 'INR',
      method: outcome.method,
      methodLabel: outcome.methodLabel,
      status: success ? 'success' : 'failed',
      gatewayRef: outcome.gatewayRef,
      invoiceNumber: success ? createInvoiceNumber() : undefined,
      failureReason: outcome.failureReason,
      createdAt: new Date().toISOString(),
    };

    const saved$ = this.db.save(COLLECTION, payment);
    if (!success) return saved$;

    return saved$.pipe(
      switchMap(() => this.bookings.confirm(booking, payment.id)),
      switchMap((confirmed) => this.memberships.createFromBooking(confirmed)),
      switchMap(() =>
        this.notifications.push({
          type: 'booking',
          title: 'Booking confirmed',
          message: `Seat ${booking.seatLabel} at ${booking.libraryName} is reserved. Show code ${booking.code} at the desk.`,
          link: `/student/bookings/${booking.id}`,
        }),
      ),
      switchMap(() =>
        this.notifications.push({
          type: 'payment',
          title: 'Payment received',
          message: `${INR.format(payment.amount)} paid via ${payment.methodLabel}. Invoice ${payment.invoiceNumber}.`,
          link: `/student/payments/${payment.id}/invoice`,
        }),
      ),
      map(() => payment),
    );
  }
}
