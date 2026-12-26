import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AreaSummary, Library } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { GeolocationService } from '../../../core/services/geolocation.service';
import { LibraryService } from '../../../core/services/library.service';
import { ReviewService } from '../../../core/services/review.service';
import { SavedLibrariesService } from '../../../core/services/saved-libraries.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { trackRequest, trackRequestFrom } from '../../../core/utils/request-state';
import { LibrarySearchTerms } from '../../../shared/components/library-search-bar/library-search-bar.component';
import { BROWSE_NEEDS, FEATURES, HERO_STATS, HOW_IT_WORKS, POPULAR_EXAMS, ROLE_CTAS } from '../home.content';

@Component({
  selector: 'app-home',
  standalone: false,
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly libraries = inject(LibraryService);
  private readonly reviews = inject(ReviewService);
  private readonly geo = inject(GeolocationService);
  private readonly saved = inject(SavedLibrariesService);
  private readonly toast = inject(ToastService);

  protected readonly popularExams = POPULAR_EXAMS;
  protected readonly needs = BROWSE_NEEDS;
  protected readonly heroStats = HERO_STATS;
  protected readonly steps = HOW_IT_WORKS;
  protected readonly features = FEATURES;
  protected readonly roleCtas = ROLE_CTAS;

  protected readonly location = this.geo.location;
  protected readonly savedIds = this.saved.savedIds;
  protected readonly locating = signal(false);

  protected readonly featured = trackRequestFrom(this.location, (origin) => this.libraries.getFeatured(origin, 4));
  protected readonly nearby = trackRequestFrom(this.location, (origin) => this.libraries.getNearby(origin, 4));
  protected readonly areas = trackRequest(() => this.libraries.getAreas());
  protected readonly testimonials = trackRequest(() => this.reviews.getTestimonials());

  protected readonly cities = computed(() => [...new Set((this.areas.data() ?? []).map((a) => a.city))]);
  protected readonly popularAreas = computed(() => (this.areas.data() ?? []).slice(0, 6));

  search(terms: LibrarySearchTerms): void {
    void this.router.navigate(['/libraries'], { queryParams: { q: terms.q || null, city: terms.city || null } });
  }

  /** Requests the device location; optionally jumps to the nearest-first listing afterwards. */
  locate(goToListing: boolean): void {
    this.locating.set(true);
    this.geo
      .locate()
      .pipe(finalize(() => this.locating.set(false)))
      .subscribe({
        next: () => {
          if (goToListing) {
            void this.router.navigate(['/libraries'], { queryParams: { sort: 'distance' } });
          } else {
            this.toast.success('Location updated', 'Showing libraries closest to you.');
          }
        },
        error: (err: unknown) => this.toast.error('Location unavailable', errorMessage(err)),
      });
  }

  browseArea(area: AreaSummary): void {
    void this.router.navigate(['/libraries'], { queryParams: { city: area.city, area: area.area } });
  }

  openLibrary(library: Library): void {
    void this.router.navigate(['/libraries', library.slug]);
  }

  toggleSave(library: Library): void {
    this.saved.toggle(library);
  }
}
