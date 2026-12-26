import { Injectable, inject } from '@angular/core';
import { Observable, map, of } from 'rxjs';
import { ApiResponse, InsightReport, OwnerWorkspace } from '../../models';
import { generateInsights, summarizeInsights } from '../../utils/business-insights';
import { todayIso } from '../../utils/date';
import { ApiService } from '../api.service';
import { AI_CONNECTED } from '../ai/ai-status';

/**
 * Business insights for owners. With the AI service connected, Laravel
 * `POST /api/ai/insights` writes them; otherwise they come from the rules in
 * `business-insights.ts` and are labelled that way in the UI.
 */
@Injectable({ providedIn: 'root' })
export class BusinessInsightsService {
  private readonly api = inject(ApiService);
  readonly connected = AI_CONNECTED;

  report(ws: OwnerWorkspace, libraryId: string | 'all' = 'all', today = todayIso()): Observable<InsightReport> {
    if (this.connected) {
      return this.api
        .post<ApiResponse<InsightReport>>('ai/insights', { library_id: libraryId === 'all' ? null : libraryId })
        .pipe(map((res) => ({ ...res.data, source: 'ai' as const })));
    }
    return of({ insights: generateInsights(ws, today), summary: summarizeInsights(ws, today), source: 'rules' as const });
  }
}
