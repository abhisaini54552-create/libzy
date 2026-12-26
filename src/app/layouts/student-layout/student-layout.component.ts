import { Component, inject } from '@angular/core';
import { DASHBOARD_NAVIGATION } from '../../core/config/navigation.config';
import { LayoutService } from '../../core/services/layout.service';

/** Student area: bookings, memberships, study tools. */
@Component({
  selector: 'app-student-layout',
  standalone: false,
  templateUrl: './student-layout.component.html',
  styleUrl: './student-layout.component.scss',
})
export class StudentLayoutComponent {
  protected readonly layout = inject(LayoutService);
  protected readonly navigation = DASHBOARD_NAVIGATION.student;
  protected readonly subtitle = 'Student Portal';
}
