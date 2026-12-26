import { Injectable } from '@angular/core';
import { Observable, map, throwError, timer } from 'rxjs';
import { PaymentMethod, PaymentMethodDetails, PaymentRequest } from '../../models';
import { createApiError } from '../../utils/api-error';
import { createId } from '../../utils/id';
import type { GatewayOutcome, PaymentGateway } from './payment-gateway';

/** Values that make the demo gateway decline a payment. */
export const MOCK_FAILURE_TRIGGERS = {
  upi: 'failure@upi',
  cardSuffix: '0002',
} as const;

const PROCESSING_MS = 1500;

function cardBrand(digits: string): string {
  if (digits.startsWith('4')) return 'Visa';
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

interface Described {
  method: PaymentMethod;
  label: string;
  failureReason?: string;
}

function describe(details: PaymentMethodDetails): Described {
  switch (details.type) {
    case 'upi': {
      const vpa = details.vpa.trim().toLowerCase();
      return {
        method: 'upi',
        label: `UPI · ${vpa}`,
        failureReason: vpa === MOCK_FAILURE_TRIGGERS.upi ? 'The UPI request was declined by your bank.' : undefined,
      };
    }
    case 'card': {
      const digits = details.number.replace(/\D/g, '');
      return {
        method: 'card',
        label: `${cardBrand(digits)} •••• ${digits.slice(-4)}`,
        failureReason: digits.endsWith(MOCK_FAILURE_TRIGGERS.cardSuffix)
          ? 'Your card was declined. Please try another card or payment method.'
          : undefined,
      };
    }
    case 'netbanking':
      return { method: 'netbanking', label: `Net banking · ${details.bank}` };
  }
}

/**
 * Simulated payment provider for development. Card numbers and CVVs are only used
 * to build a masked label and are never stored or sent anywhere.
 */
@Injectable({ providedIn: 'root' })
export class MockPaymentGateway implements PaymentGateway {
  readonly hostedCheckout = false;

  pay(request: PaymentRequest): Observable<GatewayOutcome> {
    if (!request.details) {
      return throwError(() => createApiError(422, 'Please choose a payment method.'));
    }
    const { method, label, failureReason } = describe(request.details);
    return timer(PROCESSING_MS).pipe(
      map(() => ({
        status: failureReason ? ('failed' as const) : ('success' as const),
        method,
        methodLabel: label,
        gatewayRef: `pay_${createId('mock').replace(/-/g, '')}`,
        failureReason,
      })),
    );
  }
}
