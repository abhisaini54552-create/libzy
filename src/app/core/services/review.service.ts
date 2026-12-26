import { Injectable, inject } from '@angular/core';
import { Observable, map, of, switchMap, throwError } from 'rxjs';
import { ApiResponse, Review, Testimonial } from '../models';
import { createApiError } from '../utils/api-error';
import { createId } from '../utils/id';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { MockDbService } from './mock-db.service';
import { LibraryService } from './library.service';

/** Library reviews and homepage testimonials. Maps to Laravel `/api/reviews`. */
@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly db = inject(MockDbService);
  private readonly libraries = inject(LibraryService);

  getByLibrary(libraryId: string): Observable<Review[]> {
    if (this.api.useMock) {
      return this.db
        .list<Review>('reviews')
        .pipe(map((reviews) => reviews.filter((review) => review.libraryId === libraryId && review.status === 'published')));
    }
    return this.api.get<ApiResponse<Review[]>>(`libraries/${libraryId}/reviews`).pipe(map((res) => res.data));
  }

  markHelpful(reviewId: string): Observable<void> {
    if (this.api.useMock) return of(undefined);
    return this.api.post<void>(`reviews/${reviewId}/helpful`, {});
  }

  createForLibrary(libraryId: string, rating: number, title: string, comment: string): Observable<Review> {
    if (!this.api.useMock) {
      return this.api.post<ApiResponse<Review>>(`libraries/${libraryId}/reviews`, { rating, title, comment }).pipe(map((res) => res.data));
    }
    const user = this.auth.user();
    if (!user || user.role !== 'student') return throwError(() => createApiError(403, 'Only students can write library reviews.'));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || title.trim().length < 2 || comment.trim().length < 20) {
      return throwError(() => createApiError(422, 'Enter a rating, a short title, and a review of at least 20 characters.'));
    }
    return this.db.list<Review>('reviews').pipe(
      switchMap((reviews) => {
        if (reviews.some((review) => review.libraryId === libraryId && review.userId === user.id && review.status !== 'removed')) {
          return throwError(() => createApiError(422, 'You have already reviewed this library.'));
        }
        return this.db.save('reviews', {
          id: createId('rev'),
          libraryId,
          userId: user.id,
          userName: user.name,
          rating,
          title: title.trim(),
          comment: comment.trim(),
          createdAt: new Date().toISOString(),
          helpfulCount: 0,
          status: 'pending' as const,
        });
      }),
    );
  }

  reply(review: Review, message: string): Observable<Review> {
    if (!this.api.useMock) {
      return this.api.post<ApiResponse<Review>>(`reviews/${review.id}/reply`, { message }).pipe(map((res) => res.data));
    }
    const user = this.auth.user();
    if (!user || user.role !== 'owner') return throwError(() => createApiError(403, 'Only library owners can reply to reviews.'));
    if (!message.trim()) return throwError(() => createApiError(422, 'Enter a reply before publishing.'));
    return this.libraries.getById(review.libraryId).pipe(
      switchMap((library) => {
        if (library.ownerId !== user.id) return throwError(() => createApiError(403, 'You can only reply to reviews for your own libraries.'));
        return this.db.save('reviews', {
          ...review,
          ownerReply: { message: message.trim(), createdAt: new Date().toISOString() },
        });
      }),
    );
  }

  getTestimonials(): Observable<Testimonial[]> {
    if (this.api.useMock) return this.api.mock<Testimonial[]>('testimonials');
    return this.api.get<ApiResponse<Testimonial[]>>('reviews/testimonials').pipe(map((res) => res.data));
  }
}
