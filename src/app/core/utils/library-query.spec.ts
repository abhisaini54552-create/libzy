import { DEFAULT_LIBRARY_QUERY, Library, LibraryQuery, OpeningHours, Review } from '../models';
import { applyLibraryQuery, paginate, summarizeAreas, summarizeRatings } from './library-query';
import { isOpenNow } from './opening-hours';

const WEEKDAY_HOURS: OpeningHours[] = (['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).map((day) => ({
  day,
  open: '08:00',
  close: '20:00',
  closed: day === 'sun',
}));

function lib(overrides: Partial<Library>): Library {
  return {
    id: 'x',
    slug: 'x',
    name: 'Library',
    ownerId: 'o',
    description: '',
    address: { line1: '', area: 'Palasia', city: 'Indore', state: 'MP', pincode: '452001' },
    location: { lat: 22.72, lng: 75.88 },
    coverImage: '',
    images: [],
    rating: 4,
    reviewCount: 10,
    pricePerDay: 80,
    pricePerMonth: 1500,
    totalSeats: 50,
    availableSeats: 10,
    facilities: ['wifi'],
    openingHours: WEEKDAY_HOURS,
    isOpen24x7: false,
    isVerified: true,
    isFeatured: false,
    phone: '',
    email: '',
    tags: [],
    ...overrides,
  };
}

const LIBS: Library[] = [
  lib({ id: 'a', name: 'Gyan Deep', address: { line1: '', area: 'Vijay Nagar', city: 'Indore', state: 'MP', pincode: '' }, location: { lat: 22.75, lng: 75.89 }, pricePerMonth: 1800, facilities: ['ac', 'wifi'], rating: 4.6 }),
  lib({ id: 'b', name: 'Vidya Vihar', address: { line1: '', area: 'Rajwada', city: 'Indore', state: 'MP', pincode: '' }, location: { lat: 22.718, lng: 75.855 }, pricePerMonth: 900, facilities: [], availableSeats: 0, rating: 3.9 }),
  lib({ id: 'c', name: 'Sankalp', address: { line1: '', area: 'MP Nagar', city: 'Bhopal', state: 'MP', pincode: '' }, location: { lat: 23.23, lng: 77.43 }, pricePerMonth: 1700, facilities: ['ac', 'wifi'], isOpen24x7: true, tags: ['UPSC'], rating: 4.2 }),
];
const ORIGIN = { lat: 22.7196, lng: 75.8577 };
const query = (patch: Partial<LibraryQuery>): LibraryQuery => ({ ...DEFAULT_LIBRARY_QUERY, ...patch });

describe('applyLibraryQuery', () => {
  it('matches free text against name, area and tags', () => {
    expect(applyLibraryQuery(LIBS, query({ q: 'vijay' }), ORIGIN).data.map((l) => l.id)).toEqual(['a']);
    expect(applyLibraryQuery(LIBS, query({ q: 'upsc' }), ORIGIN).data.map((l) => l.id)).toEqual(['c']);
  });

  it('filters by city, budget, AC and availability', () => {
    expect(applyLibraryQuery(LIBS, query({ city: 'Indore' }), ORIGIN).meta.total).toBe(2);
    expect(applyLibraryQuery(LIBS, query({ maxPrice: 1000 }), ORIGIN).data.map((l) => l.id)).toEqual(['b']);
    expect(applyLibraryQuery(LIBS, query({ ac: 'non-ac' }), ORIGIN).data.map((l) => l.id)).toEqual(['b']);
    expect(applyLibraryQuery(LIBS, query({ availableOnly: true }), ORIGIN).meta.total).toBe(2);
    expect(applyLibraryQuery(LIBS, query({ hours: '24x7' }), ORIGIN).data.map((l) => l.id)).toEqual(['c']);
  });

  it('sorts by distance and price and computes distances', () => {
    const byDistance = applyLibraryQuery(LIBS, query({ sort: 'distance' }), ORIGIN).data;
    expect(byDistance.map((l) => l.id)).toEqual(['b', 'a', 'c']);
    expect(byDistance[0].distanceKm).toBeLessThan(1);
    expect(applyLibraryQuery(LIBS, query({ sort: 'price_asc' }), ORIGIN).data[0].id).toBe('b');
    expect(applyLibraryQuery(LIBS, query({ sort: 'rating' }), ORIGIN).data[0].id).toBe('a');
  });
});

describe('paginate', () => {
  it('clamps the page and reports meta', () => {
    const result = paginate([1, 2, 3, 4, 5], 9, 2);
    expect(result.data).toEqual([5]);
    expect(result.meta).toEqual({ currentPage: 3, perPage: 2, total: 5, lastPage: 3 });
  });
});

describe('isOpenNow', () => {
  it('respects opening hours and closed days', () => {
    const library = lib({});
    expect(isOpenNow(library, new Date(2026, 11, 21, 10, 0))).toBe(true); // Monday 10:00
    expect(isOpenNow(library, new Date(2026, 11, 21, 21, 0))).toBe(false); // Monday 21:00
    expect(isOpenNow(library, new Date(2026, 11, 20, 10, 0))).toBe(false); // Sunday (closed)
  });
});

describe('summaries', () => {
  it('groups areas with counts and starting price', () => {
    const areas = summarizeAreas([...LIBS, lib({ id: 'd', pricePerMonth: 700, address: LIBS[0].address })]);
    expect(areas[0]).toMatchObject({ area: 'Vijay Nagar', libraryCount: 2, startingPrice: 700 });
  });

  it('computes rating breakdown', () => {
    const reviews = [5, 5, 4, 2].map((rating, i) => ({ id: String(i), rating }) as Review);
    const summary = summarizeRatings(reviews);
    expect(summary.average).toBe(4);
    expect(summary.breakdown[0]).toEqual({ stars: 5, count: 2, percent: 50 });
  });
});
