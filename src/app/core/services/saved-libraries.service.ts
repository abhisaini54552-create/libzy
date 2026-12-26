import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Library } from '../models';
import { ApiResponse } from '../models';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { StorageService } from './storage.service';
import { ToastService } from './toast.service';

/** Student "saved libraries" list, persisted per user (replace with /api/students/me/saved later). */
@Injectable({ providedIn: 'root' })
export class SavedLibrariesService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly storage = inject(StorageService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  private readonly ids = signal<string[]>([]);
  readonly savedIds = this.ids.asReadonly();
  readonly count = computed(() => this.ids().length);

  constructor() {
    effect(() => {
      const user = this.auth.user();
      if (!user) {
        this.ids.set([]);
      } else if (this.api.useMock) {
        this.ids.set(this.storage.get<string[]>(this.key(user.id)) ?? []);
      } else {
        this.api.get<ApiResponse<string[]>>('students/me/saved-libraries').subscribe({
          next: (res) => this.ids.set(res.data),
          error: () => this.toast.error('Could not load saved libraries', 'Please try again later.'),
        });
      }
    });
  }

  isSaved(libraryId: string): boolean {
    return this.ids().includes(libraryId);
  }

  toggle(library: Library): void {
    const user = this.auth.user();
    if (!user) {
      this.toast.info('Sign in to save libraries', 'Create a free student account to build your shortlist.');
      void this.router.navigate(['/auth/login']);
      return;
    }
    if (user.role !== 'student') {
      this.toast.warning('Students only', 'Saving libraries is available for student accounts.');
      return;
    }
    const saved = this.isSaved(library.id);
    const next = saved ? this.ids().filter((id) => id !== library.id) : [...this.ids(), library.id];
    const previous = this.ids();
    this.ids.set(next);
    const request$ = this.api.useMock
      ? (this.storage.set(this.key(user.id), next), null)
      : saved
        ? this.api.delete<void>(`students/me/saved-libraries/${encodeURIComponent(library.id)}`)
        : this.api.post<void>('students/me/saved-libraries', { library_id: library.id });
    if (!request$) {
      this.toast.success(saved ? 'Removed from saved' : 'Saved to your list', library.name);
      return;
    }
    request$.subscribe({
      next: () => this.toast.success(saved ? 'Removed from saved' : 'Saved to your list', library.name),
      error: () => {
        this.ids.set(previous);
        this.toast.error('Could not update saved libraries', 'Please try again.');
      },
    });
  }

  private key(userId: string): string {
    return `saved-libraries.${userId}`;
  }
}
