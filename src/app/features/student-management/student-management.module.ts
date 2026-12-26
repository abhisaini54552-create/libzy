import { NgModule } from '@angular/core';
import { ChartsModule } from '../../shared/charts/charts.module';
import { SharedModule } from '../../shared/shared.module';
import { StudentListComponent } from './student-list/student-list.component';
import { StudentManagementRoutingModule } from './student-management-routing.module';
import { StudentProfileComponent } from './student-profile/student-profile.component';
import { InvoiceComponent } from '../payments/invoice/invoice.component';

@NgModule({
  declarations: [StudentListComponent, StudentProfileComponent],
  imports: [SharedModule, ChartsModule, StudentManagementRoutingModule, InvoiceComponent],
})
export class StudentManagementModule {}
