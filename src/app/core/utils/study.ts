import { StudyProgress } from '../models';
import { addDays, todayIso, weekdayShort } from './date';

export interface StudyDay {
  date: string;
  label: string;
  hours: number;
}

export interface StudySummary {
  last7Days: StudyDay[];
  weekTotal: number;
  weeklyGoal: number;
  goalPercent: number;
  /** Consecutive days with study time, ending today (or yesterday if today has none yet). */
  streak: number;
  averagePerDay: number;
  totalHours: number;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

export function summarizeStudy(progress: StudyProgress, today: string = todayIso()): StudySummary {
  const byDate = new Map<string, number>();
  for (const s of progress.sessions) byDate.set(s.date, (byDate.get(s.date) ?? 0) + s.hours);

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return { date, label: weekdayShort(date), hours: round1(byDate.get(date) ?? 0) };
  });
  const weekTotal = round1(last7Days.reduce((sum, d) => sum + d.hours, 0));

  let streak = 0;
  let cursor = (byDate.get(today) ?? 0) > 0 ? today : addDays(today, -1);
  while ((byDate.get(cursor) ?? 0) > 0) {
    streak++;
    cursor = addDays(cursor, -1);
  }

  const totalHours = round1([...byDate.values()].reduce((sum, h) => sum + h, 0));
  return {
    last7Days,
    weekTotal,
    weeklyGoal: progress.weeklyGoalHours,
    goalPercent: progress.weeklyGoalHours ? Math.min(100, Math.round((weekTotal / progress.weeklyGoalHours) * 100)) : 0,
    streak,
    averagePerDay: round1(weekTotal / 7),
    totalHours,
  };
}
