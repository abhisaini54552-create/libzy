import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  NET_BANKING_BANKS,
  PaymentMethod,
  PaymentMethodDetails,
  SEAT_CATEGORY_META,
  SLOT_META,
} from '../../../core/models';
import { BookingService } from '../../../core/services/booking.service';
import { MOCK_FAILURE_TRIGGERS } from '../../../core/services/payment/mock-payment.gateway';
import { PaymentService } from '../../../core/services/payment/payment.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { trackRequestFrom } from '../../../core/utils/request-state';
import { AppValidators } from '../../../shared/validators/app-validators';

interface MethodOption {
  id: PaymentMethod;
  label: string;
  icon: string;
  hint: string;
}

const METHODS: readonly MethodOption[] = [
  { id: 'upi', label: 'UPI', icon: 'qr_code_2', hint: 'Google Pay, PhonePe, Paytm & more' },
  { id: 'card', label: 'Card', icon: 'credit_card', hint: 'Visa, Mastercard, RuPay' },
  { id: 'netbanking', label: 'Net banking', icon: 'account_balance', hint: 'All major Indian banks' },
];

@Component({
  selector: 'app-checkout',
  standalone: false,
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.scss',
})
export class CheckoutComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly bookingService = inject(BookingService);
  private readonly payments = inject(PaymentService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly methods = METHODS;
  protected readonly banks = NET_BANKING_BANKS;
  protected readonly slotMeta = SLOT_META;
  protected readonly categoryMeta = SEAT_CATEGORY_META;
  protected readonly hosted = this.payments.hostedCheckout;
  protected readonly showDemoHints = environment.paymentProvider === 'mock';
  protected readonly failureTriggers = MOCK_FAILURE_TRIGGERS;

  private readonly bookingId = toSignal(this.route.paramMap.pipe(map((p) => p.get('bookingId') ?? '')), {
    requireSync: true,
  });
  protected readonly booking = trackRequestFrom(this.bookingId, (id) => this.bookingService.getById(id));

  protected readonly method = signal<PaymentMethod>('upi');
  protected readonly processing = signal(false);

  protected readonly upiForm = new FormGroup({
    vpa: new FormControl('', { nonNullable: true, validators: [Validators.required, AppValidators.upiId] }),
  });
  protected readonly cardForm = new FormGroup({
    number: new FormControl('', { nonNullable: true, validators: [Validators.required, AppValidators.cardNumber] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2)] }),
    expiry: new FormControl('', { nonNullable: true, validators: [Validators.required, AppValidators.cardExpiry()] }),
    cvv: new FormControl('', { nonNullable: true, validators: [Validators.required, AppValidators.cvv] }),
  });
  protected readonly bankForm = new FormGroup({
    bank: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  /** Groups the card number in fours as the user types. */
  formatCardNumber(): void {
    const control = this.cardForm.controls.number;
    const digits = control.value.replace(/\D/g, '').slice(0, 19);
    const formatted = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
    if (formatted !== control.value) control.setValue(formatted, { emitEvent: false });
  }

  formatExpiry(): void {
    const control = this.cardForm.controls.expiry;
    const digits = control.value.replace(/\D/g, '').slice(0, 4);
    const formatted = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    if (formatted !== control.value) control.setValue(formatted, { emitEvent: false });
  }

  pay(): void {
    const booking = this.booking.data();
    if (!booking || this.processing()) return;

    let details: PaymentMethodDetails | undefined;
    if (!this.hosted) {
      const collected = this.collectDetails();
      if (!collected) return;
      details = collected;
    }

    this.processing.set(true);
    this.payments
      .pay(booking, details)
      .pipe(
        finalize(() => this.processing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (payment) => {
          // Only the masked label was kept; clear what was typed.
          this.cardForm.reset();
          void this.router.navigate(['/student/payments', payment.id, 'status']);
        },
        error: (err: unknown) => this.toast.error('Payment not completed', errorMessage(err)),
      });
  }

  private collectDetails(): PaymentMethodDetails | null {
    switch (this.method()) {
      case 'upi':
        if (this.upiForm.invalid) {
          this.upiForm.markAllAsTouched();
          return null;
        }
        return { type: 'upi', vpa: this.upiForm.controls.vpa.value.trim() };
      case 'card': {
        if (this.cardForm.invalid) {
          this.cardForm.markAllAsTouched();
          return null;
        }
        const v = this.cardForm.getRawValue();
        return { type: 'card', number: v.number.replace(/\s+/g, ''), expiry: v.expiry, cvv: v.cvv, name: v.name.trim() };
      }
      case 'netbanking':
        if (this.bankForm.invalid) {
          this.bankForm.markAllAsTouched();
          return null;
        }
        return { type: 'netbanking', bank: this.bankForm.controls.bank.value };
    }
  }
}
