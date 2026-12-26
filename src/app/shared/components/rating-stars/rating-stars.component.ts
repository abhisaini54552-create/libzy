import { Component, computed, input } from '@angular/core';

type StarKind = 'full' | 'half' | 'empty';

@Component({
  selector: 'app-rating-stars',
  standalone: false,
  templateUrl: './rating-stars.component.html',
  styleUrl: './rating-stars.component.scss',
})
export class RatingStarsComponent {
  readonly rating = input.required<number>();
  readonly size = input<'sm' | 'md' | 'lg'>('md');

  protected readonly stars = computed<StarKind[]>(() => {
    const value = Math.round(this.rating() * 2) / 2;
    return [1, 2, 3, 4, 5].map((i) => (value >= i ? 'full' : value >= i - 0.5 ? 'half' : 'empty'));
  });
}
