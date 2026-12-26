import { Component, inject } from '@angular/core';
import { DASHBOARD_NAVIGATION } from '../../core/config/navigation.config';
import { LayoutService } from '../../core/services/layout.service';

/** Library owner area: libraries, seats, students, revenue. */
@Component({
  selector: 'app-owner-layout',
  standalone: false,
  templateUrl: './owner-layout.component.html',
  styleUrl: './owner-layout.component.scss',
})
export class OwnerLayoutComponent {
  protected readonly layout = inject(LayoutService);
  protected readonly navigation = DASHBOARD_NAVIGATION.owner;
  protected readonly subtitle = 'Owner Workspace';
}
