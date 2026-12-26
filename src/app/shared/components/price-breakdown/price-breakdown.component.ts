import { Component, input } from '@angular/core';
import { PriceBreakdown, SEAT_CATEGORY_META, SLOT_META, SeatCategory, TimeSlot } from '../../../core/models';

@Component({
  selector: 'app-price-breakdown',
  standalone: false,
  templateUrl: './price-breakdown.component.html',
  styleUrl: './price-breakdown.component.scss',
})
export class PriceBreakdownComponent {
  readonly price = input.required<PriceBreakdown>();
  readonly slot = input<TimeSlot>('full-day');
  readonly category = input<SeatCategory>('standard');

  protected readonly slotMeta = SLOT_META;
  protected readonly categoryMeta = SEAT_CATEGORY_META;
}
