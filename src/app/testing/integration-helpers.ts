import { HttpTestingController } from '@angular/common/http/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import assistantDemo from '../../assets/mock-data/assistant-demo.json';
import bookings from '../../assets/mock-data/bookings.json';
import dashboardStats from '../../assets/mock-data/dashboard-stats.json';
import libraries from '../../assets/mock-data/libraries.json';
import plans from '../../assets/mock-data/membership-plans.json';
import memberships from '../../assets/mock-data/memberships.json';
import notifications from '../../assets/mock-data/notifications.json';
import payments from '../../assets/mock-data/payments.json';
import reviews from '../../assets/mock-data/reviews.json';
import seatLayouts from '../../assets/mock-data/seat-layouts.json';
import studyLogs from '../../assets/mock-data/study-logs.json';
import studyPlans from '../../assets/mock-data/study-plans.json';
import studyProgress from '../../assets/mock-data/study-progress.json';
import testimonials from '../../assets/mock-data/testimonials.json';
import users from '../../assets/mock-data/users.json';

/** The real fixtures from src/assets/mock-data, keyed by file name. */
export const FIXTURES: Readonly<Record<string, unknown>> = {
  'assistant-demo.json': assistantDemo,
  'bookings.json': bookings,
  'dashboard-stats.json': dashboardStats,
  'libraries.json': libraries,
  'membership-plans.json': plans,
  'memberships.json': memberships,
  'notifications.json': notifications,
  'payments.json': payments,
  'reviews.json': reviews,
  'seat-layouts.json': seatLayouts,
  'study-logs.json': studyLogs,
  'study-plans.json': studyPlans,
  'study-progress.json': studyProgress,
  'testimonials.json': testimonials,
  'users.json': users,
};

/** Serves fixtures for every pending mock request and waits out the simulated latency. */
export async function settle(harness: RouterTestingHarness, http: HttpTestingController, rounds = 6): Promise<void> {
  for (let round = 0; round < rounds; round++) {
    flushPending(http);
    await new Promise((r) => setTimeout(r, 450)); // mock latency
    await harness.fixture.whenStable();
  }
}

export function flushPending(http: HttpTestingController): void {
  for (const req of http.match(() => true)) {
    const file = req.request.url.split('/').pop() ?? '';
    req.flush(FIXTURES[file] ?? null);
  }
}
