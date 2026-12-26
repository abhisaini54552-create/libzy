import { Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { StorageService } from './storage.service';

const COLLAPSED_KEY = 'sidebar-collapsed';
const MOBILE_QUERY = '(max-width: 991.98px)';

/** Sidebar state for the dashboard layouts (drawer on mobile, collapsible on desktop). */
@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly storage = inject(StorageService);

  readonly sidebarOpen = signal(false);
  readonly sidebarCollapsed = signal(this.storage.get<boolean>(COLLAPSED_KEY) ?? false);

  constructor() {
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.closeSidebar());
  }

  toggleSidebar(): void {
    if (window.matchMedia(MOBILE_QUERY).matches) {
      this.sidebarOpen.update((open) => !open);
      return;
    }
    const collapsed = !this.sidebarCollapsed();
    this.sidebarCollapsed.set(collapsed);
    this.storage.set(COLLAPSED_KEY, collapsed);
  }

  closeSidebar(): void {
    this.sidebarOpen.set(false);
  }
}
