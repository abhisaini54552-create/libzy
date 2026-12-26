import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { AppModule } from '../app.module';
import { DEMO_ACCOUNTS } from '../core/config/app.constants';
import { AuthService } from '../core/services/auth.service';
import { flushPending, settle } from '../testing/integration-helpers';

describe('Frontend completion workflows (integration)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement;

  beforeEach(async () => {
    globalThis.localStorage?.clear?.();
    globalThis.sessionStorage?.clear?.();
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  async function signIn(role: 'student' | 'owner' | 'admin'): Promise<void> {
    const account = DEMO_ACCOUNTS.find((item) => item.role === role);
    const login = firstValueFrom(TestBed.inject(AuthService).login({
      email: account?.email ?? '',
      password: account?.password ?? '',
      remember: false,
    }));
    await settle(harness, http, 2);
    await login;
  }

  it('lets admins approve a pending library from the moderation queue', async () => {
    await signIn('admin');
    await harness.navigateByUrl('/admin/libraries');
    await settle(harness, http);
    expect(el().textContent).toContain('Library approval');
    const pending = el().querySelectorAll('tbody tr').length;
    expect(pending).toBeGreaterThan(0);

    const approve = el().querySelector<HTMLButtonElement>('tbody tr .btn--primary');
    if (!approve) throw new Error('Pending library approval action is missing');
    approve.click();
    await settle(harness, http, 2);
    expect(el().querySelectorAll('tbody tr').length).toBe(pending - 1);
  }, 20000);

  it('exposes owner profile and notification routes', async () => {
    await signIn('owner');
    await harness.navigateByUrl('/owner/profile');
    await settle(harness, http, 2);
    expect(el().querySelector('#pf-name')).not.toBeNull();
    expect(el().querySelector('#pf-exam')).toBeNull();

    await harness.navigateByUrl('/owner/notifications');
    await settle(harness, http, 2);
    expect(el().textContent).toContain('Notifications');
  }, 20000);

  it('supports the mock password-reset lifecycle and the guest recovery route', async () => {
    await harness.navigateByUrl('/auth/forgot-password');
    await settle(harness, http);
    expect(el().textContent).toContain('Forgot your password?');

    const auth = TestBed.inject(AuthService);
    const email = 'student@smartlibrary.in';
    const request = firstValueFrom(auth.requestPasswordReset(email));
    await settle(harness, http, 2);
    const { demoToken } = await request;
    expect(demoToken).toBeTruthy();

    const reset = firstValueFrom(auth.resetPassword(email, demoToken ?? '', 'Reset@12345'));
    await settle(harness, http, 2);
    await reset;

    const login = firstValueFrom(auth.login({ email, password: 'Reset@12345', remember: false }));
    await settle(harness, http, 2);
    expect((await login).email).toBe(email);
  }, 20000);

  it('lets signed-in students submit a review for moderation', async () => {
    await signIn('student');
    await harness.navigateByUrl('/libraries/gyan-deep-library');
    await settle(harness, http);
    const title = el().querySelector<HTMLInputElement>('.review-form input[formControlName="title"]');
    const comment = el().querySelector<HTMLTextAreaElement>('.review-form textarea[formControlName="comment"]');
    const submit = el().querySelector<HTMLButtonElement>('.review-form button[type="submit"]');
    if (!title || !comment || !submit) throw new Error('Review form controls are missing');
    title.value = 'A quiet and comfortable space';
    title.dispatchEvent(new Event('input'));
    comment.value = 'The desks are comfortable and the environment is quiet for focused study.';
    comment.dispatchEvent(new Event('input'));
    submit.click();
    await settle(harness, http, 2);
    expect(title.value).toBe('');
    expect(comment.value).toBe('');
  }, 20000);

  it('supports the mock email-verification link', async () => {
    await signIn('student');
    const auth = TestBed.inject(AuthService);
    const request = firstValueFrom(auth.resendVerificationEmail());
    await settle(harness, http, 2);
    const { demoUrl } = await request;
    expect(demoUrl).toBeTruthy();
    const segments = demoUrl?.split('/') ?? [];
    const id = decodeURIComponent(segments[2] ?? '');
    const hash = decodeURIComponent(segments[3] ?? '');
    await firstValueFrom(auth.verifyEmail(id, hash));
    expect(auth.user()?.emailVerifiedAt).toBeTruthy();
  }, 20000);
});
