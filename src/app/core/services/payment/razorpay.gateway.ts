import { Injectable, inject } from '@angular/core';
import { Observable, map, of, shareReplay, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse, PaymentMethod, PaymentRequest } from '../../models';
import { createApiError } from '../../utils/api-error';
import { ApiService } from '../api.service';
import type { GatewayOutcome, PaymentGateway } from './payment-gateway';

const CHECKOUT_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

/** Created by Laravel: `POST /api/payments/orders` (amount is decided server-side, in paise). */
interface RazorpayOrder {
  orderId: string;
  amount: number;
  currency: 'INR';
}

interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

/** Returned by Laravel after verifying the signature: `POST /api/payments/verify`. */
interface VerifiedPayment {
  paymentId: string;
  method: PaymentMethod;
  methodLabel: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  theme: { color: string };
  handler: (response: RazorpaySuccess) => void;
  modal: { ondismiss: () => void };
}

interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', handler: (response: { error: { description: string } }) => void): void;
}

type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance;

type CheckoutResult = { ok: true; response: RazorpaySuccess } | { ok: false; orderId: string; reason: string };

/**
 * Razorpay Checkout integration. Flow: Laravel creates the order → Razorpay's hosted
 * checkout collects payment → Laravel verifies the signature and records the payment.
 * The key secret stays on the server; only the public key id is used here.
 */
@Injectable({ providedIn: 'root' })
export class RazorpayGateway implements PaymentGateway {
  readonly hostedCheckout = true;
  private readonly api = inject(ApiService);
  private script$?: Observable<RazorpayConstructor>;

  pay(request: PaymentRequest): Observable<GatewayOutcome> {
    return this.api.post<ApiResponse<RazorpayOrder>>('payments/orders', { booking_id: request.bookingId }).pipe(
      map((res) => res.data),
      switchMap((order) => this.loadScript().pipe(switchMap((Razorpay) => this.openCheckout(Razorpay, order, request)))),
      switchMap((result) => (result.ok ? this.verify(result.response) : this.recordFailure(request, result))),
    );
  }

  private verify(response: RazorpaySuccess): Observable<GatewayOutcome> {
    return this.api.post<ApiResponse<VerifiedPayment>>('payments/verify', response).pipe(
      map(({ data }) => ({
        status: 'success' as const,
        method: data.method,
        methodLabel: data.methodLabel,
        gatewayRef: response.razorpay_payment_id,
        paymentId: data.paymentId,
      })),
    );
  }

  private recordFailure(request: PaymentRequest, result: { orderId: string; reason: string }): Observable<GatewayOutcome> {
    return this.api
      .post<ApiResponse<{ paymentId: string }>>('payments/failure', {
        booking_id: request.bookingId,
        razorpay_order_id: result.orderId,
        reason: result.reason,
      })
      .pipe(
        map(({ data }) => ({
          status: 'failed' as const,
          method: 'upi' as const,
          methodLabel: 'Razorpay',
          gatewayRef: result.orderId,
          failureReason: result.reason,
          paymentId: data.paymentId,
        })),
      );
  }

  private openCheckout(Razorpay: RazorpayConstructor, order: RazorpayOrder, request: PaymentRequest): Observable<CheckoutResult> {
    return new Observable<CheckoutResult>((subscriber) => {
      const checkout = new Razorpay({
        key: environment.razorpayKeyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: environment.appName,
        description: request.description,
        prefill: { name: request.customer.name, email: request.customer.email, contact: request.customer.phone },
        theme: { color: '#2563EB' },
        handler: (response) => {
          subscriber.next({ ok: true, response });
          subscriber.complete();
        },
        modal: { ondismiss: () => subscriber.error(createApiError(0, 'Payment was cancelled.')) },
      });
      checkout.on('payment.failed', (response) => {
        subscriber.next({ ok: false, orderId: order.orderId, reason: response.error.description });
        subscriber.complete();
      });
      checkout.open();
    });
  }

  private loadScript(): Observable<RazorpayConstructor> {
    const existing = (window as Window & { Razorpay?: RazorpayConstructor }).Razorpay;
    if (existing) return of(existing);
    this.script$ ??= new Observable<RazorpayConstructor>((subscriber) => {
      const script = document.createElement('script');
      script.src = CHECKOUT_SCRIPT;
      script.async = true;
      script.onload = () => {
        const loaded = (window as Window & { Razorpay?: RazorpayConstructor }).Razorpay;
        if (loaded) {
          subscriber.next(loaded);
          subscriber.complete();
        } else {
          subscriber.error(createApiError(0, 'Razorpay could not be loaded.'));
        }
      };
      script.onerror = () => subscriber.error(createApiError(0, 'Razorpay could not be loaded. Check your connection.'));
      document.head.appendChild(script);
    }).pipe(shareReplay({ bufferSize: 1, refCount: false }));
    return this.script$;
  }
}
