import { Injectable, signal } from '@angular/core';
import { ConfirmDialogConfig } from '../models';

export interface ConfirmRequest {
  config: Required<ConfirmDialogConfig>;
  resolve: (confirmed: boolean) => void;
}

/** Promise-based confirmation dialog: `if (await confirm.ask({...})) { ... }` */
@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  private readonly requestState = signal<ConfirmRequest | null>(null);
  readonly request = this.requestState.asReadonly();

  ask(config: ConfirmDialogConfig): Promise<boolean> {
    this.requestState()?.resolve(false);
    const danger = config.tone === 'danger';
    return new Promise<boolean>((resolve) => {
      this.requestState.set({
        config: {
          confirmText: danger ? 'Delete' : 'Confirm',
          cancelText: 'Cancel',
          tone: 'primary',
          icon: danger ? 'warning' : 'help',
          ...config,
        },
        resolve,
      });
    });
  }

  close(confirmed: boolean): void {
    const request = this.requestState();
    if (!request) {
      return;
    }
    this.requestState.set(null);
    request.resolve(confirmed);
  }
}
