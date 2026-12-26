import { Component, inject } from '@angular/core';
import { ToastType } from '../../../core/models';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: false,
  templateUrl: './toast-container.component.html',
  styleUrl: './toast-container.component.scss',
})
export class ToastContainerComponent {
  protected readonly toastService = inject(ToastService);
  protected readonly icons: Readonly<Record<ToastType, string>> = {
    success: 'check_circle',
    error: 'error',
    warning: 'warning',
    info: 'info',
  };
}
