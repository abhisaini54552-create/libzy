import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  ApiResponse,
  DEFAULT_LIBRARY_QUERY,
  GeoLocation,
  Library,
  RecommendationPreferences,
  RecommendationResult,
} from '../../models';
import { rankLibraries } from '../../utils/recommendation';
import { ApiService } from '../api.service';
import { AuthService } from '../auth.service';
import { LibraryService } from '../library.service';
import { StorageService } from '../storage.service';
import { AI_CONNECTED } from './ai-status';

interface AiRecommendationResponse {
  items: Array<{ library: Library; score: number; reasons: string[]; trade_offs?: string[] }>;
  summary?: string;
}

const RESULT_LIMIT = 6;

/**
 * Library recommendations. Uses Laravel `GET /api/ai/recommendations` when the AI
 * service is connected; otherwise ranks libraries with transparent rules in the app.
 */
@Injectable({ providedIn: 'root' })
export class RecommendationService {
  private readonly api = inject(ApiService);
  private readonly libraries = inject(LibraryService);
  private readonly auth = inject(AuthService);
  private readonly storage = inject(StorageService);

  readonly connected = AI_CONNECTED;

  defaultPreferences(): RecommendationPreferences {
    const user = this.auth.user();
    const saved = user ? this.storage.get<RecommendationPreferences>(this.key(user.id)) : null;
    return (
      saved ?? {
        maxMonthlyBudget: 2000,
        maxDistanceKm: 5,
        facilities: ['ac', 'wifi'],
        slot: user?.preferences?.preferredSlot ?? 'full-day',
        needsQuiet: true,
        exam: user?.preferences?.targetExam ?? null,
      }
    );
  }

  savePreferences(prefs: RecommendationPreferences): void {
    const user = this.auth.user();
    if (user) this.storage.set(this.key(user.id), prefs);
  }

  recommend(prefs: RecommendationPreferences, origin: GeoLocation): Observable<RecommendationResult> {
    if (this.connected) {
      return this.api
        .get<ApiResponse<AiRecommendationResponse>>('ai/recommendations', {
          params: {
            max_budget: prefs.maxMonthlyBudget ?? '',
            max_distance_km: prefs.maxDistanceKm ?? '',
            facilities: prefs.facilities,
            slot: prefs.slot,
            needs_quiet: prefs.needsQuiet,
            exam: prefs.exam ?? '',
            lat: origin.lat,
            lng: origin.lng,
          },
        })
        .pipe(
          map((res) => ({
            rankedBy: 'ai' as const,
            summary: res.data.summary,
            items: res.data.items.map((i) => ({ library: i.library, score: i.score, reasons: i.reasons, tradeOffs: i.trade_offs ?? [] })),
          })),
        );
    }

    return this.libraries
      .search({ ...DEFAULT_LIBRARY_QUERY, page: 1, perPage: 100 }, origin)
      .pipe(map((res) => ({ rankedBy: 'rules' as const, items: rankLibraries(res.data, prefs).slice(0, RESULT_LIMIT) })));
  }

  private key(userId: string): string {
    return `recommendation-prefs.${userId}`;
  }
}
