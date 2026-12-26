import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouteConfigLoadEnd, RouteConfigLoadStart, Router } from '@angular/router';
import { LoaderService } from './core/services/loader.service';

@Component({
  selector: 'app-root',
  standalone: false,
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  private readonly loader = inject(LoaderService);
  private readonly loadingModule = signal(false);

  /** Progress bar for HTTP requests and lazy-loaded feature modules. */
  protected readonly busy = computed(() => this.loader.isLoading() || this.loadingModule());

  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof RouteConfigLoadStart) this.loadingModule.set(true);
        if (event instanceof RouteConfigLoadEnd) this.loadingModule.set(false);
      });
  }
}
