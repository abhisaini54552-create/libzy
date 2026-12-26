import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, Injectable, Injector, inject } from '@angular/core';
import { isApiError } from '../utils/api-error';
import { ToastService } from './toast.service';

const NOTIFY_THROTTLE_MS = 3000;

/** Centralised handler for uncaught errors. HTTP errors are already reported by the error interceptor. */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly injector = inject(Injector);
  private lastNotifiedAt = 0;

  handleError(error: unknown): void {
    console.error(error);

    if (error instanceof HttpErrorResponse || isApiError(error)) {
      return;
    }
    const now = Date.now();
    if (now - this.lastNotifiedAt < NOTIFY_THROTTLE_MS) {
      return;
    }
    this.lastNotifiedAt = now;

    const toast = this.injector.get(ToastService);
    const message = error instanceof Error ? error.message : '';
    if (/dynamically imported module|Loading chunk/i.test(message)) {
      toast.warning('A new version is available', 'Please refresh the page to continue.');
      return;
    }
    toast.error('Something went wrong', 'An unexpected error occurred. Please try again.');
  }
}
