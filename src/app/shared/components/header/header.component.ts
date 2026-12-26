import { Component, computed, inject, input, signal } from '@angular/core';
import { IsActiveMatchOptions } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { PUBLIC_NAVIGATION } from '../../../core/config/navigation.config';
import { ROLE_LABEL } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { LayoutService } from '../../../core/services/layout.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ToastService } from '../../../core/services/toast.service';

export type HeaderVariant = 'public' | 'dashboard';

@Component({
  selector: 'app-header',
  standalone: false,
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent {
  readonly variant = input<HeaderVariant>('public');

  protected readonly auth = inject(AuthService);
  protected readonly layout = inject(LayoutService);
  protected readonly notifications = inject(NotificationService);
  private readonly toast = inject(ToastService);

  protected readonly appName = environment.appName;
  protected readonly publicLinks = PUBLIC_NAVIGATION;
  protected readonly exactMatch: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'subset',
    fragment: 'exact',
    matrixParams: 'ignored',
  };

  protected readonly mobileMenuOpen = signal(false);
  protected readonly userMenuOpen = signal(false);
  protected readonly roleLabel = computed(() => {
    const role = this.auth.role();
    return role ? ROLE_LABEL[role] : '';
  });

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  toggleUserMenu(): void {
    this.userMenuOpen.update((open) => !open);
  }

  closeMenus(): void {
    this.mobileMenuOpen.set(false);
    this.userMenuOpen.set(false);
  }

  logout(): void {
    this.closeMenus();
    this.auth.logout();
    this.toast.info('Signed out', 'See you again soon.');
  }
}
