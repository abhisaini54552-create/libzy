import { Component, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { GoalKind, StudyGoal } from '../../../core/models';
import { daysBetween, todayIso } from '../../../core/utils/date';
import { goalProgress } from '../../../core/utils/study-scheduler';
import { PlannerStore } from '../planner.store';

const KIND_META: Readonly<Record<GoalKind, { label: string; icon: string; hint: string }>> = {
  'weekly-hours': { label: 'Weekly study hours', icon: 'schedule', hint: 'Counts every completed session this week.' },
  'subject-hours': { label: 'Hours on one subject', icon: 'menu_book', hint: 'Counts completed sessions of the chosen subject this week.' },
  milestone: { label: 'Milestone', icon: 'flag', hint: 'A one-off task with a deadline, e.g. a mock test.' },
};

/** Fields required depend on the goal kind. */
function goalFieldsValidator(group: AbstractControl): ValidationErrors | null {
  const kind = group.get('kind')?.value as GoalKind;
  const target = Number(group.get('target')?.value);
  if (kind !== 'milestone' && (!target || target < 1 || target > 100)) return { target: true };
  if (kind === 'subject-hours' && !group.get('subjectId')?.value) return { subject: true };
  if (kind === 'milestone' && !group.get('deadline')?.value) return { deadline: true };
  return null;
}

@Component({
  selector: 'app-planner-goals',
  standalone: false,
  templateUrl: './planner-goals.component.html',
  styleUrl: './planner-goals.component.scss',
})
export class PlannerGoalsComponent {
  protected readonly store = inject(PlannerStore);
  protected readonly kindMeta = KIND_META;
  protected readonly kinds = Object.keys(KIND_META) as GoalKind[];
  protected readonly today = todayIso();

  protected readonly editingId = signal<string | null>(null);
  protected readonly form = new FormGroup(
    {
      title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
      kind: new FormControl<GoalKind>('weekly-hours', { nonNullable: true }),
      target: new FormControl<number | null>(25),
      subjectId: new FormControl('', { nonNullable: true }),
      deadline: new FormControl('', { nonNullable: true }),
    },
    { validators: goalFieldsValidator },
  );
  protected readonly kind = signal<GoalKind>('weekly-hours');
  protected readonly submitted = signal(false);

  protected readonly goals = computed(() => {
    const plan = this.store.plan();
    if (!plan) return [];
    return plan.goals.map((goal) => ({
      goal,
      progress: goalProgress(goal, this.store.plan()?.weeks[this.store.currentWeekStart], plan.subjects),
      subject: plan.subjects.find((s) => s.id === goal.subjectId),
      daysLeft: goal.deadline ? daysBetween(this.today, goal.deadline) : null,
    }));
  });

  onKindChange(): void {
    this.kind.set(this.form.controls.kind.value);
  }

  edit(goal: StudyGoal): void {
    this.editingId.set(goal.id);
    this.form.reset({
      title: goal.title,
      kind: goal.kind,
      target: goal.target ?? null,
      subjectId: goal.subjectId ?? '',
      deadline: goal.deadline ?? '',
    });
    this.kind.set(goal.kind);
    this.submitted.set(false);
  }

  cancel(): void {
    this.editingId.set(null);
    this.form.reset({ title: '', kind: 'weekly-hours', target: 25, subjectId: '', deadline: '' });
    this.kind.set('weekly-hours');
    this.submitted.set(false);
  }

  save(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const existing = this.store.plan()?.goals.find((g) => g.id === this.editingId());
    this.store.saveGoal({
      id: this.editingId() ?? undefined,
      title: v.title.trim(),
      kind: v.kind,
      target: v.kind === 'milestone' ? undefined : Number(v.target),
      subjectId: v.kind === 'subject-hours' ? v.subjectId : undefined,
      deadline: v.kind === 'milestone' ? v.deadline : undefined,
      done: v.kind === 'milestone' ? (existing?.done ?? false) : undefined,
    });
    this.cancel();
  }
}
