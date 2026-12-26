import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
import { PlannerSettings, StudyGoal, StudyPlan, Subject, WeekPlan } from '../../core/models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { StudyPlannerService } from '../../core/services/study-planner.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/utils/api-error';
import { addDays, todayIso } from '../../core/utils/date';
import { createId } from '../../core/utils/id';
import { trackRequest } from '../../core/utils/request-state';
import { mergeRebuiltWeek, weekStartOf } from '../../core/utils/study-scheduler';

/** State for the planner pages; provided by PlannerShellComponent so its tabs share one plan. */
@Injectable()
export class PlannerStore {
  private readonly service = inject(StudyPlannerService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly aiConnected = this.service.aiConnected;
  readonly request = trackRequest(() => this.service.getMine());
  private readonly local = signal<StudyPlan | null>(null);
  readonly plan = computed(() => this.local() ?? this.request.data());

  readonly today = todayIso();
  readonly currentWeekStart = weekStartOf(this.today);
  readonly weekStart = signal(this.currentWeekStart);
  readonly week = computed<WeekPlan | undefined>(() => this.plan()?.weeks[this.weekStart()]);
  readonly saving = signal(false);
  readonly generating = signal(false);

  readonly subjectsById = computed(() => new Map((this.plan()?.subjects ?? []).map((s) => [s.id, s])));
  /** Subjects or settings changed after this week's timetable was built. */
  readonly weekOutdated = computed(() => {
    const plan = this.plan();
    const week = this.week();
    return !!plan?.configChangedAt && !!week && week.generatedAt < plan.configChangedAt && this.weekStart() >= this.currentWeekStart;
  });

  constructor() {
    // Build a timetable automatically for the current and future weeks.
    effect(() => {
      const plan = this.plan();
      const start = this.weekStart();
      if (plan && !plan.weeks[start] && start >= this.currentWeekStart && plan.subjects.length) {
        untracked(() => {
          if (!this.generating()) this.buildWeek(false);
        });
      }
    });
  }

  shiftWeek(weeks: number): void {
    this.weekStart.update((start) => addDays(start, weeks * 7));
  }

  goToCurrentWeek(): void {
    this.weekStart.set(this.currentWeekStart);
  }

  /** Builds (or rebuilds) the selected week, keeping past days and completed sessions. */
  async rebuildWeek(): Promise<void> {
    const week = this.week();
    if (week?.sessions.some((s) => !s.done && s.date >= this.today)) {
      const ok = await this.confirmDialog.ask({
        title: 'Rebuild this week?',
        message: 'Upcoming sessions from today onwards will be replaced using your current subjects and settings. Past days and completed sessions are kept.',
        confirmText: 'Rebuild',
        icon: 'autorenew',
      });
      if (!ok) return;
    }
    this.buildWeek(true);
  }

  toggleSession(sessionId: string): void {
    const plan = this.plan();
    if (!plan) return;
    const start = this.weekStart();
    this.local.set({
      ...plan,
      weeks: {
        ...plan.weeks,
        [start]: { ...plan.weeks[start], sessions: plan.weeks[start].sessions.map((s) => (s.id === sessionId ? { ...s, done: !s.done } : s)) },
      },
    });
    this.service
      .toggleSession(plan, start, sessionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => this.local.set(saved),
        error: (err: unknown) => {
          this.local.set(plan);
          this.toast.error('Could not update session', errorMessage(err));
        },
      });
  }

  saveSubject(subject: Omit<Subject, 'id'> & { id?: string }): void {
    this.mutate(
      (plan) => {
        const exists = plan.subjects.some((s) => s.id === subject.id);
        const full: Subject = { ...subject, id: subject.id ?? createId('sub') };
        return {
          ...plan,
          subjects: exists ? plan.subjects.map((s) => (s.id === full.id ? full : s)) : [...plan.subjects, full],
          configChangedAt: new Date().toISOString(),
        };
      },
      subject.id ? 'Subject updated' : 'Subject added',
    );
  }

  async removeSubject(subject: Subject): Promise<void> {
    const ok = await this.confirmDialog.ask({
      title: `Delete ${subject.name}?`,
      message: 'Its upcoming sessions are removed from your timetables. Completed sessions stay in your history.',
      confirmText: 'Delete subject',
      tone: 'danger',
      icon: 'delete',
    });
    if (!ok) return;
    this.mutate((plan) => {
      const weeks: Record<string, WeekPlan> = {};
      for (const [key, week] of Object.entries(plan.weeks)) {
        weeks[key] = { ...week, sessions: week.sessions.filter((s) => s.subjectId !== subject.id || s.done || s.date < this.today) };
      }
      return {
        ...plan,
        subjects: plan.subjects.filter((s) => s.id !== subject.id),
        goals: plan.goals.filter((g) => g.subjectId !== subject.id),
        weeks,
        configChangedAt: new Date().toISOString(),
      };
    }, 'Subject deleted');
  }

  saveSettings(settings: PlannerSettings): void {
    this.mutate((plan) => ({ ...plan, settings, configChangedAt: new Date().toISOString() }), 'Settings saved');
  }

  saveGoal(goal: Omit<StudyGoal, 'id'> & { id?: string }): void {
    this.mutate(
      (plan) => {
        const full: StudyGoal = { ...goal, id: goal.id ?? createId('goal') };
        const exists = plan.goals.some((g) => g.id === full.id);
        return { ...plan, goals: exists ? plan.goals.map((g) => (g.id === full.id ? full : g)) : [...plan.goals, full] };
      },
      goal.id ? 'Goal updated' : 'Goal added',
    );
  }

  toggleMilestone(goal: StudyGoal): void {
    this.mutate(
      (plan) => ({ ...plan, goals: plan.goals.map((g) => (g.id === goal.id ? { ...g, done: !g.done } : g)) }),
      goal.done ? undefined : 'Milestone completed. Well done!',
    );
  }

  async removeGoal(goal: StudyGoal): Promise<void> {
    const ok = await this.confirmDialog.ask({
      title: 'Delete this goal?',
      message: `"${goal.title}" will be removed.`,
      confirmText: 'Delete goal',
      tone: 'danger',
      icon: 'delete',
    });
    if (ok) this.mutate((plan) => ({ ...plan, goals: plan.goals.filter((g) => g.id !== goal.id) }), 'Goal deleted');
  }

  private buildWeek(announce: boolean): void {
    const plan = this.plan();
    if (!plan) return;
    const start = this.weekStart();
    this.generating.set(true);
    this.service
      .generateWeek(plan, start)
      .pipe(
        finalize(() => this.generating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (built) => {
          const latest = this.plan() ?? plan;
          const merged = mergeRebuiltWeek(latest.weeks[start], built, this.today);
          this.mutate(
            (p) => ({ ...p, weeks: { ...p.weeks, [start]: merged } }),
            announce ? 'Timetable rebuilt' : undefined,
          );
        },
        error: (err: unknown) => this.toast.error('Could not build the timetable', errorMessage(err)),
      });
  }

  /** Applies a change immediately, saves it, and rolls back if saving fails. */
  private mutate(change: (plan: StudyPlan) => StudyPlan, successMessage?: string): void {
    const before = this.plan();
    if (!before) return;
    const next = change(before);
    this.local.set(next);
    this.saving.set(true);
    this.persist(next)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          if (successMessage) this.toast.success(successMessage);
        },
        error: (err: unknown) => {
          this.local.set(before);
          this.toast.error('Could not save your plan', errorMessage(err));
        },
      });
  }

  private persist(plan: StudyPlan): Observable<StudyPlan> {
    return this.service.save(plan);
  }
}
