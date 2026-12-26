import { Component, inject } from '@angular/core';
import { DASHBOARD_NAVIGATION } from '../../core/config/navigation.config';
import { LayoutService } from '../../core/services/layout.service';

/** Platform administration: users, verification, moderation. */
@Component({
  selector: 'app-admin-layout',
  standalone: false,
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.scss',
})
export class AdminLayoutComponent {
  protected readonly layout = inject(LayoutService);
  protected readonly navigation = DASHBOARD_NAVIGATION.admin;
  protected readonly subtitle = 'Admin Console';
}
