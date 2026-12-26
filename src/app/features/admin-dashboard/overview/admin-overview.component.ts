import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { DashboardService } from '../../../core/services/dashboard.service';
import { trackRequest } from '../../../core/utils/request-state';

@Component({
  selector: 'app-admin-overview',
  standalone: false,
  templateUrl: './admin-overview.component.html',
  styleUrl: './admin-overview.component.scss',
})
export class AdminOverviewComponent {
  private readonly dashboard = inject(DashboardService);
  private readonly auth = inject(AuthService);

  protected readonly greeting = computed(() => `Welcome back, ${this.auth.user()?.name.split(' ')[0] ?? 'there'}`);
  protected readonly stats = trackRequest(() => this.dashboard.getStats('admin'));
}
