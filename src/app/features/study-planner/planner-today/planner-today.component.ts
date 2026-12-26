import { Component, computed, inject } from '@angular/core';
import { todayKey } from '../../../core/utils/opening-hours';
import { goalProgress } from '../../../core/utils/study-scheduler';
import { PlannerStore } from '../planner.store';

@Component({
  selector: 'app-planner-today',
  standalone: false,
  templateUrl: './planner-today.component.html',
  styleUrl: './planner-today.component.scss',
})
export class PlannerTodayComponent {
  protected readonly store = inject(PlannerStore);

  constructor() {
    this.store.goToCurrentWeek();
  }

  protected readonly sessions = computed(() =>
    (this.store.week()?.sessions ?? []).filter((s) => s.date === this.store.today).sort((a, b) => a.start.localeCompare(b.start)),
  );
  protected readonly isRestDay = computed(() => {
    const rest = this.store.plan()?.settings.restDay;
    return !!rest && rest === todayKey();
  });
  protected readonly summary = computed(() => {
    const list = this.sessions();
    const done = list.filter((s) => s.done);
    const minutes = done.reduce((sum, s) => sum + s.minutes, 0);
    const planned = list.reduce((sum, s) => sum + s.minutes, 0);
    return {
      done: done.length,
      total: list.length,
      hours: Math.round((minutes / 60) * 10) / 10,
      plannedHours: Math.round((planned / 60) * 10) / 10,
      percent: list.length ? Math.round((done.length / list.length) * 100) : 0,
    };
  });
  /** The first unfinished session that hasn't ended yet. */
  protected readonly nextId = computed(() => {
    const now = new Date();
    const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return this.sessions().find((s) => !s.done && s.end > clock)?.id ?? null;
  });
  protected readonly weeklyGoals = computed(() => {
    const plan = this.store.plan();
    if (!plan) return [];
    return plan.goals
      .filter((g) => g.kind !== 'milestone')
      .map((g) => ({ goal: g, progress: goalProgress(g, this.store.week(), plan.subjects) }));
  });
}
