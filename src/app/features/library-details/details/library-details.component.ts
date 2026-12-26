import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { map, of } from 'rxjs';
import { FACILITY_META, Library, MembershipPlan } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { GeolocationService } from '../../../core/services/geolocation.service';
import { LibraryService } from '../../../core/services/library.service';
import { MembershipService } from '../../../core/services/membership.service';
import { SavedLibrariesService } from '../../../core/services/saved-libraries.service';
import { ShareService } from '../../../core/services/share.service';
import { ToastService } from '../../../core/services/toast.service';
import { googleDirectionsUrl } from '../../../core/utils/geo';
import { DAY_LABEL, WEEK, hoursFor, hoursLabel, isOpenNow, todayKey } from '../../../core/utils/opening-hours';
import { trackRequestFrom } from '../../../core/utils/request-state';
import { MapMarker } from '../../../shared/components/map-view/map-view.component';

interface SectionLink {
  id: string;
  label: string;
}

@Component({
  selector: 'app-library-details',
  standalone: false,
  templateUrl: './library-details.component.html',
  styleUrl: './library-details.component.scss',
})
export class LibraryDetailsComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly libraries = inject(LibraryService);
  private readonly membership = inject(MembershipService);
  private readonly geo = inject(GeolocationService);
  private readonly saved = inject(SavedLibrariesService);
  private readonly shareService = inject(ShareService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly title = inject(Title);

  protected readonly sections: readonly SectionLink[] = [
    { id: 'about', label: 'About' },
    { id: 'facilities', label: 'Facilities' },
    { id: 'hours', label: 'Hours' },
    { id: 'plans', label: 'Plans' },
    { id: 'location', label: 'Location' },
    { id: 'reviews', label: 'Reviews' },
  ];

  protected readonly slug = toSignal(this.route.paramMap.pipe(map((p) => p.get('slug') ?? '')), { requireSync: true });
  protected readonly library = trackRequestFrom(
    computed(() => ({ slug: this.slug(), origin: this.geo.location() })),
    ({ slug, origin }) => this.libraries.getBySlug(slug, origin),
  );

  /** The loaded library, but only once it matches the current URL (avoids stale data while switching). */
  protected readonly current = computed(() => {
    const lib = this.library.data();
    return lib && lib.slug === this.slug() ? lib : null;
  });

  protected readonly plans = trackRequestFrom(
    computed(() => this.current()?.id ?? null),
    (id) => (id ? this.membership.getPlansByLibrary(id) : of<MembershipPlan[]>([])),
  );
  protected readonly nearby = trackRequestFrom(this.current, (lib) =>
    lib ? this.libraries.getNearby(lib.location, 3, lib.id) : of<Library[]>([]),
  );

  protected readonly openNow = computed(() => {
    const lib = this.current();
    return lib ? isOpenNow(lib) : false;
  });
  protected readonly todayHours = computed(() => {
    const lib = this.current();
    return lib ? hoursLabel(hoursFor(lib, todayKey()), lib.isOpen24x7) : '';
  });
  protected readonly week = computed(() => {
    const lib = this.current();
    const today = todayKey();
    return lib
      ? WEEK.map((day) => ({
          day,
          label: DAY_LABEL[day],
          hours: hoursLabel(hoursFor(lib, day), lib.isOpen24x7),
          isToday: day === today,
        }))
      : [];
  });
  protected readonly facilities = computed(() =>
    (this.current()?.facilities ?? []).map((key) => ({ key, ...FACILITY_META[key] })),
  );
  protected readonly occupancy = computed(() => {
    const lib = this.current();
    return lib ? Math.round((1 - lib.availableSeats / lib.totalSeats) * 100) : 0;
  });
  protected readonly markers = computed<MapMarker[]>(() => {
    const lib = this.current();
    return lib
      ? [{ id: lib.id, lat: lib.location.lat, lng: lib.location.lng, label: lib.name, caption: lib.address.area }]
      : [];
  });
  protected readonly isSaved = computed(() => {
    const lib = this.current();
    return lib ? this.saved.savedIds().includes(lib.id) : false;
  });
  protected readonly directionsUrl = computed(() => {
    const lib = this.current();
    return lib ? googleDirectionsUrl(lib.location) : '';
  });
  protected readonly whatsappUrl = computed(() => {
    const lib = this.current();
    if (!lib) return '';
    const text = encodeURIComponent(
      `Hi, I found ${lib.name} on Libzy and would like to know about seat availability.`,
    );
    return `https://wa.me/91${lib.phone}?text=${text}`;
  });

  constructor() {
    effect(() => {
      const lib = this.current();
      if (lib) this.title.setTitle(`${lib.name}, ${lib.address.area} · Libzy`);
    });
  }

  bookSeat(plan?: MembershipPlan): void {
    const lib = this.current();
    if (!lib) return;
    const tree = this.router.createUrlTree(['/student/book', lib.slug], {
      queryParams: plan ? { plan: plan.id } : {},
    });

    if (!this.auth.isAuthenticated()) {
      this.toast.info('Sign in to book', 'Log in with your student account to reserve a seat.');
      void this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.router.serializeUrl(tree) } });
      return;
    }
    if (this.auth.role() !== 'student') {
      this.toast.warning('Students only', 'Seat booking is available for student accounts.');
      return;
    }
    void this.router.navigateByUrl(tree);
  }

  scrollTo(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  isSavedId(id: string): boolean {
    return this.saved.savedIds().includes(id);
  }

  toggleSave(library: Library): void {
    this.saved.toggle(library);
  }

  share(library: Library): void {
    void this.shareService.share(
      library.name,
      `${library.name} in ${library.address.area}, ${library.address.city} on Libzy`,
    );
  }

  openLibrary(library: Library): void {
    void this.router.navigate(['/libraries', library.slug]);
  }
}
