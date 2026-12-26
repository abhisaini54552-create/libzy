import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { CheckoutComponent } from './checkout/checkout.component';
import { PaymentHistoryComponent } from './payment-history/payment-history.component';
import { PaymentStatusComponent } from './payment-status/payment-status.component';
import { PaymentsRoutingModule } from './payments-routing.module';

@NgModule({
  declarations: [PaymentHistoryComponent, CheckoutComponent, PaymentStatusComponent],
  imports: [SharedModule, PaymentsRoutingModule],
})
export class PaymentsModule {}
