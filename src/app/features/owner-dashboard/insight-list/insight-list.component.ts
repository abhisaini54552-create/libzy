import { Component, input } from '@angular/core';
import { BusinessInsight } from '../../../core/models';

/** Renders business insights as a list of tinted rows. */
@Component({
  selector: 'app-insight-list',
  standalone: false,
  templateUrl: './insight-list.component.html',
  styleUrl: './insight-list.component.scss',
})
export class InsightListComponent {
  readonly insights = input.required<readonly BusinessInsight[]>();
}
