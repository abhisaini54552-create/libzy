import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../../shared/shared.module';
import { BookingDetailComponent } from './booking-detail/booking-detail.component';
import { BookingListComponent } from './booking-list/booking-list.component';

const routes: Routes = [
  { path: '', component: BookingListComponent, title: 'My bookings · Libzy' },
  { path: ':id', component: BookingDetailComponent, title: 'Booking details · Libzy' },
];

@NgModule({
  declarations: [BookingListComponent, BookingDetailComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class BookingsModule {}
