import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import {
  AreaSummary,
  DEFAULT_LIBRARY_QUERY,
  LIBRARY_SORT_OPTIONS,
  Library,
  LibraryQuery,
} from '../../../core/models';
import { GeolocationService } from '../../../core/services/geolocation.service';
import { LibraryService } from '../../../core/services/library.service';
import { SavedLibrariesService } from '../../../core/services/saved-libraries.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { trackRequestFrom } from '../../../core/utils/request-state';
import { LibrarySearchTerms } from '../../../shared/components/library-search-bar/library-search-bar.component';
import { MapMarker } from '../../../shared/components/map-view/map-view.component';
import { DiscoveryView, paramsFromQuery, parseSort, queryFromParams, viewFromParams } from '../library-query.mapper';

type FilterKey = 'city' | 'area' | 'maxPrice' | 'ac' | 'wifi' | 'hours' | 'availableOnly' | 'minRating';

interface FilterChip {
  key: FilterKey;
  label: string;
}

const CLEAR_PATCH: Readonly<Record<FilterKey, Partial<LibraryQuery>>> = {
  city: { city: '', area: '' },
  area: { area: '' },
  maxPrice: { maxPrice: null },
  ac: { ac: 'any' },
  wifi: { wifi: false },
  hours: { hours: 'any' },
  availableOnly: { availableOnly: false },
  minRating: { minRating: 0 },
};

const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

@Component({
  selector: 'app-library-discovery',
  standalone: false,
  templateUrl: './library-discovery.component.html',
  styleUrl: './library-discovery.component.scss',
})
export class LibraryDiscoveryComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly libraries = inject(LibraryService);
  private readonly geo = inject(GeolocationService);
  private readonly saved = inject(SavedLibrariesService);
  private readonly toast = inject(ToastService);

  protected readonly sortOptions = LIBRARY_SORT_OPTIONS;
  protected readonly location = this.geo.location;
  protected readonly savedIds = this.saved.savedIds;
  protected readonly filtersOpen = signal(false);
  protected readonly locating = signal(false);
  protected readonly selectedId = signal<string | null>(null);

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly query = computed(() => queryFromParams(this.params()));
  protected readonly view = computed(() => viewFromParams(this.params()));

  protected readonly results = trackRequestFrom(
    computed(() => ({ query: this.query(), origin: this.location() })),
    ({ query, origin }) => this.libraries.search(query, origin),
  );

  protected readonly areas = toSignal(this.libraries.getAreas().pipe(catchError(() => of<AreaSummary[]>([]))), {
    initialValue: [] as AreaSummary[],
  });
  protected readonly cities = computed(() => [...new Set(this.areas().map((a) => a.city))]);

  protected readonly chips = computed<FilterChip[]>(() => {
    const q = this.query();
    const chips: FilterChip[] = [];
    if (q.city) chips.push({ key: 'city', label: q.city });
    if (q.area) chips.push({ key: 'area', label: q.area });
    if (q.maxPrice !== null) chips.push({ key: 'maxPrice', label: `Up to ${INR.format(q.maxPrice)}` });
    if (q.ac !== 'any') chips.push({ key: 'ac', label: q.ac === 'ac' ? 'AC' : 'Non-AC' });
    if (q.wifi) chips.push({ key: 'wifi', label: 'Wi-Fi' });
    if (q.hours !== 'any') chips.push({ key: 'hours', label: q.hours === '24x7' ? 'Open 24×7' : 'Open now' });
    if (q.availableOnly) chips.push({ key: 'availableOnly', label: 'Seats available' });
    if (q.minRating) chips.push({ key: 'minRating', label: `${q.minRating}+ rating` });
    return chips;
  });

  protected readonly rangeLabel = computed(() => {
    const page = this.results.data();
    if (!page || page.meta.total === 0) return '';
    const start = (page.meta.currentPage - 1) * page.meta.perPage + 1;
    return `${start}–${start + page.data.length - 1} of ${page.meta.total}`;
  });

  protected readonly markers = computed<MapMarker[]>(() =>
    (this.results.data()?.data ?? []).map((lib) => ({
      id: lib.id,
      lat: lib.location.lat,
      lng: lib.location.lng,
      label: lib.name,
      caption: `${INR.format(lib.pricePerMonth)}/month · ★ ${lib.rating.toFixed(1)}`,
    })),
  );

  update(patch: Partial<LibraryQuery>): void {
    this.navigate({ ...this.query(), page: 1, ...patch }, this.view());
  }

  onSearch(terms: LibrarySearchTerms): void {
    this.update({ q: terms.q });
  }

  onSort(value: string): void {
    this.update({ sort: parseSort(value) });
  }

  removeChip(key: FilterKey): void {
    this.update(CLEAR_PATCH[key]);
  }

  clearFilters(): void {
    const { q, sort } = this.query();
    this.navigate({ ...DEFAULT_LIBRARY_QUERY, q, sort }, this.view());
  }

  setView(view: DiscoveryView): void {
    this.navigate(this.query(), view);
  }

  goToPage(page: number): void {
    this.navigate({ ...this.query(), page }, this.view());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  locate(): void {
    this.locating.set(true);
    this.geo
      .locate()
      .pipe(finalize(() => this.locating.set(false)))
      .subscribe({
        next: () => {
          this.toast.success('Location updated', 'Showing the nearest libraries first.');
          this.update({ sort: 'distance' });
        },
        error: (err: unknown) => this.toast.error('Location unavailable', errorMessage(err)),
      });
  }

  resetLocation(): void {
    this.geo.resetToDefault();
    this.toast.info('Location reset', 'Distances are now measured from Indore city centre.');
  }

  open(library: Library): void {
    void this.router.navigate(['/libraries', library.slug]);
  }

  toggleSave(library: Library): void {
    this.saved.toggle(library);
  }

  onMarkerSelect(marker: MapMarker): void {
    this.selectedId.set(marker.id);
    document.getElementById(`lib-${marker.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  private navigate(query: LibraryQuery, view: DiscoveryView): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { ...paramsFromQuery(query), view: view === 'grid' ? null : view },
    });
  }
}
