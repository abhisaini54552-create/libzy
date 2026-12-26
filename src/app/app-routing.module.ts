import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { roleGuard } from './core/guards/role.guard';
import { UserRole } from './core/models';
import { AdminLayoutComponent } from './layouts/admin-layout/admin-layout.component';
import { OwnerLayoutComponent } from './layouts/owner-layout/owner-layout.component';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';
import { StudentLayoutComponent } from './layouts/student-layout/student-layout.component';
import { NotFoundComponent } from './shared/components/not-found/not-found.component';
import { LegalPageComponent } from './shared/components/legal-page/legal-page.component';
import { EmailVerificationComponent } from './features/auth/email-verification/email-verification.component';

const roles = (...allowed: UserRole[]): { roles: UserRole[] } => ({ roles: allowed });

const routes: Routes = [
  {
    path: 'auth',
    canActivate: [guestGuard],
    loadChildren: () => import('./features/auth/auth.module').then((m) => m.AuthModule),
  },
  {
    path: 'student',
    component: StudentLayoutComponent,
    canActivate: [authGuard, roleGuard],
    data: roles('student'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'book',
        loadChildren: () => import('./features/seat-booking/seat-booking.module').then((m) => m.SeatBookingModule),
      },
      {
        path: 'bookings',
        loadChildren: () => import('./features/seat-booking/bookings/bookings.module').then((m) => m.BookingsModule),
      },
      {
        path: 'payments',
        loadChildren: () => import('./features/payments/payments.module').then((m) => m.PaymentsModule),
      },
      {
        path: 'memberships',
        loadChildren: () => import('./features/memberships/memberships.module').then((m) => m.MembershipsModule),
      },
      {
        path: 'notifications',
        loadChildren: () =>
          import('./features/notifications/notifications.module').then((m) => m.NotificationsModule),
      },
      {
        path: 'assistant',
        loadChildren: () =>
          import('./features/study-assistant/study-assistant.module').then((m) => m.StudyAssistantModule),
      },
      {
        path: 'planner',
        loadChildren: () => import('./features/study-planner/study-planner.module').then((m) => m.StudyPlannerModule),
      },
      // Dashboard, saved libraries and profile; last so the specific paths above match first.
      {
        path: '',
        loadChildren: () =>
          import('./features/student-dashboard/student-dashboard.module').then((m) => m.StudentDashboardModule),
      },
    ],
  },
  {
    path: 'owner',
    component: OwnerLayoutComponent,
    canActivate: [authGuard, roleGuard],
    data: roles('owner'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'libraries',
        loadChildren: () =>
          import('./features/library-management/library-management.module').then((m) => m.LibraryManagementModule),
      },
      {
        path: 'seats',
        loadChildren: () =>
          import('./features/seat-management/seat-management.module').then((m) => m.SeatManagementModule),
      },
      {
        path: 'students',
        loadChildren: () =>
          import('./features/student-management/student-management.module').then((m) => m.StudentManagementModule),
      },
      {
        path: 'notifications',
        loadChildren: () =>
          import('./features/notifications/notifications.module').then((m) => m.NotificationsModule),
      },
      {
        // Provides /owner/dashboard and /owner/insights.
        path: '',
        loadChildren: () =>
          import('./features/owner-dashboard/owner-dashboard.module').then((m) => m.OwnerDashboardModule),
      },
    ],
  },
  {
    path: 'admin',
    component: AdminLayoutComponent,
    canActivate: [authGuard, roleGuard],
    data: roles('admin'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'seats',
        loadChildren: () =>
          import('./features/seat-management/seat-management.module').then((m) => m.SeatManagementModule),
      },
      {
        path: '',
        loadChildren: () =>
          import('./features/admin-dashboard/admin-dashboard.module').then((m) => m.AdminDashboardModule),
      },
    ],
  },
  // Public site last: its wildcard child catches unknown URLs.
  {
    path: '',
    component: PublicLayoutComponent,
    children: [
      { path: '', pathMatch: 'full', loadChildren: () => import('./features/home/home.module').then((m) => m.HomeModule) },
      { path: 'terms', component: LegalPageComponent, data: { policy: 'terms' }, title: 'Terms of Service · Libzy' },
      { path: 'privacy', component: LegalPageComponent, data: { policy: 'privacy' }, title: 'Privacy Policy · Libzy' },
      { path: 'verify-email/:id/:hash', component: EmailVerificationComponent, title: 'Verify email · Libzy' },
      { path: 'verification', component: EmailVerificationComponent, title: 'Email verification · Libzy' },
      {
        path: 'libraries',
        pathMatch: 'full',
        loadChildren: () =>
          import('./features/library-discovery/library-discovery.module').then((m) => m.LibraryDiscoveryModule),
      },
      {
        path: 'libraries/:slug',
        loadChildren: () =>
          import('./features/library-details/library-details.module').then((m) => m.LibraryDetailsModule),
      },
      { path: '**', component: NotFoundComponent, title: 'Page not found · Libzy' },
    ],
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, {
      scrollPositionRestoration: 'enabled',
      anchorScrolling: 'enabled',
    }),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule {}
