import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { ApiResponse, OwnerWorkspace, User } from '../../models';
import { resolveRelativeDates } from '../../utils/date';
import { ApiService } from '../api.service';
import { BookingService } from '../booking.service';
import { LibraryService } from '../library.service';
import { MembershipService } from '../membership.service';
import { PaymentService } from '../payment/payment.service';

type SeedUser = User & { password?: string };

/**
 * Loads everything the owner pages need in one go: the owner's libraries and the
 * bookings, payments, memberships and students at them.
 * Laravel: `GET /api/owners/me/{libraries,bookings,payments,memberships,students}`.
 */
@Injectable({ providedIn: 'root' })
export class OwnerWorkspaceService {
  private readonly api = inject(ApiService);
  private readonly libraries = inject(LibraryService);
  private readonly bookings = inject(BookingService);
  private readonly memberships = inject(MembershipService);
  private readonly payments = inject(PaymentService);

  load(): Observable<OwnerWorkspace> {
    return this.libraries.listMine().pipe(
      switchMap((libraries) => {
        const ids = libraries.map((l) => l.id);
        if (!ids.length) return of<OwnerWorkspace>({ libraries, bookings: [], payments: [], memberships: [], students: [] });
        return forkJoin({
          bookings: this.bookings.listForLibraries(ids),
          memberships: this.memberships.listForLibraries(ids),
        }).pipe(
          switchMap(({ bookings, memberships }) =>
            forkJoin({
              payments: this.payments.listForBookings(new Set(bookings.map((b) => b.id))),
              students: this.students(new Set(bookings.map((b) => b.userId))),
            }).pipe(map(({ payments, students }) => ({ libraries, bookings, memberships, payments, students }))),
          ),
        );
      }),
    );
  }

  /** Students with at least one booking at the owner's libraries. Passwords never leave this method. */
  private students(ids: ReadonlySet<string>): Observable<User[]> {
    if (!this.api.useMock) {
      return this.api.get<ApiResponse<User[]>>('owners/me/students').pipe(map((res) => res.data));
    }
    return this.api.mock<SeedUser[]>('users').pipe(
      map((all) =>
        resolveRelativeDates(all)
          .filter((u) => u.role === 'student' && ids.has(u.id))
          .map(({ password: _password, ...user }) => user),
      ),
    );
  }
}
