import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AdminOverviewComponent } from './overview/admin-overview.component';
import { AdminManagementComponent } from './management/admin-management.component';

const routes: Routes = [
  { path: 'dashboard', component: AdminOverviewComponent, title: 'Dashboard · Libzy' },
  { path: 'libraries', component: AdminManagementComponent, data: { view: 'libraries' }, title: 'Library approvals · Libzy' },
  { path: 'users', component: AdminManagementComponent, data: { view: 'users' }, title: 'Users · Libzy' },
  { path: 'reviews', component: AdminManagementComponent, data: { view: 'reviews' }, title: 'Review moderation · Libzy' },
  { path: 'bookings', component: AdminManagementComponent, data: { view: 'bookings' }, title: 'Bookings · Libzy' },
  { path: 'payments', component: AdminManagementComponent, data: { view: 'payments' }, title: 'Payments · Libzy' },
  { path: 'reports', component: AdminManagementComponent, data: { view: 'reports' }, title: 'Reports · Libzy' },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class AdminDashboardRoutingModule {}
