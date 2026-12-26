import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AppNotification, NOTIFICATION_ICON } from '../../../core/models';
import { NotificationService } from '../../../core/services/notification.service';
import { ToastService } from '../../../core/services/toast.service';
import { paginate } from '../../../core/utils/library-query';

type NotificationFilter = 'all' | 'unread';

const PER_PAGE = 10;

@Component({
  selector: 'app-notification-list',
  standalone: false,
  templateUrl: './notification-list.component.html',
  styleUrl: './notification-list.component.scss',
})
export class NotificationListComponent {
  protected readonly service = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly iconMeta = NOTIFICATION_ICON;
  protected readonly filter = signal<NotificationFilter>('all');
  protected readonly page = linkedSignal({ source: this.filter, computation: () => 1 });

  private readonly sorted = computed(() =>
    [...this.service.notifications()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
  private readonly filtered = computed(() =>
    this.filter() === 'unread' ? this.sorted().filter((n) => !n.read) : this.sorted(),
  );
  protected readonly current = computed(() => {
    const result = paginate(this.filtered(), this.page(), PER_PAGE);
    // After deleting the last item on a page, fall back to the previous page.
    if (!result.data.length && this.page() > 1) return paginate(this.filtered(), result.meta.lastPage, PER_PAGE);
    return result;
  });
  protected readonly total = computed(() => this.service.notifications().length);

  open(n: AppNotification): void {
    this.service.markRead(n.id);
    if (n.link) void this.router.navigateByUrl(n.link);
  }

  markAllRead(): void {
    if (!this.service.unreadCount()) return;
    this.service.markAllRead();
    this.toast.success('All caught up', 'Every notification is marked as read.');
  }

  remove(n: AppNotification, event: Event): void {
    event.stopPropagation();
    this.service.remove(n.id);
    this.toast.info('Notification deleted');
  }

  markRead(n: AppNotification, event: Event): void {
    event.stopPropagation();
    this.service.markRead(n.id);
  }
}
