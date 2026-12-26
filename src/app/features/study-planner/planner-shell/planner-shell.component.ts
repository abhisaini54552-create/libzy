import { Component, inject } from '@angular/core';
import { PlannerStore } from '../planner.store';

@Component({
  selector: 'app-planner-shell',
  standalone: false,
  templateUrl: './planner-shell.component.html',
  styleUrl: './planner-shell.component.scss',
  providers: [PlannerStore],
})
export class PlannerShellComponent {
  protected readonly store = inject(PlannerStore);
  protected readonly tabs = [
    { route: 'today', label: 'Today', icon: 'today' },
    { route: 'week', label: 'Week', icon: 'calendar_view_week' },
    { route: 'subjects', label: 'Subjects & settings', icon: 'menu_book' },
    { route: 'goals', label: 'Goals', icon: 'flag' },
  ] as const;
}
