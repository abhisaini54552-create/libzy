import { Component, computed, inject } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { PlannedSession } from '../../../core/models';
import { addDays, weekdayShort } from '../../../core/utils/date';
import { weekDates } from '../../../core/utils/study-scheduler';
import { PlannerStore } from '../planner.store';

interface DayColumn {
  date: string;
  label: string;
  isToday: boolean;
  sessions: PlannedSession[];
  doneHours: number;
}

const DONE_COLOR = '#14B8A6';
const PLANNED_COLOR = '#CBD5E1';
const toHours = (minutes: number): number => Math.round((minutes / 60) * 10) / 10;

@Component({
  selector: 'app-planner-week',
  standalone: false,
  templateUrl: './planner-week.component.html',
  styleUrl: './planner-week.component.scss',
})
export class PlannerWeekComponent {
  protected readonly store = inject(PlannerStore);

  protected readonly weekEnd = computed(() => addDays(this.store.weekStart(), 6));
  protected readonly isCurrent = computed(() => this.store.weekStart() === this.store.currentWeekStart);
  protected readonly isPast = computed(() => this.store.weekStart() < this.store.currentWeekStart);

  protected readonly days = computed<DayColumn[]>(() => {
    const sessions = this.store.week()?.sessions ?? [];
    return weekDates(this.store.weekStart()).map((date) => {
      const list = sessions.filter((s) => s.date === date).sort((a, b) => a.start.localeCompare(b.start));
      return {
        date,
        label: weekdayShort(date),
        isToday: date === this.store.today,
        sessions: list,
        doneHours: toHours(list.filter((s) => s.done).reduce((sum, s) => sum + s.minutes, 0)),
      };
    });
  });

  protected readonly totals = computed(() => {
    const sessions = this.store.week()?.sessions ?? [];
    const planned = sessions.reduce((sum, s) => sum + s.minutes, 0);
    const done = sessions.filter((s) => s.done).reduce((sum, s) => sum + s.minutes, 0);
    return { planned: toHours(planned), done: toHours(done), percent: planned ? Math.round((done / planned) * 100) : 0 };
  });

  /** Planned vs completed hours per subject for the selected week. */
  private readonly bySubject = computed(() => {
    const sessions = this.store.week()?.sessions ?? [];
    return (this.store.plan()?.subjects ?? [])
      .map((subject) => {
        const mine = sessions.filter((s) => s.subjectId === subject.id);
        return {
          name: subject.name,
          planned: toHours(mine.reduce((sum, s) => sum + s.minutes, 0)),
          done: toHours(mine.filter((s) => s.done).reduce((sum, s) => sum + s.minutes, 0)),
        };
      })
      .filter((row) => row.planned > 0);
  });

  protected readonly chart = computed<ChartConfiguration | null>(() => {
    const rows = this.bySubject();
    if (!rows.length) return null;
    return {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.name),
        datasets: [
          { label: 'Completed', data: rows.map((r) => r.done), backgroundColor: DONE_COLOR, borderRadius: 4, maxBarThickness: 18 },
          { label: 'Planned', data: rows.map((r) => r.planned), backgroundColor: PLANNED_COLOR, borderRadius: 4, maxBarThickness: 18 },
        ],
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } },
          tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.x} h` } },
        },
        scales: { x: { beginAtZero: true, grid: { color: '#E2E8F0' } }, y: { grid: { display: false } } },
      },
    };
  });
  protected readonly chartLabel = computed(() =>
    `Hours per subject this week: ${this.bySubject().map((r) => `${r.name} ${r.done} of ${r.planned} completed`).join('; ')}.`,
  );
  protected readonly chartHeight = computed(() => `${Math.max(180, this.bySubject().length * 44 + 60)}px`);
}
