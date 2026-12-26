import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import { Observable } from 'rxjs';
import { AdminReport, AdminService } from '../../../core/services/admin.service';
import { Library, Review, User } from '../../../core/models';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';

type AdminView = 'libraries' | 'users' | 'reviews' | 'bookings' | 'payments' | 'reports';
interface AdminRow {
  id: string;
  primary: string;
  secondary: string;
  detail: string;
  status: string;
  date: string;
  data: Record<string, unknown>;
}

const TITLES: Record<AdminView, string> = {
  libraries: 'Library approval',
  users: 'User management',
  reviews: 'Review moderation',
  bookings: 'Bookings',
  payments: 'Payments',
  reports: 'Reports',
};

@Component({
  selector: 'app-admin-management',
  standalone: false,
  templateUrl: './admin-management.component.html',
  styleUrl: './admin-management.component.scss',
})
export class AdminManagementComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly view = signal<AdminView>('libraries');
  protected readonly title = computed(() => TITLES[this.view()]);
  protected readonly rows = signal<AdminRow[]>([]);
  protected readonly report = signal<AdminReport | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly query = signal('');
  protected readonly rejecting = signal<AdminRow | null>(null);
  protected readonly rejectReason = signal('');
  protected readonly filteredRows = computed(() => {
    const query = this.query().trim().toLowerCase();
    return query ? this.rows().filter((row) => `${row.primary} ${row.secondary} ${row.detail} ${row.status}`.toLowerCase().includes(query)) : this.rows();
  });

  constructor() {
    this.route.data.pipe(takeUntilDestroyed()).subscribe((data) => {
      this.view.set((data['view'] as AdminView) ?? 'libraries');
      this.load();
    });
  }

  load(): void {
    const view = this.view();
    this.loading.set(true);
    this.error.set(null);
    if (view === 'reports') {
      this.admin.getReports().pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe({
        next: (result) => this.report.set(result),
        error: (error: unknown) => this.error.set(errorMessage(error)),
      });
      return;
    }
    if (view === 'libraries') return this.loadItems(this.admin.listLibraries());
    if (view === 'users') return this.loadItems(this.admin.listUsers());
    if (view === 'reviews') return this.loadItems(this.admin.listReviews());
    if (view === 'bookings') return this.loadItems(this.admin.listBookings());
    return this.loadItems(this.admin.listPayments());
  }

  private loadItems<T>(request: Observable<T[]>): void {
    request.pipe(
      finalize(() => this.loading.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (items) => this.rows.set(items.map((item) => this.toRow(item as unknown as Record<string, unknown>))),
      error: (error: unknown) => this.error.set(errorMessage(error)),
    });
  }

  approve(row: AdminRow): void {
    this.admin.approveLibrary(row.data as unknown as Library).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.rows.update((rows) => rows.filter((item) => item.id !== row.id));
        this.toast.success('Library approved', `${row.primary} is now visible in search results.`);
      },
      error: (error: unknown) => this.toast.error('Could not approve library', errorMessage(error)),
    });
  }

  beginReject(row: AdminRow): void {
    this.rejecting.set(row);
    this.rejectReason.set('');
  }

  reject(): void {
    const row = this.rejecting();
    if (!row || !this.rejectReason().trim()) return;
    this.admin.rejectLibrary(row.data as unknown as Library, this.rejectReason().trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.rows.update((rows) => rows.filter((item) => item.id !== row.id));
        this.rejecting.set(null);
        this.toast.success('Library rejected', 'The listing was removed from the pending queue.');
      },
      error: (error: unknown) => this.toast.error('Could not reject library', errorMessage(error)),
    });
  }

  toggleUser(row: AdminRow): void {
    const user = row.data as unknown as User;
    const active = row.data['active'] !== false;
    this.admin.setUserActive(user, !active).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.rows.update((rows) => rows.map((item) => item.id === row.id ? this.toRow(updated as unknown as Record<string, unknown>) : item));
        this.toast.success(active ? 'Account suspended' : 'Account reactivated', row.primary);
      },
      error: (error: unknown) => this.toast.error('Could not update account', errorMessage(error)),
    });
  }

  setReviewStatus(row: AdminRow, status: 'published' | 'removed'): void {
    this.admin.setReviewStatus(row.data as unknown as Review, status).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.rows.update((rows) => rows.map((item) => item.id === row.id ? this.toRow(updated as unknown as Record<string, unknown>) : item));
        this.toast.success('Review updated', `Review set to ${status}.`);
      },
      error: (error: unknown) => this.toast.error('Could not update review', errorMessage(error)),
    });
  }

  private toRow(data: Record<string, unknown>): AdminRow {
    const view = this.view();
    const library = view === 'libraries';
    const user = view === 'users';
    const review = view === 'reviews';
    const booking = view === 'bookings';
    const payment = view === 'payments';
    const address = data['address'];
    const addressLabel = address && typeof address === 'object'
      ? ['line1', 'area', 'city']
          .map((key) => (address as Record<string, unknown>)[key])
          .filter((value): value is string => typeof value === 'string' && value.length > 0)
          .join(', ')
      : '';
    return {
      id: String(data['id'] ?? ''),
      primary: String(data[library ? 'name' : user ? 'name' : review ? 'title' : booking ? 'code' : payment ? 'description' : 'id'] ?? '—'),
      secondary: String(data[library ? 'ownerId' : user ? 'email' : review ? 'userName' : booking ? 'libraryName' : payment ? 'invoiceNumber' : ''] ?? '—'),
      detail: library ? addressLabel : String(data[user ? 'role' : review ? 'comment' : booking ? 'planName' : payment ? 'methodLabel' : ''] ?? ''),
      status: String(library ? (data['isVerified'] ? 'Approved' : 'Pending') : user ? (data['active'] === false ? 'Suspended' : data['role']) : review ? data['status'] : booking ? data['status'] : payment ? data['status'] : ''),
      date: String(data['createdAt'] ?? ''),
      data,
    };
  }
}
