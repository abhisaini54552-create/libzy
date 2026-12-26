import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { CheckoutComponent } from './checkout/checkout.component';
import { InvoiceComponent } from './invoice/invoice.component';
import { PaymentHistoryComponent } from './payment-history/payment-history.component';
import { PaymentStatusComponent } from './payment-status/payment-status.component';

const routes: Routes = [
  { path: '', component: PaymentHistoryComponent, title: 'Payments · Libzy' },
  { path: 'checkout/:bookingId', component: CheckoutComponent, title: 'Checkout · Libzy' },
  { path: ':id/status', component: PaymentStatusComponent, title: 'Payment status · Libzy' },
  { path: ':id/invoice', component: InvoiceComponent, title: 'Invoice · Libzy' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class PaymentsRoutingModule {}
