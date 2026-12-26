import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { LibraryDetailsComponent } from './details/library-details.component';
import { LibraryGalleryComponent } from './gallery/library-gallery.component';
import { LibraryDetailsRoutingModule } from './library-details-routing.module';
import { LibraryReviewsComponent } from './reviews/library-reviews.component';

@NgModule({
  declarations: [LibraryDetailsComponent, LibraryGalleryComponent, LibraryReviewsComponent],
  imports: [SharedModule, LibraryDetailsRoutingModule],
})
export class LibraryDetailsModule {}
