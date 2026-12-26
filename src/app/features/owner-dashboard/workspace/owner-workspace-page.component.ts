import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, map, of, switchMap, finalize } from 'rxjs';
import { Booking, Payment, Review } from '../../../core/models';
import { OwnerWorkspaceService } from '../../../core/services/owner/owner-workspace.service';
import { ReviewService } from '../../../core/services/review.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';

type OwnerView = 'bookings' | 'earnings' | 'reviews';
interface OwnerRow {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  status: string;
  date: string;
  amount?: number;
  receiptAvailable?: boolean;
  review?: Review;
}

@Component({
  selector: 'app-owner-workspace-page',
  standalone: false,
  templateUrl: './owner-workspace-page.component.html',
  styleUrl: './owner-workspace-page.component.scss',
})
export class OwnerWorkspacePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly workspace = inject(OwnerWorkspaceService);
  private readonly reviews = inject(ReviewService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly view = signal<OwnerView>('bookings');
  protected readonly rows = signal<OwnerRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly replyDrafts = signal<Record<string, string>>({});
  protected readonly savingReply = signal<string | null>(null);
  protected readonly successfulTotal = signal(0);
  protected readonly refundedTotal = signal(0);
  protected readonly pageTitle = signal('Bookings');

  constructor() {
    this.route.data.pipe(takeUntilDestroyed()).subscribe((data) => {
      const view = (data['view'] as OwnerView) ?? 'bookings';
      this.view.set(view);
      this.pageTitle.set(view === 'earnings' ? 'Payments & earnings' : view === 'reviews' ? 'Reviews' : 'Bookings');
      this.load();
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.workspace.load().pipe(
      switchMap((data) => {
        if (this.view() === 'bookings') {
          return of(data.bookings.map((item) => this.bookingRow(item)));
        }
        if (this.view() === 'earnings') {
          this.successfulTotal.set(data.payments.filter((item) => item.status === 'success').reduce((sum, item) => sum + item.amount, 0));
          this.refundedTotal.set(data.payments.filter((item) => item.status === 'refunded').reduce((sum, item) => sum + item.amount, 0));
          return of(data.payments.map((item) => this.paymentRow(item)));
        }
        if (!data.libraries.length) return of([]);
        return forkJoin(data.libraries.map((library) => this.reviews.getByLibrary(library.id).pipe(
          map((items) => items.map((review) => ({ ...this.reviewRow(review), detail: `${library.name} · ${review.comment}`, review }))),
        ))).pipe(map((groups) => groups.flat()));
      }),
      finalize(() => this.loading.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (rows) => this.rows.set(rows),
      error: (error: unknown) => this.error.set(errorMessage(error)),
    });
  }

  setReply(id: string, value: string): void {
    this.replyDrafts.update((drafts) => ({ ...drafts, [id]: value }));
  }

  reply(row: OwnerRow): void {
    const review = row.review;
    const message = this.replyDrafts()[row.id]?.trim();
    if (!review || !message) return;
    this.savingReply.set(row.id);
    this.reviews.reply(review, message).pipe(
      finalize(() => this.savingReply.set(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (updated) => {
        this.rows.update((rows) => rows.map((item) => item.id === row.id ? { ...item, review: updated } : item));
        this.setReply(row.id, '');
        this.toast.success('Reply published');
      },
      error: (error: unknown) => this.toast.error('Could not publish reply', errorMessage(error)),
    });
  }

  private bookingRow(item: Booking): OwnerRow {
    return {
      id: item.id,
      title: item.code,
      subtitle: item.libraryName,
      detail: `${item.planName} · Seat ${item.seatLabel} · ${item.slot}`,
      status: item.status,
      date: item.startDate,
      amount: item.price.total,
    };
  }

  private paymentRow(item: Payment): OwnerRow {
    return {
      id: item.id,
      title: item.invoiceNumber ?? item.description,
      subtitle: item.description,
      detail: `${item.methodLabel} · ${item.gatewayRef}`,
      status: item.status,
      date: item.createdAt,
      amount: item.amount,
      receiptAvailable: !!item.invoiceNumber && (item.status === 'success' || item.status === 'refunded'),
    };
  }

  private reviewRow(review: Review): OwnerRow {
    return {
      id: review.id,
      title: review.title,
      subtitle: `${review.userName} · ${review.rating}/5`,
      detail: review.comment,
      status: review.status,
      date: review.createdAt,
      review,
    };
  }
}
