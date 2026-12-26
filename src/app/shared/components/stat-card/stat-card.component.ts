import { Component, computed, input } from '@angular/core';
import { StatMetric } from '../../../core/models';

@Component({
  selector: 'app-stat-card',
  standalone: false,
  templateUrl: './stat-card.component.html',
  styleUrl: './stat-card.component.scss',
})
export class StatCardComponent {
  readonly metric = input.required<StatMetric>();
  protected readonly trendUp = computed(() => (this.metric().trend ?? 0) >= 0);
}
