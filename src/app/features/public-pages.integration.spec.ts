import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { AppModule } from '../app.module';
import { settle } from '../testing/integration-helpers';

describe('Public pages (integration)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    globalThis.localStorage?.clear?.();
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  it('renders the home page with featured libraries and testimonials', async () => {
    await harness.navigateByUrl('/');
    await settle(harness, http);
    const el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelectorAll('app-library-card').length).toBeGreaterThanOrEqual(4);
    expect(el.querySelectorAll('.quote').length).toBe(4);
    expect(el.querySelectorAll('.area').length).toBeGreaterThan(0);
  }, 15000);

  it('lists, filters and paginates libraries', async () => {
    await harness.navigateByUrl('/libraries');
    await settle(harness, http);
    let el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelectorAll('app-library-card').length).toBe(9);
    expect(el.querySelector('.toolbar__count')?.textContent).toContain('of 13');

    await harness.navigateByUrl('/libraries?city=Bhopal&view=map');
    await settle(harness, http);
    el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelectorAll('app-library-card').length).toBe(2);
    expect(el.querySelectorAll('.pin').length).toBe(2);
    expect(el.querySelectorAll('.chip').length).toBe(1);
  }, 15000);

  it('renders library details with plans and reviews', async () => {
    await harness.navigateByUrl('/libraries/gyan-deep-library');
    await settle(harness, http);
    const el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Gyan Deep Library');
    expect(el.querySelectorAll('app-plan-card').length).toBe(5);
    expect(el.querySelectorAll('.review').length).toBe(4);
    expect(el.querySelectorAll('.hours tr').length).toBe(7);
  }, 15000);

  it('shows a not-found state for an unknown library', async () => {
    await harness.navigateByUrl('/libraries/does-not-exist');
    await settle(harness, http);
    expect((harness.routeNativeElement as HTMLElement).textContent).toContain('Library not available');
  }, 15000);
});
