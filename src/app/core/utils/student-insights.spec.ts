import { Booking, Membership, OwnerStudent, Payment } from '../models';
import { bookingHabits, reservedDays, studentNextSteps } from './student-insights';

const TODAY = '2026-12-23';

const booking = (id: string, startDate: string, endDate: string, extra: Partial<Booking> = {}): Booking =>
  ({ id, startDate, endDate, status: 'confirmed', slot: 'full-day', seatLabel: 'A1', libraryId: 'L1', libraryName: 'Gyan Deep', ...extra }) as Booking;
const payment = (bookingId: string, status: Payment['status']): Payment => ({ id: `${bookingId}-${status}`, bookingId, status }) as Payment;
const student = (extra: Partial<OwnerStudent> = {}): OwnerStudent =>
  ({ user: { preferences: { targetExam: 'UPSC' } }, status: 'none', currentMembership: null, ...extra }) as OwnerStudent;
const titles = (...args: Parameters<typeof studentNextSteps>): string[] => studentNextSteps(...args).map((s) => s.title);

describe('student insights', () => {
  it('counts overlapping days once and ignores cancelled bookings', () => {
    expect(reservedDays([
      booking('a', '2026-12-11', '2026-12-20'),
      booking('b', '2026-12-15', '2026-12-15'),
      booking('c', '2026-12-19', '2026-12-22'),
      booking('d', '2026-12-25', '2026-12-25'),
      booking('e', '2026-11-01', '2026-11-30', { status: 'cancelled' }),
    ])).toBe(13);
    expect(reservedDays([])).toBe(0);
  });

  it('ranks slots and libraries', () => {
    const habits = bookingHabits([
      booking('a', TODAY, TODAY),
      booking('b', TODAY, TODAY, { slot: 'morning', libraryName: 'Focus' }),
      booking('c', TODAY, TODAY),
    ]);
    expect(habits?.slots).toEqual([{ label: 'Full day', count: 2, percent: 67 }, { label: 'Morning', count: 1, percent: 33 }]);
    expect(habits?.libraries[0].label).toBe('Gyan Deep');
    expect(bookingHabits([booking('a', TODAY, TODAY, { status: 'cancelled' })])).toBeNull();
  });

  it('asks for a renewal only when none is booked', () => {
    const m = { libraryId: 'L1', libraryName: 'Gyan Deep', endDate: '2026-12-26' } as Membership;
    const s = student({ status: 'expiring', currentMembership: m });
    expect(titles(s, [], [], TODAY)).toContain('Ask about renewal now');
    const renewed = titles(s, [booking('n', '2026-12-27', '2027-01-25')], [], TODAY);
    expect(renewed).toContain('Renewal already booked');
    expect(renewed).not.toContain('Ask about renewal now');
  });

  it('flags a failed payment only until it is paid', () => {
    const b = [booking('a', '2026-12-01', '2026-12-02')];
    expect(titles(student(), b, [payment('a', 'failed')], TODAY)).toContain('Check a failed payment');
    expect(titles(student(), b, [payment('a', 'failed'), payment('a', 'success')], TODAY)).not.toContain('Check a failed payment');
  });
});
