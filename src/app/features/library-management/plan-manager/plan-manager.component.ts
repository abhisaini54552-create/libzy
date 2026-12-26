import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { finalize, forkJoin, map } from 'rxjs';
import { MembershipPlan, PLAN_DURATION_LABEL, PlanDuration, SeatType } from '../../../core/models';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { LibraryService } from '../../../core/services/library.service';
import { MembershipService } from '../../../core/services/membership.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { trackRequestFrom } from '../../../core/utils/request-state';

const DURATION_DAYS: Readonly<Record<PlanDuration, number>> = { daily: 1, weekly: 7, monthly: 30, quarterly: 90, yearly: 365 };

/** Create, edit and delete a library's membership plans. Route `:id/plans`. */
@Component({
  selector: 'app-plan-manager',
  standalone: false,
  templateUrl: './plan-manager.component.html',
  styleUrl: './plan-manager.component.scss',
})
export class PlanManagerComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly libraries = inject(LibraryService);
  private readonly memberships = inject(MembershipService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  private readonly libraryId = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { requireSync: true });
  protected readonly data = trackRequestFrom(this.libraryId, (id) =>
    forkJoin({ library: this.libraries.getById(id), plans: this.memberships.getPlansByLibrary(id) }),
  );
  protected readonly plans = computed(() => this.data.data()?.plans ?? []);

  protected readonly durations = (Object.keys(DURATION_DAYS) as PlanDuration[]).map((value) => ({ value, label: PLAN_DURATION_LABEL[value] }));
  protected readonly durationLabel = PLAN_DURATION_LABEL;
  /** null = editor closed; '' = new plan; otherwise the id being edited. */
  protected readonly editing = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly busyId = signal<string | null>(null);

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(40)] }),
    duration: new FormControl<PlanDuration>('monthly', { nonNullable: true }),
    durationDays: new FormControl(30, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(400)] }),
    price: new FormControl(1500, { nonNullable: true, validators: [Validators.required, Validators.min(10), Validators.max(100000)] }),
    originalPrice: new FormControl<number | null>(null, { validators: [Validators.min(10)] }),
    seatType: new FormControl<SeatType>('standard', { nonNullable: true }),
    features: new FormControl('', { nonNullable: true }),
    popular: new FormControl(false, { nonNullable: true }),
  });

  constructor() {
    this.form.controls.duration.valueChanges.subscribe((d) => this.form.controls.durationDays.setValue(DURATION_DAYS[d]));
  }

  protected startNew(): void {
    this.form.reset({ name: '', duration: 'monthly', durationDays: 30, price: 1500, originalPrice: null, seatType: 'standard', features: '', popular: false });
    this.editing.set('');
  }

  protected edit(plan: MembershipPlan): void {
    this.form.reset({ ...plan, originalPrice: plan.originalPrice ?? null, features: plan.features.join('\n') }, { emitEvent: false });
    this.editing.set(plan.id);
  }

  protected cancel(): void {
    this.editing.set(null);
  }

  protected save(): void {
    const v = this.form.getRawValue();
    if (v.originalPrice !== null && v.originalPrice <= v.price) {
      this.form.controls.originalPrice.setErrors({ server: 'The original price must be higher than the plan price.' });
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const id = this.editing();
    this.saving.set(true);
    this.memberships
      .savePlan({
        ...(id ? { id } : {}),
        libraryId: this.libraryId(),
        name: v.name.trim(),
        duration: v.duration,
        durationDays: v.durationDays,
        price: v.price,
        ...(v.originalPrice ? { originalPrice: v.originalPrice } : {}),
        seatType: v.seatType,
        features: v.features.split('\n').map((f) => f.trim()).filter(Boolean).slice(0, 8),
        popular: v.popular,
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (plan) => {
          this.toast.success(id ? `${plan.name} was updated.` : `${plan.name} was added.`);
          this.editing.set(null);
          this.data.reload();
        },
        error: (err: unknown) => this.toast.error(errorMessage(err)),
      });
  }

  protected async remove(plan: MembershipPlan): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Delete the ${plan.name} plan?`,
      message: 'Students will no longer be able to buy it. Memberships already bought on this plan stay valid until they end.',
      confirmText: 'Delete plan',
      tone: 'danger',
      icon: 'delete',
    });
    if (!ok) return;
    this.busyId.set(plan.id);
    this.memberships.deletePlan(plan).pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.toast.success(`${plan.name} was deleted.`);
        if (this.editing() === plan.id) this.editing.set(null);
        this.data.reload();
      },
      error: (err: unknown) => this.toast.error(errorMessage(err)),
    });
  }
}
