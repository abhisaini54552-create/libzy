import { Component, computed, DestroyRef, inject, input, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { Review, ReviewSort } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { ReviewService } from '../../../core/services/review.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { summarizeRatings } from '../../../core/utils/library-query';
import { trackRequestFrom } from '../../../core/utils/request-state';

const PAGE_SIZE = 4;

const SORTERS: Readonly<Record<ReviewSort, (a: Review, b: Review) => number>> = {
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  highest: (a, b) => b.rating - a.rating || b.createdAt.localeCompare(a.createdAt),
  lowest: (a, b) => a.rating - b.rating || b.createdAt.localeCompare(a.createdAt),
  helpful: (a, b) => b.helpfulCount - a.helpfulCount,
};

@Component({
  selector: 'app-library-reviews',
  standalone: false,
  templateUrl: './library-reviews.component.html',
  styleUrl: './library-reviews.component.scss',
})
export class LibraryReviewsComponent {
  readonly libraryId = input.required<string>();

  private readonly reviewService = inject(ReviewService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly sortOptions: ReadonlyArray<{ value: ReviewSort; label: string }> = [
    { value: 'newest', label: 'Newest first' },
    { value: 'helpful', label: 'Most helpful' },
    { value: 'highest', label: 'Highest rated' },
    { value: 'lowest', label: 'Lowest rated' },
  ];

  protected readonly reviews = trackRequestFrom(this.libraryId, (id) => this.reviewService.getByLibrary(id));
  protected readonly sort = signal<ReviewSort>('newest');
  protected readonly visible = linkedSignal({ source: this.libraryId, computation: () => PAGE_SIZE });
  protected readonly helpfulIds = signal<string[]>([]);
  protected readonly user = this.auth.user;
  protected readonly submitting = signal(false);
  protected readonly reviewError = signal<string | null>(null);
  protected readonly reviewForm = new FormGroup({
    rating: new FormControl(5, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(5)] }),
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    comment: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(20), Validators.maxLength(1200)] }),
  });

  protected readonly summary = computed(() => summarizeRatings(this.reviews.data() ?? []));
  private readonly sorted = computed(() => [...(this.reviews.data() ?? [])].sort(SORTERS[this.sort()]));
  protected readonly shown = computed(() => this.sorted().slice(0, this.visible()));
  protected readonly remaining = computed(() => this.sorted().length - this.shown().length);

  onSort(value: string): void {
    if (value in SORTERS) {
      this.sort.set(value as ReviewSort);
      this.visible.set(PAGE_SIZE);
    }
  }

  showMore(): void {
    this.visible.update((n) => n + PAGE_SIZE);
  }

  hasVoted(review: Review): boolean {
    return this.helpfulIds().includes(review.id);
  }

  markHelpful(review: Review): void {
    if (this.hasVoted(review)) return;
    this.reviewService.markHelpful(review.id).subscribe({
      next: () => {
        this.helpfulIds.update((ids) => [...ids, review.id]);
        this.toast.success('Thanks for your feedback');
      },
    });
  }

  submitReview(): void {
    if (this.reviewForm.invalid) {
      this.reviewForm.markAllAsTouched();
      return;
    }
    const { rating, title, comment } = this.reviewForm.getRawValue();
    this.submitting.set(true);
    this.reviewError.set(null);
    this.reviewService.createForLibrary(this.libraryId(), rating, title, comment).pipe(
      finalize(() => this.submitting.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.reviewForm.reset({ rating: 5, title: '', comment: '' });
        this.toast.success('Review submitted', 'Your review will appear after moderation.');
      },
      error: (error: unknown) => this.reviewError.set(errorMessage(error, 'Could not submit your review.')),
    });
  }
}
