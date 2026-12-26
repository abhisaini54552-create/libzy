import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { AppModule } from '../app.module';
import { DEMO_ACCOUNTS } from '../core/config/app.constants';
import { AuthService } from '../core/services/auth.service';
import { flushPending, settle } from '../testing/integration-helpers';

const TIMEOUT = 30000;

describe('Study tools (integration)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement;
  const text = (): string => el().textContent ?? '';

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

  it('answers a suggested question with a clearly labelled demo reply', async () => {
    await harness.navigateByUrl('/student/assistant');
    await settle(harness, http, 2);
    expect(text()).toContain('Demo mode: AI backend not connected.');
    const suggestion = el().querySelector<HTMLButtonElement>('.suggestion');
    expect(suggestion).not.toBeNull();
    suggestion?.click();
    await settle(harness, http, 4);
    expect(el().querySelectorAll('.msg--user').length).toBe(1);
    expect(text()).toContain('Demo reply · prewritten tip');
    expect(el().querySelector('app-rich-text h4')).not.toBeNull();
    expect(el().querySelectorAll('app-chat-history-list .item').length).toBe(1);
  }, TIMEOUT);

  it('ranks libraries with visible reasons', async () => {
    await harness.navigateByUrl('/student/assistant/matches');
    await settle(harness, http);
    expect(el().querySelectorAll('.match').length).toBe(6);
    expect(el().querySelectorAll('.reasons li').length).toBeGreaterThan(6);
    expect(text()).toContain('How the score works');
  }, TIMEOUT);

  it('builds this week\'s timetable and tracks completed sessions', async () => {
    await harness.navigateByUrl('/student/planner/week');
    await settle(harness, http);
    const blocks = el().querySelectorAll<HTMLButtonElement>('.block');
    expect(blocks.length).toBeGreaterThan(20);
    expect(text()).toContain('Built by the scheduler');
    blocks[0].click();
    await settle(harness, http, 2);
    expect(el().querySelectorAll('.block.is-done').length).toBe(1);
  }, TIMEOUT);

  it('adds a subject and a goal', async () => {
    await harness.navigateByUrl('/student/planner/subjects');
    await settle(harness, http);
    const before = el().querySelectorAll('.subjects .list-row').length;
    const name = el().querySelector<HTMLInputElement>('#sub-name');
    if (!name) throw new Error('Subject form missing');
    name.value = 'Environment';
    name.dispatchEvent(new Event('input'));
    el().querySelectorAll<HTMLFormElement>('form')[0].dispatchEvent(new Event('submit'));
    await settle(harness, http, 2);
    expect(el().querySelectorAll('.subjects .list-row').length).toBe(before + 1);

    await harness.navigateByUrl('/student/planner/goals');
    await settle(harness, http, 2);
    const goalsBefore = el().querySelectorAll('.goal').length;
    const title = el().querySelector<HTMLInputElement>('#goal-title');
    if (!title) throw new Error('Goal form missing');
    title.value = 'Revise Polity twice';
    title.dispatchEvent(new Event('input'));
    el().querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await settle(harness, http, 2);
    expect(el().querySelectorAll('.goal').length).toBe(goalsBefore + 1);
  }, TIMEOUT);
});
