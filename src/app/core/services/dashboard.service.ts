import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiResponse, DashboardStatsResponse, StatMetric, UserRole } from '../models';
import { ApiService } from './api.service';

const STATS_ENDPOINT: Readonly<Record<UserRole, string>> = {
  student: 'students/me/stats',
  owner: 'owners/me/stats',
  admin: 'admin/stats',
};

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly api = inject(ApiService);

  getStats(role: UserRole): Observable<StatMetric[]> {
    if (this.api.useMock) {
      return this.api.mock<DashboardStatsResponse>('dashboard-stats').pipe(map((stats) => stats[role]));
    }
    return this.api.get<ApiResponse<StatMetric[]>>(STATS_ENDPOINT[role]).pipe(map((res) => res.data));
  }
}
