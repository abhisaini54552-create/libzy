import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import { AiModeBannerComponent } from './components/ai-mode-banner/ai-mode-banner.component';
import { ConfirmDialogComponent } from './components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from './components/empty-state/empty-state.component';
import { FieldErrorComponent } from './components/field-error/field-error.component';
import { FooterComponent } from './components/footer/footer.component';
import { HeaderComponent } from './components/header/header.component';
import { LibraryCardComponent } from './components/library-card/library-card.component';
import { LibrarySearchBarComponent } from './components/library-search-bar/library-search-bar.component';
import { LoaderComponent } from './components/loader/loader.component';
import { MapViewComponent } from './components/map-view/map-view.component';
import { NotFoundComponent } from './components/not-found/not-found.component';
import { PageHeaderComponent } from './components/page-header/page-header.component';
import { PaginationComponent } from './components/pagination/pagination.component';
import { PlanCardComponent } from './components/plan-card/plan-card.component';
import { PriceBreakdownComponent } from './components/price-breakdown/price-breakdown.component';
import { RatingStarsComponent } from './components/rating-stars/rating-stars.component';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { SeatMapComponent } from './components/seat-map/seat-map.component';
import { RichTextComponent } from './components/rich-text/rich-text.component';
import { StatCardComponent } from './components/stat-card/stat-card.component';
import { LegalPageComponent } from './components/legal-page/legal-page.component';
import { EmailVerificationComponent } from '../features/auth/email-verification/email-verification.component';
import { ToastContainerComponent } from './components/toast-container/toast-container.component';
import { ClickOutsideDirective } from './directives/click-outside.directive';
import { CountUpDirective } from './directives/count-up.directive';
import { ImgFallbackDirective } from './directives/img-fallback.directive';
import { RevealDirective } from './directives/reveal.directive';
import { DateRangePipe, IsoDatePipe } from './pipes/date-format.pipe';
import { InitialsPipe } from './pipes/initials.pipe';
import { InrCurrencyPipe } from './pipes/inr-currency.pipe';
import { TimeAgoPipe } from './pipes/time-ago.pipe';

const COMPONENTS = [
  AiModeBannerComponent,
  ConfirmDialogComponent,
  EmptyStateComponent,
  FieldErrorComponent,
  FooterComponent,
  HeaderComponent,
  LibraryCardComponent,
  LibrarySearchBarComponent,
  LoaderComponent,
  MapViewComponent,
  NotFoundComponent,
  PageHeaderComponent,
  PaginationComponent,
  PlanCardComponent,
  PriceBreakdownComponent,
  RatingStarsComponent,
  SidebarComponent,
  RichTextComponent,
  SeatMapComponent,
  StatCardComponent,
  LegalPageComponent,
  EmailVerificationComponent,
  ToastContainerComponent,
];
const DIRECTIVES = [ClickOutsideDirective, CountUpDirective, ImgFallbackDirective, RevealDirective];
const PIPES = [DateRangePipe, InitialsPipe, InrCurrencyPipe, IsoDatePipe, TimeAgoPipe];

/** Reusable, stateless UI building blocks. Import into every feature module. */
@NgModule({
  declarations: [...COMPONENTS, ...DIRECTIVES, ...PIPES],
  imports: [CommonModule, RouterModule, ReactiveFormsModule],
  exports: [CommonModule, RouterModule, ReactiveFormsModule, ...COMPONENTS, ...DIRECTIVES, ...PIPES],
})
export class SharedModule {}
