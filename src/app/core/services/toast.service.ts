import { Injectable, signal } from '@angular/core';
import { Toast, ToastType } from '../models';

const MAX_VISIBLE = 4;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly toastsState = signal<Toast[]>([]);
  readonly toasts = this.toastsState.asReadonly();

  success(title: string, message?: string): number {
    return this.show('success', title, message);
  }

  error(title: string, message?: string): number {
    return this.show('error', title, message, 6000);
  }

  warning(title: string, message?: string): number {
    return this.show('warning', title, message);
  }

  info(title: string, message?: string): number {
    return this.show('info', title, message);
  }

  show(type: ToastType, title: string, message?: string, duration = 4500): number {
    const toast: Toast = { id: this.nextId++, type, title, message, duration };
    this.toastsState.update((list) => [...list.slice(-(MAX_VISIBLE - 1)), toast]);
    if (duration > 0) {
      setTimeout(() => this.dismiss(toast.id), duration);
    }
    return toast.id;
  }

  dismiss(id: number): void {
    this.toastsState.update((list) => list.filter((t) => t.id !== id));
  }
}
