import { Injectable, inject } from '@angular/core';
import { Observable, delay, forkJoin, map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, Booking, Library, PaginatedResponse, Payment, QueryParams, Review, User } from '../models';
import { ApiService } from './api.service';
import { MockDbService } from './mock-db.service';
import { StorageService } from './storage.service';

const REGISTERED_USERS_KEY = 'mock-registered-users';
const USER_OVERRIDES_KEY = 'mock-user-overrides';

type MockUser = User & { password?: string };

export interface AdminReport {
  libraryCount: number;
  pendingLibraries: number;
  userCount: number;
  bookingCount: number;
  paymentCount: number;
  grossRevenue: number;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly api = inject(ApiService);
  private readonly db = inject(MockDbService);
  private readonly storage = inject(StorageService);

  listLibraries(): Observable<Library[]> {
    if (!this.api.useMock) {
      return this.api.get<PaginatedResponse<Library> | ApiResponse<Library[]>>('admin/libraries', { params: { status: 'pending' } })
        .pipe(map((res) => res.data));
    }
    return this.db.list<Library>('libraries').pipe(map((items) => items.filter((item) => !item.isVerified && item.verificationStatus !== 'rejected')));
  }

  listAllLibraries(): Observable<Library[]> {
    if (!this.api.useMock) {
      return this.listAllPages<Library>('admin/libraries', { status: 'all' });
    }
    return this.db.list<Library>('libraries');
  }

  approveLibrary(library: Library): Observable<Library> {
    if (!this.api.useMock) {
      return this.api.patch<ApiResponse<Library>>(`admin/libraries/${library.id}/approve`, {}).pipe(map((res) => res.data));
    }
    return this.db.save('libraries', { ...library, isVerified: true, verificationStatus: 'approved', rejectionReason: undefined });
  }

  rejectLibrary(library: Library, reason: string): Observable<Library> {
    if (!this.api.useMock) {
      return this.api.patch<ApiResponse<Library>>(`admin/libraries/${library.id}/reject`, { reason }).pipe(map((res) => res.data));
    }
    return this.db.save('libraries', { ...library, isVerified: false, verificationStatus: 'rejected', rejectionReason: reason });
  }

  listUsers(): Observable<User[]> {
    if (!this.api.useMock) {
      return this.api.get<PaginatedResponse<User> | ApiResponse<User[]>>('admin/users').pipe(map((res) => res.data as User[]));
    }
    const overrides = this.storage.get<Record<string, Partial<MockUser>>>(USER_OVERRIDES_KEY) ?? {};
    const registered = this.storage.get<MockUser[]>(REGISTERED_USERS_KEY) ?? [];
    return this.api.mock<MockUser[]>('users').pipe(
      map((users) => [...users, ...registered].map(({ password: _password, ...user }) => ({
        ...user,
        ...overrides[user.id],
        active: overrides[user.id]?.active ?? user.active ?? true,
      }))),
    );
  }

  setUserActive(user: User, active: boolean): Observable<User> {
    if (!this.api.useMock) {
      return this.api.patch<ApiResponse<User>>(`admin/users/${user.id}`, { active }).pipe(map((res) => res.data));
    }
    const overrides = this.storage.get<Record<string, Partial<MockUser>>>(USER_OVERRIDES_KEY) ?? {};
    this.storage.set(USER_OVERRIDES_KEY, { ...overrides, [user.id]: { ...overrides[user.id], active } });
    return of({ ...user, active }).pipe(delay(environment.mockLatencyMs));
  }

  listReviews(): Observable<Review[]> {
    if (!this.api.useMock) {
      return this.api.get<PaginatedResponse<Review> | ApiResponse<Review[]>>('admin/reviews').pipe(map((res) => res.data as Review[]));
    }
    return this.db.list<Review>('reviews');
  }

  setReviewStatus(review: Review, status: Review['status']): Observable<Review> {
    if (!this.api.useMock) {
      return this.api.patch<ApiResponse<Review>>(`admin/reviews/${review.id}`, { status }).pipe(map((res) => res.data));
    }
    return this.db.save('reviews', { ...review, status });
  }

  listBookings(): Observable<Booking[]> {
    if (!this.api.useMock) {
      return this.api.get<PaginatedResponse<Booking> | ApiResponse<Booking[]>>('admin/bookings').pipe(map((res) => res.data as Booking[]));
    }
    return this.db.list<Booking>('bookings').pipe(map((items) => items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
  }

  listAllBookings(): Observable<Booking[]> {
    if (!this.api.useMock) {
      return this.listAllPages<Booking>('admin/bookings', {});
    }
    return this.db.list<Booking>('bookings').pipe(map((items) => items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
  }

  listPayments(): Observable<Payment[]> {
    if (!this.api.useMock) {
      return this.api.get<PaginatedResponse<Payment> | ApiResponse<Payment[]>>('admin/payments').pipe(map((res) => res.data as Payment[]));
    }
    return this.db.list<Payment>('payments').pipe(map((items) => items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
  }

  getReports(): Observable<AdminReport> {
    if (!this.api.useMock) {
      return this.api.get<ApiResponse<AdminReport>>('admin/reports').pipe(map((res) => res.data));
    }
    return this.listLibraries().pipe(
      switchMap((pending) => this.db.list<Library>('libraries').pipe(
        switchMap((libraries) => this.listUsers().pipe(
          switchMap((users) => this.listBookings().pipe(
            switchMap((bookings) => this.listPayments().pipe(
              map((payments) => ({
                libraryCount: libraries.length,
                pendingLibraries: pending.length,
                userCount: users.length,
                bookingCount: bookings.length,
                paymentCount: payments.length,
                grossRevenue: payments.filter((payment) => payment.status === 'success').reduce((sum, payment) => sum + payment.amount, 0),
              })),
            )),
          )),
        )),
      )),
    );
  }

  private listAllPages<T>(path: string, params: QueryParams): Observable<T[]> {
    const fetchPage = (page: number) =>
      this.api.get<PaginatedResponse<T>>(path, { params: { ...params, page, per_page: 100 } });

    return fetchPage(1).pipe(
      switchMap((first) => {
        const remainingPages = Array.from({ length: first.meta.lastPage - 1 }, (_, index) => fetchPage(index + 2));
        if (!remainingPages.length) return of(first.data);
        return forkJoin(remainingPages).pipe(map((pages) => [...first.data, ...pages.flatMap((page) => page.data)]));
      }),
    );
  }
}
