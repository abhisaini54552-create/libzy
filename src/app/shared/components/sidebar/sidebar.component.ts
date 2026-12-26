import { Component, inject, input } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { NavSection } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { LayoutService } from '../../../core/services/layout.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-sidebar',
  standalone: false,
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
  readonly sections = input.required<NavSection[]>();
  readonly subtitle = input('');

  protected readonly layout = inject(LayoutService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly appName = environment.appName;

  logout(): void {
    this.auth.logout();
    this.toast.info('Signed out', 'See you again soon.');
  }
}
