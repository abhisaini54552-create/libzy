import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { AdminDashboardRoutingModule } from './admin-dashboard-routing.module';
import { AdminOverviewComponent } from './overview/admin-overview.component';
import { AdminManagementComponent } from './management/admin-management.component';

@NgModule({
  declarations: [AdminOverviewComponent, AdminManagementComponent],
  imports: [SharedModule, AdminDashboardRoutingModule],
})
export class AdminDashboardModule {}
