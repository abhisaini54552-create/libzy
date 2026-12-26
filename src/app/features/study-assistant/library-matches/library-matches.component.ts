import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup } from '@angular/forms';
import { finalize } from 'rxjs';
import { TARGET_EXAMS } from '../../../core/config/app.constants';
import { FACILITY_META, Facility, RecommendationPreferences, SLOT_META, TimeSlot } from '../../../core/models';
import { RecommendationService } from '../../../core/services/ai/recommendation.service';
import { GeolocationService } from '../../../core/services/geolocation.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { monthlyPriceFor, RECOMMENDATION_WEIGHTS } from '../../../core/utils/recommendation';
import { trackRequestFrom } from '../../../core/utils/request-state';

@Component({
  selector: 'app-library-matches',
  standalone: false,
  templateUrl: './library-matches.component.html',
  styleUrl: './library-matches.component.scss',
})
export class LibraryMatchesComponent {
  private readonly recommendations = inject(RecommendationService);
  protected readonly geo = inject(GeolocationService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly connected = this.recommendations.connected;
  protected readonly weights = RECOMMENDATION_WEIGHTS;
  protected readonly facilityOptions = Object.entries(FACILITY_META).map(([id, meta]) => ({ id: id as Facility, ...meta }));
  protected readonly slotOptions = Object.entries(SLOT_META).map(([value, meta]) => ({ value: value as TimeSlot, label: meta.label }));
  protected readonly exams = TARGET_EXAMS;
  protected readonly budgets: ReadonlyArray<{ value: number | null; label: string }> = [
    { value: 1000, label: 'Up to ₹1,000' },
    { value: 1500, label: 'Up to ₹1,500' },
    { value: 2000, label: 'Up to ₹2,000' },
    { value: 2500, label: 'Up to ₹2,500' },
    { value: null, label: 'No limit' },
  ];
  protected readonly distances: ReadonlyArray<{ value: number | null; label: string }> = [
    { value: 2, label: 'Within 2 km' },
    { value: 5, label: 'Within 5 km' },
    { value: 10, label: 'Within 10 km' },
    { value: null, label: 'Any distance' },
  ];
  protected readonly monthlyPrice = monthlyPriceFor;

  private readonly initial = this.recommendations.defaultPreferences();
  protected readonly form = new FormGroup({
    maxMonthlyBudget: new FormControl<number | null>(this.initial.maxMonthlyBudget),
    maxDistanceKm: new FormControl<number | null>(this.initial.maxDistanceKm),
    slot: new FormControl<TimeSlot>(this.initial.slot, { nonNullable: true }),
    needsQuiet: new FormControl(this.initial.needsQuiet, { nonNullable: true }),
    exam: new FormControl<string | null>(this.initial.exam),
  });
  protected readonly facilities = signal<Facility[]>(this.initial.facilities);

  /** The preferences the current results were computed for. */
  protected readonly applied = signal<RecommendationPreferences>(this.initial);
  protected readonly results = trackRequestFrom(this.applied, (prefs) => this.recommendations.recommend(prefs, this.geo.location()));
  protected readonly locating = signal(false);

  toggleFacility(id: Facility): void {
    this.facilities.update((list) => (list.includes(id) ? list.filter((f) => f !== id) : [...list, id]));
  }

  apply(): void {
    const v = this.form.getRawValue();
    const prefs: RecommendationPreferences = {
      maxMonthlyBudget: v.maxMonthlyBudget,
      maxDistanceKm: v.maxDistanceKm,
      slot: v.slot,
      needsQuiet: v.needsQuiet,
      exam: v.exam || null,
      facilities: this.facilities(),
    };
    this.recommendations.savePreferences(prefs);
    this.applied.set(prefs);
  }

  useMyLocation(): void {
    this.locating.set(true);
    this.geo
      .locate()
      .pipe(
        finalize(() => this.locating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toast.success('Location updated', 'Distances now use your current location.');
          this.applied.set({ ...this.applied() });
        },
        error: (err: unknown) => this.toast.error('Location unavailable', errorMessage(err)),
      });
  }

  /** Compares nullable select values (Angular's default uses ===, which fails for null options). */
  readonly sameValue = (a: unknown, b: unknown): boolean => a === b;
}
