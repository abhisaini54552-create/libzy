import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, switchMap } from 'rxjs';
import { ApiResponse, StudyProgress } from '../models';
import { resolveRelativeDates } from '../utils/date';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { MockDbService } from './mock-db.service';

const DEFAULT_WEEKLY_GOAL = 25;
const LOGS = 'study-logs';

/** Hours a student added in the app (e.g. completed planner sessions) for one day. */
interface StudyLog {
  id: string;
  userId: string;
  date: string;
  hours: number;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Study hours. Maps to Laravel `GET/POST /api/students/me/study-progress`. */
@Injectable({ providedIn: 'root' })
export class StudyProgressService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly db = inject(MockDbService);

  getMine(): Observable<StudyProgress> {
    const userId = this.auth.user()?.id ?? '';
    if (!this.api.useMock) {
      return this.api.get<ApiResponse<StudyProgress>>('students/me/study-progress').pipe(map((res) => res.data));
    }
    return forkJoin({
      seed: this.api.mock<StudyProgress[]>('study-progress'),
      logs: this.db.list<StudyLog>(LOGS),
    }).pipe(
      map(({ seed, logs }) => {
        const found = seed.find((p) => p.userId === userId);
        const base: StudyProgress = found
          ? resolveRelativeDates(found)
          : { userId, weeklyGoalHours: DEFAULT_WEEKLY_GOAL, sessions: [] };
        const extra = logs.filter((l) => l.userId === userId && l.hours > 0).map((l) => ({ date: l.date, hours: l.hours }));
        return { ...base, sessions: [...base.sessions, ...extra] };
      }),
    );
  }

  /** Adds (or with a negative value removes) study hours for a day. */
  adjust(date: string, hours: number): Observable<void> {
    if (!this.api.useMock) {
      return this.api.post<void>('students/me/study-progress', { date, hours });
    }
    const userId = this.auth.user()?.id ?? '';
    const id = `${userId}-${date}`;
    return this.db.list<StudyLog>(LOGS).pipe(
      switchMap((logs) => {
        const current = logs.find((l) => l.id === id)?.hours ?? 0;
        return this.db.save<StudyLog>(LOGS, { id, userId, date, hours: Math.max(0, round1(current + hours)) });
      }),
      map(() => undefined),
    );
  }
}
