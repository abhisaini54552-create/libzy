import { AreaSummary, GeoLocation, Library, LibraryQuery, PaginatedResponse, RatingSummary, Review } from '../models';
import { distanceKm } from './geo';
import { isOpenNow } from './opening-hours';

/** Adds `distanceKm` (1 decimal) relative to the given origin. */
export function withDistance(libraries: readonly Library[], origin: GeoLocation): Library[] {
  return libraries.map((lib) => ({ ...lib, distanceKm: Math.round(distanceKm(origin, lib.location) * 10) / 10 }));
}

function matchesText(lib: Library, text: string): boolean {
  const haystack = [lib.name, lib.address.area, lib.address.city, lib.address.line1, ...lib.tags].join(' ').toLowerCase();
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => haystack.includes(token));
}

export function filterLibraries(libraries: readonly Library[], query: LibraryQuery, now: Date = new Date()): Library[] {
  return libraries.filter((lib) => {
    if (query.q && !matchesText(lib, query.q)) return false;
    if (query.city && lib.address.city !== query.city) return false;
    if (query.area && lib.address.area !== query.area) return false;
    if (query.maxPrice !== null && lib.pricePerMonth > query.maxPrice) return false;
    if (query.ac === 'ac' && !lib.facilities.includes('ac')) return false;
    if (query.ac === 'non-ac' && lib.facilities.includes('ac')) return false;
    if (query.wifi && !lib.facilities.includes('wifi')) return false;
    if (query.hours === '24x7' && !lib.isOpen24x7) return false;
    if (query.hours === 'open-now' && !isOpenNow(lib, now)) return false;
    if (query.availableOnly && lib.availableSeats === 0) return false;
    if (query.minRating && lib.rating < query.minRating) return false;
    return true;
  });
}

export function sortLibraries(libraries: Library[], sort: LibraryQuery['sort']): Library[] {
  const distance = (l: Library): number => l.distanceKm ?? Number.MAX_VALUE;
  const sorted = [...libraries];
  switch (sort) {
    case 'distance':
      return sorted.sort((a, b) => distance(a) - distance(b));
    case 'price_asc':
      return sorted.sort((a, b) => a.pricePerMonth - b.pricePerMonth);
    case 'price_desc':
      return sorted.sort((a, b) => b.pricePerMonth - a.pricePerMonth);
    case 'rating':
      return sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    default:
      return sorted.sort(
        (a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.rating - a.rating || distance(a) - distance(b),
      );
  }
}

export function paginate<T>(items: readonly T[], page: number, perPage: number): PaginatedResponse<T> {
  const total = items.length;
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  const currentPage = Math.min(Math.max(1, page), lastPage);
  const start = (currentPage - 1) * perPage;
  return { data: items.slice(start, start + perPage), meta: { currentPage, perPage, total, lastPage } };
}

/** Client-side equivalent of GET /api/libraries used while the mock API is active. */
export function applyLibraryQuery(
  libraries: readonly Library[],
  query: LibraryQuery,
  origin: GeoLocation,
  now: Date = new Date(),
): PaginatedResponse<Library> {
  const filtered = filterLibraries(withDistance(libraries, origin), query, now);
  return paginate(sortLibraries(filtered, query.sort), query.page, query.perPage);
}

export function summarizeAreas(libraries: readonly Library[]): AreaSummary[] {
  const byArea = new Map<string, AreaSummary>();
  for (const lib of libraries) {
    const key = `${lib.address.city}|${lib.address.area}`;
    const current = byArea.get(key);
    if (current) {
      current.libraryCount += 1;
      current.startingPrice = Math.min(current.startingPrice, lib.pricePerMonth);
    } else {
      byArea.set(key, {
        area: lib.address.area,
        city: lib.address.city,
        libraryCount: 1,
        startingPrice: lib.pricePerMonth,
        coverImage: lib.coverImage,
      });
    }
  }
  return [...byArea.values()].sort((a, b) => b.libraryCount - a.libraryCount || a.area.localeCompare(b.area));
}

export function summarizeRatings(reviews: readonly Review[]): RatingSummary {
  const total = reviews.length;
  const average = total ? reviews.reduce((sum, r) => sum + r.rating, 0) / total : 0;
  const breakdown = [5, 4, 3, 2, 1].map((stars) => {
    const count = reviews.filter((r) => Math.round(r.rating) === stars).length;
    return { stars, count, percent: total ? Math.round((count / total) * 100) : 0 };
  });
  return { average: Math.round(average * 10) / 10, total, breakdown };
}
