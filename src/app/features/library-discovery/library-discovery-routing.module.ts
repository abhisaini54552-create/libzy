import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LibraryDiscoveryComponent } from './discovery/library-discovery.component';

const routes: Routes = [{ path: '', component: LibraryDiscoveryComponent, title: 'Find study libraries · Libzy' }];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class LibraryDiscoveryRoutingModule {}
