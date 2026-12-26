import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { BookingWizardComponent } from './wizard/booking-wizard.component';

const routes: Routes = [
  { path: '', redirectTo: '/libraries', pathMatch: 'full' },
  { path: ':slug', component: BookingWizardComponent, title: 'Book a seat · Libzy' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class SeatBookingRoutingModule {}
