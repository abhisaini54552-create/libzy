import { Component, input } from '@angular/core';

/** Friendly placeholder for empty lists and error states. Project action buttons as content. */
@Component({
  selector: 'app-empty-state',
  standalone: false,
  templateUrl: './empty-state.component.html',
  styleUrl: './empty-state.component.scss',
})
export class EmptyStateComponent {
  readonly icon = input('inbox');
  readonly title = input.required<string>();
  readonly message = input('');
  readonly tone = input<'neutral' | 'danger'>('neutral');
}
