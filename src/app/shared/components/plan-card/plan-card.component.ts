import { Component, computed, input, output } from '@angular/core';
import { MembershipPlan, PLAN_DURATION_LABEL } from '../../../core/models';

@Component({
  selector: 'app-plan-card',
  standalone: false,
  templateUrl: './plan-card.component.html',
  styleUrl: './plan-card.component.scss',
})
export class PlanCardComponent {
  readonly plan = input.required<MembershipPlan>();
  readonly selected = input(false);
  readonly ctaLabel = input('Choose plan');
  readonly choose = output<MembershipPlan>();

  protected readonly per = computed(() => PLAN_DURATION_LABEL[this.plan().duration]);
  protected readonly savingsPercent = computed(() => {
    const { price, originalPrice } = this.plan();
    return originalPrice && originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
  });
}
