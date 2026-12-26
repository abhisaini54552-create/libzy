import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LibraryDetailsComponent } from './details/library-details.component';

const routes: Routes = [{ path: '', component: LibraryDetailsComponent, title: 'Library details · Libzy' }];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class LibraryDetailsRoutingModule {}
