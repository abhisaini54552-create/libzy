import { ParamMap, Params } from '@angular/router';
import { AcFilter, DEFAULT_LIBRARY_QUERY, HoursFilter, LibraryQuery, LibrarySort } from '../../core/models';

export type DiscoveryView = 'grid' | 'list' | 'map';

const SORTS: readonly LibrarySort[] = ['relevance', 'distance', 'price_asc', 'price_desc', 'rating'];
const AC_VALUES: readonly AcFilter[] = ['any', 'ac', 'non-ac'];
const HOURS_VALUES: readonly HoursFilter[] = ['any', 'open-now', '24x7'];
const VIEWS: readonly DiscoveryView[] = ['grid', 'list', 'map'];

export function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function numberParam(params: ParamMap, key: string): number | null {
  const raw = params.get(key);
  const value = raw === null ? NaN : Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** URL query string → LibraryQuery (invalid values fall back to defaults). */
export function queryFromParams(params: ParamMap): LibraryQuery {
  return {
    ...DEFAULT_LIBRARY_QUERY,
    q: params.get('q') ?? '',
    city: params.get('city') ?? '',
    area: params.get('area') ?? '',
    maxPrice: numberParam(params, 'maxPrice'),
    ac: oneOf(params.get('ac'), AC_VALUES, 'any'),
    wifi: params.get('wifi') === 'true',
    hours: oneOf(params.get('hours'), HOURS_VALUES, 'any'),
    availableOnly: params.get('available') === 'true',
    minRating: numberParam(params, 'rating') ?? 0,
    sort: oneOf(params.get('sort'), SORTS, 'relevance'),
    page: Math.max(1, Math.floor(numberParam(params, 'page') ?? 1)),
  };
}

/** LibraryQuery → URL query params; defaults are omitted (null) to keep URLs short and shareable. */
export function paramsFromQuery(query: LibraryQuery): Params {
  return {
    q: query.q || null,
    city: query.city || null,
    area: query.area || null,
    maxPrice: query.maxPrice,
    ac: query.ac === 'any' ? null : query.ac,
    wifi: query.wifi || null,
    hours: query.hours === 'any' ? null : query.hours,
    available: query.availableOnly || null,
    rating: query.minRating || null,
    sort: query.sort === 'relevance' ? null : query.sort,
    page: query.page > 1 ? query.page : null,
  };
}

export function viewFromParams(params: ParamMap): DiscoveryView {
  return oneOf(params.get('view'), VIEWS, 'grid');
}

export function parseSort(value: string): LibrarySort {
  return oneOf(value, SORTS, 'relevance');
}
