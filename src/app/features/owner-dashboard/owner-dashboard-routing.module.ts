import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { OwnerInsightsComponent } from './insights/owner-insights.component';
import { OwnerOverviewComponent } from './overview/owner-overview.component';
import { OwnerWorkspacePageComponent } from './workspace/owner-workspace-page.component';
import { ProfileComponent } from '../student-dashboard/profile/profile.component';
import { InvoiceComponent } from '../payments/invoice/invoice.component';

const routes: Routes = [
  { path: 'dashboard', component: OwnerOverviewComponent, title: 'Dashboard' },
  { path: 'insights', component: OwnerInsightsComponent, title: 'Business insights' },
  { path: 'profile', component: ProfileComponent, title: 'Profile & settings · Libzy' },
  { path: 'earnings/:id/invoice', component: InvoiceComponent, title: 'Payment receipt · Libzy' },
  { path: 'earnings', component: OwnerWorkspacePageComponent, data: { view: 'earnings' }, title: 'Payments & earnings · Libzy' },
  { path: 'bookings', component: OwnerWorkspacePageComponent, data: { view: 'bookings' }, title: 'Bookings · Libzy' },
  { path: 'reviews', component: OwnerWorkspacePageComponent, data: { view: 'reviews' }, title: 'Reviews · Libzy' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class OwnerDashboardRoutingModule {}
