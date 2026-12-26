import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { ApiResponse, Booking, Membership, MembershipPlan } from '../models';
import { normalizeMembership } from '../utils/booking';
import { createApiError } from '../utils/api-error';
import { createId } from '../utils/id';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { MockDbService } from './mock-db.service';

const COLLECTION = 'memberships';
const PLANS = 'membership-plans';

/** Membership plans and the student's memberships. Maps to Laravel `/api/memberships`. */
@Injectable({ providedIn: 'root' })
export class MembershipService {
  private readonly api = inject(ApiService);
  private readonly db = inject(MockDbService);
  private readonly auth = inject(AuthService);

  getPlansByLibrary(libraryId: string): Observable<MembershipPlan[]> {
    if (this.api.useMock) {
      return this.db
        .list<MembershipPlan>(PLANS)
        .pipe(map((plans) => plans.filter((p) => p.libraryId === libraryId).sort((a, b) => a.durationDays - b.durationDays || a.price - b.price)));
    }
    return this.api
      .get<ApiResponse<MembershipPlan[]>>('memberships/plans', { params: { library_id: libraryId } })
      .pipe(map((res) => res.data));
  }

  /** Owner: create or update a plan. Laravel `POST /api/memberships/plans`, `PUT /api/memberships/plans/{id}`. */
  savePlan(plan: Omit<MembershipPlan, 'id'> & { id?: string }): Observable<MembershipPlan> {
    if (!this.api.useMock) {
      return (plan.id
        ? this.api.put<ApiResponse<MembershipPlan>>(`memberships/plans/${plan.id}`, plan)
        : this.api.post<ApiResponse<MembershipPlan>>('memberships/plans', plan)
      ).pipe(map((res) => res.data));
    }
    const full: MembershipPlan = { ...plan, id: plan.id ?? createId(`${plan.libraryId}-plan`) };
    if (!full.popular) return this.db.save(PLANS, full);
    // Only one plan per library can be marked popular.
    return this.db.list<MembershipPlan>(PLANS).pipe(
      switchMap((all) => {
        const others = all.filter((p) => p.libraryId === full.libraryId && p.popular && p.id !== full.id);
        return others.length
          ? forkJoin(others.map((p) => this.db.save(PLANS, { ...p, popular: false }))).pipe(map(() => undefined))
          : of(undefined);
      }),
      switchMap(() => this.db.save(PLANS, full)),
    );
  }

  /** Owner: delete a plan. Existing memberships on it are unaffected. */
  deletePlan(plan: MembershipPlan): Observable<void> {
    if (!this.api.useMock) return this.api.delete<void>(`memberships/plans/${plan.id}`);
    return this.db.remove(PLANS, plan.id);
  }

  /** Owner: memberships at the given libraries. Laravel `GET /api/owners/me/memberships`. */
  listForLibraries(libraryIds: readonly string[]): Observable<Membership[]> {
    const request$ = this.api.useMock
      ? this.db.list<Membership>(COLLECTION).pipe(map((all) => all.filter((m) => libraryIds.includes(m.libraryId))))
      : this.api.get<ApiResponse<Membership[]>>('owners/me/memberships').pipe(map((res) => res.data));
    return request$.pipe(map((list) => list.map((m) => normalizeMembership(m))));
  }

  listMine(): Observable<Membership[]> {
    const request$ = this.api.useMock
      ? this.db.list<Membership>(COLLECTION).pipe(map((all) => all.filter((m) => m.userId === this.auth.user()?.id)))
      : this.api.get<ApiResponse<Membership[]>>('memberships').pipe(map((res) => res.data));
    return request$.pipe(
      map((list) => list.map((m) => normalizeMembership(m)).sort((a, b) => b.startDate.localeCompare(a.startDate))),
    );
  }

  /** Mock backend: a paid non-daily booking becomes a membership. The real API does this server-side. */
  createFromBooking(booking: Booking): Observable<Membership | null> {
    if (!this.api.useMock || booking.planDuration === 'daily') {
      return of(null);
    }
    return this.getPlansByLibrary(booking.libraryId).pipe(
      switchMap((plans) => {
        const plan = plans.find((p) => p.id === booking.planId);
        const membership: Membership = {
          id: createId('mem'),
          userId: booking.userId,
          bookingId: booking.id,
          libraryId: booking.libraryId,
          libraryName: booking.libraryName,
          librarySlug: booking.librarySlug,
          libraryArea: booking.libraryArea,
          planId: booking.planId,
          planName: booking.planName,
          duration: booking.planDuration,
          seatType: plan?.seatType ?? 'standard',
          seatLabel: booking.seatLabel,
          slot: booking.slot,
          startDate: booking.startDate,
          endDate: booking.endDate,
          status: 'active',
          autoRenew: false,
          amountPaid: booking.price.total,
        };
        return this.db.save(COLLECTION, membership);
      }),
    );
  }

  setAutoRenew(membership: Membership, autoRenew: boolean): Observable<Membership> {
    if (membership.status !== 'active') {
      return throwError(() => createApiError(422, 'Only active memberships can be renewed automatically.'));
    }
    if (!this.api.useMock) {
      return this.api
        .patch<ApiResponse<Membership>>(`memberships/${membership.id}`, { auto_renew: autoRenew })
        .pipe(map((res) => res.data));
    }
    return this.db.save(COLLECTION, { ...membership, autoRenew });
  }

  /** Mock backend: cancels the membership tied to a cancelled booking. */
  cancelForBooking(bookingId: string): Observable<void> {
    if (!this.api.useMock) return of(undefined);
    return this.db.list<Membership>(COLLECTION).pipe(
      switchMap((all) => {
        const membership = all.find((m) => m.bookingId === bookingId);
        return membership ? this.db.save(COLLECTION, { ...membership, status: 'cancelled' as const }) : of(null);
      }),
      map(() => undefined),
    );
  }
}
