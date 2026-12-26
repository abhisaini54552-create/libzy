import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LibraryFormComponent } from './library-form/library-form.component';
import { LibraryListComponent } from './library-list/library-list.component';
import { PlanManagerComponent } from './plan-manager/plan-manager.component';

const routes: Routes = [
  { path: '', component: LibraryListComponent, title: 'My libraries' },
  { path: 'new', component: LibraryFormComponent, title: 'Add library' },
  { path: ':id/edit', component: LibraryFormComponent, title: 'Edit library' },
  { path: ':id/plans', component: PlanManagerComponent, title: 'Membership plans' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class LibraryManagementRoutingModule {}
