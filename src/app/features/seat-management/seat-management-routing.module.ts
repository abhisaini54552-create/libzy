import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { BookingCalendarComponent } from './booking-calendar/booking-calendar.component';
import { SeatManagerComponent } from './seat-manager/seat-manager.component';

const routes: Routes = [
  { path: '', component: SeatManagerComponent, canDeactivate: [unsavedChangesGuard], title: 'Seat management' },
  { path: 'calendar', component: BookingCalendarComponent, title: 'Booking calendar' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class SeatManagementRoutingModule {}
