import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { LibraryFormComponent } from './library-form/library-form.component';
import { LibraryListComponent } from './library-list/library-list.component';
import { LibraryManagementRoutingModule } from './library-management-routing.module';
import { PlanManagerComponent } from './plan-manager/plan-manager.component';

@NgModule({
  declarations: [LibraryListComponent, LibraryFormComponent, PlanManagerComponent],
  imports: [SharedModule, LibraryManagementRoutingModule],
})
export class LibraryManagementModule {}
