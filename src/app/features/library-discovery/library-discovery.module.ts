import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { LibraryDiscoveryComponent } from './discovery/library-discovery.component';
import { LibraryFiltersComponent } from './filters/library-filters.component';
import { LibraryDiscoveryRoutingModule } from './library-discovery-routing.module';

@NgModule({
  declarations: [LibraryDiscoveryComponent, LibraryFiltersComponent],
  imports: [SharedModule, LibraryDiscoveryRoutingModule],
})
export class LibraryDiscoveryModule {}
