import { DayOfWeek } from './library.model';

export type SubjectPriority = 'high' | 'medium' | 'low';

export interface Subject {
  id: string;
  name: string;
  /** Hours to study this subject per week. */
  weeklyHours: number;
  priority: SubjectPriority;
  color: string;
}

export type GoalKind = 'weekly-hours' | 'subject-hours' | 'milestone';

export interface StudyGoal {
  id: string;
  title: string;
  kind: GoalKind;
  /** Hours for 'weekly-hours' and 'subject-hours' goals. */
  target?: number;
  subjectId?: string;
  /** ISO date for milestones. */
  deadline?: string;
  done?: boolean;
}

export interface PlannerSettings {
  dailyHours: number;
  /** "HH:mm" start of the first block each day. */
  startTime: string;
  restDay: DayOfWeek | null;
  blockMinutes: number;
  breakMinutes: number;
}

export interface PlannedSession {
  id: string;
  subjectId: string;
  date: string;
  start: string;
  end: string;
  minutes: number;
  done: boolean;
}

export interface WeekPlan {
  /** Monday of the week (ISO date). */
  weekStart: string;
  sessions: PlannedSession[];
  generatedBy: 'scheduler' | 'ai';
  generatedAt: string;
  notes?: string;
}

export interface StudyPlan {
  /** Same as the owner's user id: one plan per student. */
  id: string;
  userId: string;
  subjects: Subject[];
  goals: StudyGoal[];
  settings: PlannerSettings;
  weeks: Record<string, WeekPlan>;
  /** Last change to subjects or settings; timetables built before this may be out of date. */
  configChangedAt?: string;
}

export const SUBJECT_PRIORITY_META: Readonly<Record<SubjectPriority, { label: string; weight: number }>> = {
  high: { label: 'High', weight: 3 },
  medium: { label: 'Medium', weight: 2 },
  low: { label: 'Low', weight: 1 },
};

/** Distinguishable colours for subjects (all readable as text on white). */
export const SUBJECT_COLORS: readonly string[] = [
  '#2563EB',
  '#0D9488',
  '#9333EA',
  '#DB2777',
  '#EA580C',
  '#65A30D',
  '#0891B2',
  '#B45309',
];

export const DEFAULT_PLANNER_SETTINGS: Readonly<PlannerSettings> = {
  dailyHours: 6,
  startTime: '08:00',
  restDay: 'sun',
  blockMinutes: 60,
  breakMinutes: 10,
};
