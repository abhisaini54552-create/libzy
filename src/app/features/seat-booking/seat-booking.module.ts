import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { SeatBookingRoutingModule } from './seat-booking-routing.module';
import { BookingWizardComponent } from './wizard/booking-wizard.component';

@NgModule({
  declarations: [BookingWizardComponent],
  imports: [SharedModule, SeatBookingRoutingModule],
})
export class SeatBookingModule {}
