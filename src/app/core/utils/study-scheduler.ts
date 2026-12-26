import { DayOfWeek, PlannedSession, PlannerSettings, StudyGoal, Subject, SUBJECT_PRIORITY_META, WeekPlan } from '../models';
import { addDays, parseIsoDate, toIsoDate } from './date';
import { todayKey } from './opening-hours';

/** Monday of the week containing `iso`. */
export function weekStartOf(iso: string): string {
  const date = parseIsoDate(iso);
  const offset = (date.getDay() + 6) % 7; // Mon = 0 … Sun = 6
  date.setDate(date.getDate() - offset);
  return toIsoDate(date);
}

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function toTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function dayOf(iso: string): DayOfWeek {
  return todayKey(parseIsoDate(iso));
}

/**
 * Blocks each subject gets this week. When subjects ask for more time than the
 * schedule has, every subject is scaled down and spare blocks go to higher priorities.
 */
export function allocateBlocks(subjects: readonly Subject[], capacity: number, blockMinutes: number): Map<string, number> {
  const wanted = new Map(subjects.map((s) => [s.id, Math.max(0, Math.round((s.weeklyHours * 60) / blockMinutes))]));
  const total = [...wanted.values()].reduce((a, b) => a + b, 0);
  if (total <= capacity) return wanted;

  const ratio = capacity / total;
  const allocated = new Map(subjects.map((s) => [s.id, Math.floor((wanted.get(s.id) ?? 0) * ratio)]));
  let spare = capacity - [...allocated.values()].reduce((a, b) => a + b, 0);
  const byPriority = [...subjects].sort(
    (a, b) => SUBJECT_PRIORITY_META[b.priority].weight - SUBJECT_PRIORITY_META[a.priority].weight,
  );
  while (spare > 0) {
    let gave = false;
    for (const s of byPriority) {
      if (spare === 0) break;
      if ((allocated.get(s.id) ?? 0) < (wanted.get(s.id) ?? 0)) {
        allocated.set(s.id, (allocated.get(s.id) ?? 0) + 1);
        spare--;
        gave = true;
      }
    }
    if (!gave) break;
  }
  return allocated;
}

/**
 * Deterministic weekly timetable: spreads each subject's blocks across study days,
 * avoids the same subject twice in a row, and favours high-priority subjects early in the day.
 */
export function generateWeekSessions(subjects: readonly Subject[], settings: PlannerSettings, weekStart: string): PlannedSession[] {
  const days = weekDates(weekStart).filter((d) => dayOf(d) !== settings.restDay);
  const perDay = Math.max(0, Math.floor((settings.dailyHours * 60) / settings.blockMinutes));
  if (!subjects.length || !days.length || !perDay) return [];

  const remaining = allocateBlocks(subjects, perDay * days.length, settings.blockMinutes);
  const maxPerDay = new Map(subjects.map((s) => [s.id, Math.max(1, Math.ceil((remaining.get(s.id) ?? 0) / days.length))]));
  const weight = (s: Subject): number => SUBJECT_PRIORITY_META[s.priority].weight;
  const sessions: PlannedSession[] = [];

  for (const date of days) {
    const usedToday = new Map<string, number>();
    let previous: string | null = null;
    let clock = toMinutes(settings.startTime);

    for (let slot = 0; slot < perDay; slot++) {
      const available = subjects.filter((s) => (remaining.get(s.id) ?? 0) > 0);
      if (!available.length) break;
      const fits = (s: Subject): boolean => (usedToday.get(s.id) ?? 0) < (maxPerDay.get(s.id) ?? 1);
      const pool =
        available.filter((s) => s.id !== previous && fits(s)).length > 0
          ? available.filter((s) => s.id !== previous && fits(s))
          : available.filter((s) => s.id !== previous).length > 0
            ? available.filter((s) => s.id !== previous)
            : available;
      const pick = [...pool].sort(
        (a, b) => (remaining.get(b.id) ?? 0) * weight(b) - (remaining.get(a.id) ?? 0) * weight(a) || weight(b) - weight(a),
      )[0];

      sessions.push({
        id: `${date}-${slot}`,
        subjectId: pick.id,
        date,
        start: toTime(clock),
        end: toTime(clock + settings.blockMinutes),
        minutes: settings.blockMinutes,
        done: false,
      });
      remaining.set(pick.id, (remaining.get(pick.id) ?? 0) - 1);
      usedToday.set(pick.id, (usedToday.get(pick.id) ?? 0) + 1);
      previous = pick.id;
      clock += settings.blockMinutes + settings.breakMinutes;
    }
  }
  return sessions;
}

export interface GoalProgress {
  current: number;
  target: number;
  percent: number;
  label: string;
}

const hours = (minutes: number): number => Math.round((minutes / 60) * 10) / 10;

/** Progress toward a goal from the sessions marked done in the given week. */
export function goalProgress(goal: StudyGoal, week: WeekPlan | undefined, subjects: readonly Subject[]): GoalProgress {
  const done = (week?.sessions ?? []).filter((s) => s.done);
  if (goal.kind === 'milestone') {
    return { current: goal.done ? 1 : 0, target: 1, percent: goal.done ? 100 : 0, label: goal.done ? 'Completed' : 'Not done yet' };
  }
  const minutes =
    goal.kind === 'subject-hours'
      ? done.filter((s) => s.subjectId === goal.subjectId).reduce((sum, s) => sum + s.minutes, 0)
      : done.reduce((sum, s) => sum + s.minutes, 0);
  const target = goal.target ?? 0;
  const current = hours(minutes);
  const subject = subjects.find((s) => s.id === goal.subjectId);
  return {
    current,
    target,
    percent: target ? Math.min(100, Math.round((current / target) * 100)) : 0,
    label: `${current} / ${target} h${subject ? ` of ${subject.name}` : ''} this week`,
  };
}

/**
 * Combines a rebuilt timetable with the old one: past days stay as they were, and any
 * session already marked done is kept, so logged study hours always match the ticks.
 */
export function mergeRebuiltWeek(previous: WeekPlan | undefined, rebuilt: WeekPlan, today: string): WeekPlan {
  if (!previous) return rebuilt;
  const keptPast = previous.sessions.filter((s) => s.date < today);
  const doneFromToday = previous.sessions.filter((s) => s.date >= today && s.done);
  const doneIds = new Set(doneFromToday.map((s) => s.id));
  const fresh = rebuilt.sessions.filter((s) => s.date >= today && !doneIds.has(s.id));
  const sessions = [...keptPast, ...doneFromToday, ...fresh].sort(
    (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
  );
  return { ...rebuilt, sessions };
}
