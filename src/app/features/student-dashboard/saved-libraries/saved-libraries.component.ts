import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { Library } from '../../../core/models';
import { GeolocationService } from '../../../core/services/geolocation.service';
import { LibraryService } from '../../../core/services/library.service';
import { SavedLibrariesService } from '../../../core/services/saved-libraries.service';
import { trackRequestFrom } from '../../../core/utils/request-state';

@Component({
  selector: 'app-saved-libraries',
  standalone: false,
  templateUrl: './saved-libraries.component.html',
  styleUrl: './saved-libraries.component.scss',
})
export class SavedLibrariesComponent {
  private readonly router = inject(Router);
  private readonly libraryService = inject(LibraryService);
  private readonly geo = inject(GeolocationService);
  protected readonly saved = inject(SavedLibrariesService);

  protected readonly libraries = trackRequestFrom(this.saved.savedIds, (ids) =>
    ids.length ? this.libraryService.getByIds(ids, this.geo.location()) : of<Library[]>([]),
  );

  open(library: Library): void {
    void this.router.navigate(['/libraries', library.slug]);
  }
}
