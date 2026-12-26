import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { PaymentService } from '../../../core/services/payment/payment.service';
import { trackRequestFrom } from '../../../core/utils/request-state';

/** Success / failure screen shown after a checkout attempt. */
@Component({
  selector: 'app-payment-status',
  standalone: false,
  templateUrl: './payment-status.component.html',
  styleUrl: './payment-status.component.scss',
})
export class PaymentStatusComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly payments = inject(PaymentService);

  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { requireSync: true });
  protected readonly payment = trackRequestFrom(this.id, (id) => this.payments.getById(id));
  protected readonly succeeded = computed(() => this.payment.data()?.status === 'success');
}
