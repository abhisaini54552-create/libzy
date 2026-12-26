import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { AppModule } from '../app.module';
import { DEMO_ACCOUNTS } from '../core/config/app.constants';
import { AuthService } from '../core/services/auth.service';
import { flushPending, settle } from '../testing/integration-helpers';

const TIMEOUT = 45000;

describe('Student pages (integration)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement;
  const text = (): string => el().textContent ?? '';
  const click = (selector: string): void => {
    const target = el().querySelector<HTMLElement>(selector);
    if (!target) throw new Error(`Nothing matches ${selector}`);
    target.click();
  };

  beforeEach(async () => {
    globalThis.localStorage?.clear?.();
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);

    const student = DEMO_ACCOUNTS.find((a) => a.role === 'student');
    const login = firstValueFrom(
      TestBed.inject(AuthService).login({ email: student?.email ?? '', password: student?.password ?? '', remember: false }),
    );
    flushPending(http);
    await new Promise((r) => setTimeout(r, 450));
    flushPending(http);
    await login;

    harness = await RouterTestingHarness.create();
  });

  it('builds the dashboard from bookings, memberships, payments and study data', async () => {
    await harness.navigateByUrl('/student/dashboard');
    await settle(harness, http);
    expect(text()).toContain('Welcome back, Aarav');
    expect(el().querySelectorAll('app-stat-card').length).toBe(4);
    expect(text()).toContain('Gyan Deep');
    expect(el().querySelectorAll('.date-tile').length).toBeGreaterThan(0);
    expect(el().querySelector('.study-stats')).not.toBeNull();
  }, TIMEOUT);

  it('groups bookings into tabs and opens a booking ticket', async () => {
    await harness.navigateByUrl('/student/bookings');
    await settle(harness, http);
    const counts = [...el().querySelectorAll('.tab-list .tab-count')].map((c) => Number(c.textContent));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(6);

    await harness.navigateByUrl('/student/bookings/bkg-demo-1');
    await settle(harness, http);
    expect(el().querySelector('.ticket__code')?.textContent).toContain('SL-GD4K7M');
    expect(el().querySelector('app-price-breakdown')).not.toBeNull();
  }, TIMEOUT);

  it('books a seat and pays for it end to end', async () => {
    await harness.navigateByUrl('/student/book/gyan-deep-library');
    await settle(harness, http);
    expect(el().querySelectorAll('app-plan-card').length).toBe(5);

    click('.summary__actions .btn--primary'); // plan → seat
    await settle(harness, http, 2);
    expect(el().querySelectorAll('.seat').length).toBeGreaterThan(0);

    click('.seat[data-status="available"]');
    await settle(harness, http, 1);
    click('.summary__actions .btn--primary'); // seat → review
    await settle(harness, http, 1);
    expect(text()).toContain('Review your booking');

    click('.summary__actions .btn--primary'); // hold seat → checkout
    await settle(harness, http, 8);
    expect(text()).toContain('Checkout');

    const vpa = el().querySelector<HTMLInputElement>('#pay-vpa');
    if (!vpa) throw new Error('UPI field missing');
    vpa.value = 'aarav@okaxis';
    vpa.dispatchEvent(new Event('input'));
    click('.summary .btn--lg');
    // 1.5 s gateway, then payment, booking, membership and two notifications are saved.
    await settle(harness, http, 16);

    expect(text()).toContain('Payment successful');
    expect(text()).toContain('UPI · aarav@okaxis');
  }, TIMEOUT);

  it('shows a failed payment for the demo failure UPI ID', async () => {
    await harness.navigateByUrl('/student/book/gyan-deep-library');
    await settle(harness, http);
    click('.summary__actions .btn--primary');
    await settle(harness, http, 2);
    click('.seat[data-status="available"]');
    await settle(harness, http, 1);
    click('.summary__actions .btn--primary');
    await settle(harness, http, 1);
    click('.summary__actions .btn--primary');
    await settle(harness, http, 8);

    const vpa = el().querySelector<HTMLInputElement>('#pay-vpa');
    if (!vpa) throw new Error('UPI field missing');
    vpa.value = 'failure@upi';
    vpa.dispatchEvent(new Event('input'));
    click('.summary .btn--lg');
    await settle(harness, http, 8);

    expect(text()).toContain('Payment failed');
    expect(text()).toContain('Try again');
  }, TIMEOUT);

  it('lists payments, memberships and notifications', async () => {
    await harness.navigateByUrl('/student/payments');
    await settle(harness, http);
    expect(el().querySelectorAll('tbody tr').length).toBe(7);

    await harness.navigateByUrl('/student/memberships');
    await settle(harness, http);
    expect(el().querySelectorAll('.mcard').length).toBeGreaterThan(0);

    await harness.navigateByUrl('/student/memberships/compare');
    await settle(harness, http);
    expect(el().querySelectorAll('.compare__table thead th').length).toBeGreaterThan(1);

    await harness.navigateByUrl('/student/notifications');
    await settle(harness, http);
    expect(el().querySelectorAll('.note').length).toBe(7);
    click('app-page-header .btn--outline'); // mark all read
    await settle(harness, http, 1);
    expect(el().querySelectorAll('.note.is-unread').length).toBe(0);
  }, TIMEOUT);

  it('loads the profile form with the signed-in user', async () => {
    await harness.navigateByUrl('/student/profile');
    await settle(harness, http, 2);
    expect(el().querySelector<HTMLInputElement>('#pf-name')?.value).toBe('Aarav Sharma');
  }, TIMEOUT);
});
