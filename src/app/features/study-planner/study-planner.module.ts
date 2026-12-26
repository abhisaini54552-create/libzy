import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ChartsModule } from '../../shared/charts/charts.module';
import { SharedModule } from '../../shared/shared.module';
import { PlannerGoalsComponent } from './planner-goals/planner-goals.component';
import { PlannerShellComponent } from './planner-shell/planner-shell.component';
import { PlannerSubjectsComponent } from './planner-subjects/planner-subjects.component';
import { PlannerTodayComponent } from './planner-today/planner-today.component';
import { PlannerWeekComponent } from './planner-week/planner-week.component';

const routes: Routes = [
  {
    path: '',
    component: PlannerShellComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'today' },
      { path: 'today', component: PlannerTodayComponent, title: 'Today · Study planner' },
      { path: 'week', component: PlannerWeekComponent, title: 'Week · Study planner' },
      { path: 'subjects', component: PlannerSubjectsComponent, title: 'Subjects · Study planner' },
      { path: 'goals', component: PlannerGoalsComponent, title: 'Goals · Study planner' },
    ],
  },
];

@NgModule({
  declarations: [PlannerShellComponent, PlannerTodayComponent, PlannerWeekComponent, PlannerSubjectsComponent, PlannerGoalsComponent],
  imports: [SharedModule, ChartsModule, RouterModule.forChild(routes)],
})
export class StudyPlannerModule {}
