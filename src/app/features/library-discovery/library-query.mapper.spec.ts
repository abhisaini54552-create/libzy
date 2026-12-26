import { convertToParamMap } from '@angular/router';
import { DEFAULT_LIBRARY_QUERY } from '../../core/models';
import { paramsFromQuery, queryFromParams, viewFromParams } from './library-query.mapper';

describe('library query mapper', () => {
  it('parses URL params and ignores invalid values', () => {
    const query = queryFromParams(
      convertToParamMap({ q: 'upsc', ac: 'ac', wifi: 'true', sort: 'bogus', page: '-3', maxPrice: '1500' }),
    );
    expect(query).toMatchObject({ q: 'upsc', ac: 'ac', wifi: true, sort: 'relevance', page: 1, maxPrice: 1500 });
  });

  it('omits defaults when serialising', () => {
    const params = paramsFromQuery({ ...DEFAULT_LIBRARY_QUERY, city: 'Indore', page: 2 });
    const defined = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null));
    expect(defined).toEqual({ city: 'Indore', page: 2 });
  });

  it('round-trips a query', () => {
    const original = { ...DEFAULT_LIBRARY_QUERY, q: 'gyan', hours: 'open-now' as const, minRating: 4, sort: 'distance' as const };
    const params = Object.fromEntries(
      Object.entries(paramsFromQuery(original))
        .filter(([, v]) => v !== null)
        .map(([k, v]) => [k, String(v)]),
    );
    expect(queryFromParams(convertToParamMap(params))).toEqual(original);
  });

  it('defaults the view to grid', () => {
    expect(viewFromParams(convertToParamMap({ view: 'map' }))).toBe('map');
    expect(viewFromParams(convertToParamMap({ view: 'x' }))).toBe('grid');
  });
});
