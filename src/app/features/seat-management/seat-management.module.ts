import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { BookingCalendarComponent } from './booking-calendar/booking-calendar.component';
import { SeatInspectorComponent } from './seat-inspector/seat-inspector.component';
import { SeatManagementRoutingModule } from './seat-management-routing.module';
import { SeatManagerComponent } from './seat-manager/seat-manager.component';

@NgModule({
  declarations: [SeatManagerComponent, SeatInspectorComponent, BookingCalendarComponent],
  imports: [SharedModule, SeatManagementRoutingModule],
})
export class SeatManagementModule {}
