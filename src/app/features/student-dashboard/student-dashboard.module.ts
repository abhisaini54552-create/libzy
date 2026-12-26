import { NgModule } from '@angular/core';
import { ChartsModule } from '../../shared/charts/charts.module';
import { SharedModule } from '../../shared/shared.module';
import { StudentOverviewComponent } from './overview/student-overview.component';
import { SavedLibrariesComponent } from './saved-libraries/saved-libraries.component';
import { StudentDashboardRoutingModule } from './student-dashboard-routing.module';
import { AccountModule } from '../account/account.module';

@NgModule({
  declarations: [StudentOverviewComponent, SavedLibrariesComponent],
  imports: [SharedModule, AccountModule, ChartsModule, StudentDashboardRoutingModule],
})
export class StudentDashboardModule {}
