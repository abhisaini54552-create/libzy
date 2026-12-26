import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, forkJoin, map, of, tap } from 'rxjs';
import { ApiResponse, AppNotification } from '../models';
import { createId } from '../utils/id';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { MockDbService } from './mock-db.service';

const COLLECTION = 'notifications';

/** In-app notifications for the signed-in user. Maps to Laravel `/api/notifications`. */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly api = inject(ApiService);
  private readonly db = inject(MockDbService);
  private readonly auth = inject(AuthService);

  private readonly items = signal<AppNotification[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal<string | null>(null);

  readonly notifications = this.items.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly unreadCount = computed(() => this.items().filter((n) => !n.read).length);

  constructor() {
    effect(() => {
      const user = this.auth.user();
      untracked(() => (user ? this.load() : this.items.set([])));
    });
  }

  load(): void {
    const userId = this.auth.user()?.id;
    if (!userId) return;
    this.loadingState.set(true);
    this.errorState.set(null);
    const request$: Observable<AppNotification[]> = this.api.useMock
      ? this.db.list<AppNotification>(COLLECTION).pipe(map((all) => all.filter((n) => n.userId === userId)))
      : this.api.get<ApiResponse<AppNotification[]>>('notifications').pipe(map((res) => res.data));

    request$.subscribe({
      next: (list) => {
        this.items.set([...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        this.loadingState.set(false);
      },
      error: () => {
        this.errorState.set('Could not load notifications.');
        this.loadingState.set(false);
      },
    });
  }

  markRead(id: string): void {
    const target = this.items().find((n) => n.id === id);
    if (!target || target.read) return;
    const updated = { ...target, read: true };
    this.replace(updated);
    const request$: Observable<unknown> = this.api.useMock
      ? this.db.save(COLLECTION, updated)
      : this.api.patch<void>(`notifications/${id}/read`, {});
    request$.subscribe({ error: () => this.replace(target) });
  }

  markAllRead(): void {
    const unread = this.items().filter((n) => !n.read);
    if (!unread.length) return;
    this.items.update((list) => list.map((n) => ({ ...n, read: true })));
    const request$: Observable<unknown> = this.api.useMock
      ? forkJoin(unread.map((n) => this.db.save(COLLECTION, { ...n, read: true })))
      : this.api.post<void>('notifications/read-all', {});
    request$.subscribe({ error: () => this.load() });
  }

  remove(id: string): void {
    const previous = this.items();
    this.items.update((list) => list.filter((n) => n.id !== id));
    const request$ = this.api.useMock ? this.db.remove(COLLECTION, id) : this.api.delete<void>(`notifications/${id}`);
    request$.subscribe({ error: () => this.items.set(previous) });
  }

  /**
   * Adds a notification for the current user. With the real API the server creates
   * notifications itself, so this only refreshes the list.
   */
  push(notification: Pick<AppNotification, 'type' | 'title' | 'message' | 'link'>): Observable<void> {
    const userId = this.auth.user()?.id;
    if (!userId) return of(undefined);
    if (!this.api.useMock) {
      this.load();
      return of(undefined);
    }
    const record: AppNotification = {
      ...notification,
      id: createId('ntf'),
      userId,
      read: false,
      createdAt: new Date().toISOString(),
    };
    this.items.update((list) => [record, ...list]);
    return this.db.save(COLLECTION, record).pipe(
      tap({ error: () => this.items.update((list) => list.filter((n) => n.id !== record.id)) }),
      map(() => undefined),
    );
  }

  private replace(notification: AppNotification): void {
    this.items.update((list) => list.map((n) => (n.id === notification.id ? notification : n)));
  }
}
