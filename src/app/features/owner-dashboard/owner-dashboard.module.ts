import { NgModule } from '@angular/core';
import { ChartsModule } from '../../shared/charts/charts.module';
import { SharedModule } from '../../shared/shared.module';
import { InsightListComponent } from './insight-list/insight-list.component';
import { OwnerInsightsComponent } from './insights/owner-insights.component';
import { OwnerDashboardRoutingModule } from './owner-dashboard-routing.module';
import { OwnerOverviewComponent } from './overview/owner-overview.component';
import { OwnerWorkspacePageComponent } from './workspace/owner-workspace-page.component';
import { AccountModule } from '../account/account.module';

@NgModule({
  declarations: [OwnerOverviewComponent, OwnerInsightsComponent, InsightListComponent, OwnerWorkspacePageComponent],
  imports: [SharedModule, AccountModule, ChartsModule, OwnerDashboardRoutingModule],
})
export class OwnerDashboardModule {}
