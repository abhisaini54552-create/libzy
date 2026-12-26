import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, of, switchMap, throwError } from 'rxjs';
import {
  ApiResponse,
  AreaSummary,
  GeoLocation,
  Library,
  LibraryDraft,
  LibraryQuery,
  PaginatedResponse,
  QueryParams,
} from '../models';
import { createApiError } from '../utils/api-error';
import { createId } from '../utils/id';
import { imageFileError, resizeImage } from '../utils/image';
import { applyLibraryQuery, summarizeAreas, withDistance } from '../utils/library-query';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { MockDbService } from './mock-db.service';

const COLLECTION = 'libraries';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/**
 * Library catalogue. Maps to Laravel `GET /api/libraries` (+ `/{slug}`, `/areas`) for the
 * public site and `/api/owners/me/libraries` for owners managing their listings.
 * Unverified listings are hidden from public lists until an admin approves them.
 */
@Injectable({ providedIn: 'root' })
export class LibraryService {
  private readonly api = inject(ApiService);
  private readonly db = inject(MockDbService);
  private readonly auth = inject(AuthService);

  search(query: LibraryQuery, origin: GeoLocation): Observable<PaginatedResponse<Library>> {
    if (this.api.useMock) {
      return this.listed().pipe(map((libs) => applyLibraryQuery(libs, query, origin)));
    }
    return this.api.get<PaginatedResponse<Library>>('libraries', { params: this.toApiParams(query, origin) });
  }

  getBySlug(slug: string, origin: GeoLocation): Observable<Library> {
    if (this.api.useMock) {
      return this.all().pipe(
        map((libs) => {
          const match = withDistance(libs, origin).find((lib) => lib.slug === slug);
          if (!match) {
            throw createApiError(404, 'We could not find that library.');
          }
          return match;
        }),
      );
    }
    return this.api
      .get<ApiResponse<Library>>(`libraries/${encodeURIComponent(slug)}`, { params: { lat: origin.lat, lng: origin.lng } })
      .pipe(map((res) => res.data));
  }

  getById(id: string): Observable<Library> {
    if (this.api.useMock) {
      return this.all().pipe(
        map((libs) => {
          const match = libs.find((lib) => lib.id === id);
          if (!match) {
            throw createApiError(404, 'We could not find that library.');
          }
          return match;
        }),
      );
    }
    return this.api.get<ApiResponse<Library>>(`libraries/id/${encodeURIComponent(id)}`).pipe(map((res) => res.data));
  }

  getByIds(ids: readonly string[], origin: GeoLocation): Observable<Library[]> {
    if (this.api.useMock) {
      return this.all().pipe(map((libs) => withDistance(libs.filter((lib) => ids.includes(lib.id)), origin)));
    }
    return this.api
      .get<ApiResponse<Library[]>>('libraries', { params: { ids: ids.join(','), lat: origin.lat, lng: origin.lng } })
      .pipe(map((res) => res.data));
  }

  getFeatured(origin: GeoLocation, limit = 4): Observable<Library[]> {
    if (this.api.useMock) {
      return this.listed().pipe(map((libs) => withDistance(libs.filter((l) => l.isFeatured), origin).slice(0, limit)));
    }
    return this.api
      .get<PaginatedResponse<Library>>('libraries', { params: { featured: true, per_page: limit, lat: origin.lat, lng: origin.lng } })
      .pipe(map((res) => res.data));
  }

  getNearby(origin: GeoLocation, limit = 4, excludeId?: string): Observable<Library[]> {
    if (this.api.useMock) {
      return this.listed().pipe(
        map((libs) =>
          withDistance(libs, origin)
            .filter((l) => l.id !== excludeId)
            .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
            .slice(0, limit),
        ),
      );
    }
    const params: QueryParams = { sort: 'distance', per_page: limit, lat: origin.lat, lng: origin.lng };
    if (excludeId) params['exclude'] = excludeId;
    return this.api.get<PaginatedResponse<Library>>('libraries', { params }).pipe(map((res) => res.data));
  }

  getAreas(): Observable<AreaSummary[]> {
    if (this.api.useMock) {
      return this.listed().pipe(map(summarizeAreas));
    }
    return this.api.get<ApiResponse<AreaSummary[]>>('libraries/areas').pipe(map((res) => res.data));
  }

  // ---- Owner listings --------------------------------------------------------

  /** Libraries owned by the signed-in owner, including ones awaiting verification. */
  listMine(): Observable<Library[]> {
    if (!this.api.useMock) {
      return this.api.get<ApiResponse<Library[]>>('owners/me/libraries').pipe(map((res) => res.data));
    }
    const ownerId = this.auth.user()?.id;
    return this.all().pipe(map((libs) => libs.filter((l) => l.ownerId === ownerId).sort((a, b) => a.name.localeCompare(b.name))));
  }

  /** New listings start unverified; an admin reviews them before they appear publicly. */
  create(draft: LibraryDraft): Observable<Library> {
    if (!this.api.useMock) {
      return this.api.post<ApiResponse<Library>>('owners/me/libraries', draft).pipe(map((res) => res.data));
    }
    const ownerId = this.auth.user()?.id;
    if (!ownerId) return throwError(() => createApiError(401, 'Please sign in to add a library.'));
    return this.all().pipe(
      switchMap((libs) => {
        const library: Library = {
          ...draft,
          id: createId('lib'),
          slug: this.uniqueSlug(draft, libs),
          ownerId,
          rating: 0,
          reviewCount: 0,
          availableSeats: draft.totalSeats,
          isVerified: false,
          verificationStatus: 'pending',
          isFeatured: false,
        };
        return this.db.save(COLLECTION, library);
      }),
    );
  }

  update(id: string, draft: LibraryDraft): Observable<Library> {
    if (!this.api.useMock) {
      return this.api.put<ApiResponse<Library>>(`owners/me/libraries/${id}`, draft).pipe(map((res) => res.data));
    }
    return this.ownedById(id).pipe(
      switchMap((current) => {
        const resubmitted = current.verificationStatus === 'rejected';
        return this.db.save(COLLECTION, {
          ...current,
          ...draft,
          availableSeats: Math.min(current.availableSeats, draft.totalSeats),
          ...(resubmitted ? { isVerified: false, verificationStatus: 'pending' as const, rejectionReason: undefined } : {}),
        });
      }),
    );
  }

  /** Mock: patches seat count after the seat plan changes. */
  setTotalSeats(id: string, totalSeats: number): Observable<Library | null> {
    if (!this.api.useMock) return of(null);
    return this.all().pipe(
      switchMap((libs) => {
        const lib = libs.find((l) => l.id === id);
        return lib ? this.db.save(COLLECTION, { ...lib, totalSeats, availableSeats: Math.min(lib.availableSeats, totalSeats) }) : of(null);
      }),
    );
  }

  remove(id: string): Observable<void> {
    if (!this.api.useMock) {
      return this.api.delete<void>(`owners/me/libraries/${id}`);
    }
    return this.ownedById(id).pipe(switchMap(() => this.db.remove(COLLECTION, id)));
  }

  /**
   * Uploads a library photo and returns its URL. Laravel: multipart
   * `POST /api/owners/me/uploads`. Mock mode keeps a downscaled data URL instead.
   */
  uploadImage(file: File): Observable<string> {
    const invalid = imageFileError(file);
    if (invalid) return throwError(() => createApiError(422, invalid));
    if (!this.api.useMock) {
      const body = new FormData();
      body.append('image', file);
      return this.api.post<ApiResponse<{ url: string }>>('owners/me/uploads', body).pipe(map((res) => res.data.url));
    }
    return from(resizeImage(file)).pipe(
      catchError((err: unknown) => throwError(() => createApiError(422, err instanceof Error ? err.message : 'Upload failed.'))),
    );
  }

  private ownedById(id: string): Observable<Library> {
    return this.all().pipe(
      map((libs) => {
        const lib = libs.find((l) => l.id === id);
        if (!lib) throw createApiError(404, 'We could not find that library.');
        if (lib.ownerId !== this.auth.user()?.id) throw createApiError(403, 'You can only manage your own libraries.');
        return lib;
      }),
    );
  }

  private uniqueSlug(draft: LibraryDraft, libs: readonly Library[]): string {
    const base = slugify(`${draft.name} ${draft.address.area}`) || 'library';
    let slug = slugify(draft.name) || base;
    if (libs.some((l) => l.slug === slug)) slug = base;
    let n = 2;
    while (libs.some((l) => l.slug === slug)) slug = `${base}-${n++}`;
    return slug;
  }

  private all(): Observable<Library[]> {
    return this.db.list<Library>(COLLECTION);
  }

  /** What the public site shows: verified listings only. */
  private listed(): Observable<Library[]> {
    return this.all().pipe(map((libs) => libs.filter((l) => l.isVerified)));
  }

  /** Laravel-style snake_case query string; defaults are omitted. */
  private toApiParams(query: LibraryQuery, origin: GeoLocation): QueryParams {
    const params: QueryParams = {
      page: query.page,
      per_page: query.perPage,
      sort: query.sort,
      lat: origin.lat,
      lng: origin.lng,
    };
    if (query.q) params['q'] = query.q;
    if (query.city) params['city'] = query.city;
    if (query.area) params['area'] = query.area;
    if (query.maxPrice !== null) params['max_price'] = query.maxPrice;
    if (query.ac !== 'any') params['ac'] = query.ac;
    if (query.wifi) params['wifi'] = true;
    if (query.hours !== 'any') params['hours'] = query.hours;
    if (query.availableOnly) params['available_only'] = true;
    if (query.minRating) params['min_rating'] = query.minRating;
    return params;
  }
}
