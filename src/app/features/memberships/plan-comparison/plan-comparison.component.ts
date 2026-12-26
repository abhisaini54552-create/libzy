import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { map, of } from 'rxjs';
import {
  DEFAULT_LIBRARY_QUERY,
  Library,
  MembershipPlan,
  PLAN_DURATION_LABEL,
  PlanDuration,
} from '../../../core/models';
import { GeolocationService } from '../../../core/services/geolocation.service';
import { LibraryService } from '../../../core/services/library.service';
import { MembershipService } from '../../../core/services/membership.service';
import { trackRequest, trackRequestFrom } from '../../../core/utils/request-state';

type DurationFilter = 'all' | 'monthly' | 'yearly';

const FILTER_DURATIONS: Readonly<Record<DurationFilter, readonly PlanDuration[]>> = {
  all: ['daily', 'weekly', 'monthly', 'quarterly', 'yearly'],
  monthly: ['monthly', 'quarterly'],
  yearly: ['yearly'],
};

const DAYS_PER_MONTH = 30;

export interface PlanColumn {
  plan: MembershipPlan;
  perMonth: number;
  perDay: number;
  /** Saving versus paying the cheapest standard monthly plan for the same period. */
  savingsPercent: number;
}

@Component({
  selector: 'app-plan-comparison',
  standalone: false,
  templateUrl: './plan-comparison.component.html',
  styleUrl: './plan-comparison.component.scss',
})
export class PlanComparisonComponent {
  private readonly libraryService = inject(LibraryService);
  private readonly membershipService = inject(MembershipService);
  private readonly geo = inject(GeolocationService);

  protected readonly durationLabel = PLAN_DURATION_LABEL;
  protected readonly filters: ReadonlyArray<{ value: DurationFilter; label: string }> = [
    { value: 'all', label: 'All plans' },
    { value: 'monthly', label: 'Monthly' },
    { value: 'yearly', label: 'Yearly' },
  ];

  protected readonly libraries = trackRequest(() =>
    this.libraryService
      .search({ ...DEFAULT_LIBRARY_QUERY, sort: 'rating', page: 1, perPage: 100 }, this.geo.location())
      .pipe(map((res) => res.data)),
  );
  protected readonly libraryId = linkedSignal<Library[] | null, string>({
    source: () => this.libraries.data(),
    computation: (list, previous) => previous?.value || list?.[0]?.id || '',
  });
  protected readonly library = computed(() => this.libraries.data()?.find((l) => l.id === this.libraryId()) ?? null);
  protected readonly filter = signal<DurationFilter>('all');

  protected readonly plans = trackRequestFrom(this.libraryId, (id) =>
    id ? this.membershipService.getPlansByLibrary(id) : of<MembershipPlan[]>([]),
  );

  protected readonly columns = computed<PlanColumn[]>(() => {
    const plans = this.plans.data() ?? [];
    const monthly = plans
      .filter((p) => p.duration === 'monthly' && p.seatType === 'standard')
      .reduce<MembershipPlan | null>((best, p) => (!best || p.price < best.price ? p : best), null);
    const monthlyPerDay = monthly ? monthly.price / monthly.durationDays : 0;
    const allowed = FILTER_DURATIONS[this.filter()];

    return plans
      .filter((p) => allowed.includes(p.duration))
      .sort((a, b) => a.durationDays - b.durationDays || a.price - b.price)
      .map((plan) => {
        const perDay = plan.price / plan.durationDays;
        const savings =
          monthlyPerDay && plan.durationDays > DAYS_PER_MONTH && plan.seatType === 'standard'
            ? Math.round((1 - perDay / monthlyPerDay) * 100)
            : 0;
        return {
          plan,
          perDay: Math.round(perDay),
          perMonth: Math.round(perDay * DAYS_PER_MONTH),
          savingsPercent: Math.max(0, savings),
        };
      });
  });

  /** Every feature offered by any visible plan, for the tick/cross rows. */
  protected readonly features = computed(() => {
    const all = new Set<string>();
    for (const c of this.columns()) c.plan.features.forEach((f) => all.add(f));
    return [...all];
  });

  onLibraryChange(event: Event): void {
    this.libraryId.set((event.target as HTMLSelectElement).value);
  }
}
