import { InjectionToken, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { GatewayResult, PaymentRequest } from '../../models';
import { MockPaymentGateway } from './mock-payment.gateway';
import { RazorpayGateway } from './razorpay.gateway';

export interface GatewayOutcome extends GatewayResult {
  /** Server-side payment id (real API only). */
  paymentId?: string;
}

/**
 * A payment provider. `hostedCheckout` gateways (Razorpay) collect card/UPI details
 * in their own secure UI; others need the details from our checkout form.
 */
export interface PaymentGateway {
  readonly hostedCheckout: boolean;
  pay(request: PaymentRequest): Observable<GatewayOutcome>;
}

export const PAYMENT_GATEWAY = new InjectionToken<PaymentGateway>('PAYMENT_GATEWAY', {
  providedIn: 'root',
  factory: () => (environment.paymentProvider === 'razorpay' ? inject(RazorpayGateway) : inject(MockPaymentGateway)),
});
