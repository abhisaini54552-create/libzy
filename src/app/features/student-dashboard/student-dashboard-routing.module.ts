import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { StudentOverviewComponent } from './overview/student-overview.component';
import { ProfileComponent } from './profile/profile.component';
import { SavedLibrariesComponent } from './saved-libraries/saved-libraries.component';

const routes: Routes = [
  { path: 'dashboard', component: StudentOverviewComponent, title: 'Dashboard · Libzy' },
  { path: 'saved', component: SavedLibrariesComponent, title: 'Saved libraries · Libzy' },
  { path: 'profile', component: ProfileComponent, title: 'Profile · Libzy' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class StudentDashboardRoutingModule {}
