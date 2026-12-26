import { NgModule } from '@angular/core';
import { SharedModule } from '../shared/shared.module';
import { AdminLayoutComponent } from './admin-layout/admin-layout.component';
import { OwnerLayoutComponent } from './owner-layout/owner-layout.component';
import { PublicLayoutComponent } from './public-layout/public-layout.component';
import { StudentLayoutComponent } from './student-layout/student-layout.component';

const LAYOUTS = [PublicLayoutComponent, StudentLayoutComponent, OwnerLayoutComponent, AdminLayoutComponent];

/** Route-level shells. Each role has its own layout so navigation and chrome can diverge. */
@NgModule({
  declarations: LAYOUTS,
  imports: [SharedModule],
  exports: LAYOUTS,
})
export class LayoutsModule {}
