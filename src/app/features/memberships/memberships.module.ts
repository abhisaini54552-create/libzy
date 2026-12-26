import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { MyMembershipsComponent } from './my-memberships/my-memberships.component';
import { PlanComparisonComponent } from './plan-comparison/plan-comparison.component';

const routes: Routes = [
  { path: '', component: MyMembershipsComponent, title: 'Memberships · Libzy' },
  { path: 'compare', component: PlanComparisonComponent, title: 'Compare plans · Libzy' },
];

@NgModule({
  declarations: [MyMembershipsComponent, PlanComparisonComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class MembershipsModule {}
