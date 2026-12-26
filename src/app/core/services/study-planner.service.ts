import { Injectable, inject } from '@angular/core';
import { Observable, map, of, switchMap, throwError } from 'rxjs';
import { DEFAULT_STARTER_SUBJECTS, STARTER_SUBJECTS } from '../config/planner.config';
import {
  ApiResponse,
  DEFAULT_PLANNER_SETTINGS,
  StudyPlan,
  Subject,
  SUBJECT_COLORS,
  WeekPlan,
} from '../models';
import { createApiError } from '../utils/api-error';
import { resolveRelativeDates } from '../utils/date';
import { createId } from '../utils/id';
import { generateWeekSessions } from '../utils/study-scheduler';
import { AI_CONNECTED } from './ai/ai-status';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { MockDbService } from './mock-db.service';
import { StudyProgressService } from './study-progress.service';

const COLLECTION = 'study-plans';

/**
 * Study plan: subjects, goals and weekly timetables. Stored via Laravel
 * `GET/PUT /api/students/me/study-plan`; AI timetables via `POST /api/ai/study-planner`.
 */
@Injectable({ providedIn: 'root' })
export class StudyPlannerService {
  private readonly api = inject(ApiService);
  private readonly db = inject(MockDbService);
  private readonly auth = inject(AuthService);
  private readonly progress = inject(StudyProgressService);

  readonly aiConnected = AI_CONNECTED;

  getMine(): Observable<StudyPlan> {
    const user = this.auth.user();
    if (!user) return throwError(() => createApiError(401, 'Please sign in to use the study planner.'));
    if (!this.api.useMock) {
      return this.api.get<ApiResponse<StudyPlan>>('students/me/study-plan').pipe(map((res) => res.data));
    }
    return this.db.list<StudyPlan>(COLLECTION).pipe(
      map((all) => {
        const mine = all.find((p) => p.userId === user.id);
        return mine ? resolveRelativeDates(mine) : this.starterPlan(user.id, user.preferences?.targetExam);
      }),
    );
  }

  save(plan: StudyPlan): Observable<StudyPlan> {
    if (!this.api.useMock) {
      return this.api.put<ApiResponse<StudyPlan>>('students/me/study-plan', plan).pipe(map((res) => res.data));
    }
    return this.db.save(COLLECTION, plan);
  }

  /**
   * Builds the timetable for a week. Uses the AI service when connected, otherwise the
   * built-in scheduler (labelled as such in the UI). Completed sessions are not kept.
   */
  generateWeek(plan: StudyPlan, weekStart: string): Observable<WeekPlan> {
    if (this.aiConnected) {
      return this.api
        .post<ApiResponse<WeekPlan>>('ai/study-planner', {
          week_start: weekStart,
          subjects: plan.subjects,
          goals: plan.goals,
          settings: plan.settings,
        })
        .pipe(map((res) => ({ ...res.data, generatedBy: 'ai' as const })));
    }
    return of({
      weekStart,
      sessions: generateWeekSessions(plan.subjects, plan.settings, weekStart),
      generatedBy: 'scheduler' as const,
      generatedAt: new Date().toISOString(),
    });
  }

  /** Marks a session done or not done, and adds or removes its hours from study progress. */
  toggleSession(plan: StudyPlan, weekStart: string, sessionId: string): Observable<StudyPlan> {
    const week = plan.weeks[weekStart];
    const session = week?.sessions.find((s) => s.id === sessionId);
    if (!week || !session) return of(plan);
    const done = !session.done;
    const next: StudyPlan = {
      ...plan,
      weeks: {
        ...plan.weeks,
        [weekStart]: { ...week, sessions: week.sessions.map((s) => (s.id === sessionId ? { ...s, done } : s)) },
      },
    };
    const hours = (done ? 1 : -1) * (session.minutes / 60);
    return this.save(next).pipe(switchMap((saved) => this.progress.adjust(session.date, hours).pipe(map(() => saved))));
  }

  private starterPlan(userId: string, exam: string | undefined): StudyPlan {
    const names = (exam && STARTER_SUBJECTS[exam]) || DEFAULT_STARTER_SUBJECTS;
    const subjects: Subject[] = names.map((name, i) => ({
      id: createId('sub'),
      name,
      weeklyHours: 5,
      priority: i < 2 ? 'high' : 'medium',
      color: SUBJECT_COLORS[i % SUBJECT_COLORS.length],
    }));
    return {
      id: userId,
      userId,
      subjects,
      goals: [{ id: createId('goal'), title: 'Study 25 hours this week', kind: 'weekly-hours', target: 25 }],
      settings: { ...DEFAULT_PLANNER_SETTINGS },
      weeks: {},
    };
  }
}
