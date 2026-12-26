import { Injectable, inject } from '@angular/core';
import { ToastService } from './toast.service';

/** Web Share API with clipboard fallback. */
@Injectable({ providedIn: 'root' })
export class ShareService {
  private readonly toast = inject(ToastService);

  async share(title: string, text: string, url: string = window.location.href): Promise<void> {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success('Link copied', 'Share it with your friends.');
    } catch {
      this.toast.error('Could not share', 'Copy the link from the address bar instead.');
    }
  }
}
