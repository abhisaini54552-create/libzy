import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { ApiResponse, Booking, Library, Seat, SeatLayout, SeatLayoutRecord, TimeSlot } from '../models';
import { slotsOverlap } from '../utils/booking';
import { rangesOverlap } from '../utils/date';
import { SEATS_PER_ROW, applyOccupancy, generateSeatLayout } from '../utils/seat-layout';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { LibraryService } from './library.service';
import { MockDbService } from './mock-db.service';

const LAYOUTS = 'seat-layouts';

/**
 * Seat plans and availability. Maps to Laravel `GET /api/seats?library_id=&date=&slot=`
 * for students and `GET/PUT /api/seats/layout?library_id=` for owners.
 */
@Injectable({ providedIn: 'root' })
export class SeatService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly db = inject(MockDbService);
  private readonly libraries = inject(LibraryService);

  getLayout(library: Library, date: string, slot: TimeSlot): Observable<SeatLayout> {
    if (!this.api.useMock) {
      return this.api
        .get<ApiResponse<SeatLayout>>('seats', { params: { library_id: library.id, date, slot } })
        .pipe(map((res) => res.data));
    }
    return this.inventory(library).pipe(
      switchMap((inventory) =>
        this.db.list<Booking>('bookings').pipe(
          map((bookings) => {
            const booked = bookedSeatIds(bookings, library.id, date, slot);
            const seats = applyOccupancy(inventory, library, date, slot, booked);
            return { libraryId: library.id, date, slot, seatsPerRow: SEATS_PER_ROW, seats };
          }),
        ),
      ),
    );
  }

  /** The seat plan without occupancy: the owner's custom plan, or the generated default. */
  inventory(library: Library): Observable<Seat[]> {
    if (!this.api.useMock) {
      return this.api
        .get<ApiResponse<Seat[]>>(this.layoutPath(''), { params: { library_id: library.id } })
        .pipe(map((res) => res.data));
    }
    return this.db
      .list<SeatLayoutRecord>(LAYOUTS)
      .pipe(map((all) => all.find((l) => l.libraryId === library.id)?.seats ?? generateSeatLayout(library)));
  }

  /** True when the owner has customised the seat plan (seat count is then driven by the plan). */
  hasCustomLayout(libraryId: string): Observable<boolean> {
    if (!this.api.useMock) {
      return this.api
        .get<ApiResponse<{ custom: boolean }>>(this.layoutPath('status'), { params: { library_id: libraryId } })
        .pipe(map((res) => res.data.custom));
    }
    return this.db.list<SeatLayoutRecord>(LAYOUTS).pipe(map((all) => all.some((l) => l.libraryId === libraryId)));
  }

  /** Owner: replace the seat plan (and keep the library's seat count in step). */
  saveInventory(library: Library, seats: Seat[]): Observable<Seat[]> {
    if (!this.api.useMock) {
      return this.api
        .put<ApiResponse<Seat[]>>(this.layoutPath(''), { library_id: library.id, seats })
        .pipe(map((res) => res.data));
    }
    const record: SeatLayoutRecord = { id: library.id, libraryId: library.id, seats, updatedAt: new Date().toISOString() };
    return this.db.save(LAYOUTS, record).pipe(
      switchMap(() => this.libraries.setTotalSeats(library.id, seats.length)),
      map(() => seats),
    );
  }

  private layoutPath(suffix: 'status' | ''): string {
    const prefix = this.auth.hasRole(['admin']) ? 'admin/' : '';
    return `${prefix}seats/layout${suffix ? `/${suffix}` : ''}`;
  }
}

/** Seats held by confirmed or pending bookings on a date and overlapping slot. */
export function bookedSeatIds(bookings: readonly Booking[], libraryId: string, date: string, slot: TimeSlot): Set<string> {
  return new Set(
    bookings
      .filter(
        (b) =>
          b.libraryId === libraryId &&
          (b.status === 'confirmed' || b.status === 'pending_payment') &&
          rangesOverlap(b.startDate, b.endDate, date, date) &&
          slotsOverlap(b.slot, slot),
      )
      .map((b) => b.seatId),
  );
}
