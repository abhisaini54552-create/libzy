import { Booking, Library, MembershipPlan, StudyProgress } from '../models';
import { bookingTab, canCancel, normalizeBooking, slotsOverlap } from './booking';
import { addDays, daysBetween, formatDateRange, resolveRelativeDates } from './date';
import { buildIcs, toCsv } from './download';
import { calculateBookingPrice } from './pricing';
import { SEATS_PER_ROW, applyOccupancy, generateSeatLayout } from './seat-layout';
import { summarizeStudy } from './study';

const TODAY = '2026-12-22';

const plan: MembershipPlan = {
  id: 'lib-1-monthly',
  libraryId: 'lib-1',
  name: 'Monthly',
  duration: 'monthly',
  durationDays: 30,
  price: 2000,
  seatType: 'standard',
  features: [],
  popular: true,
};

function booking(overrides: Partial<Booking>): Booking {
  return {
    id: 'b1',
    code: 'SL-TEST01',
    userId: 'u1',
    libraryId: 'lib-1',
    libraryName: 'Test Library',
    librarySlug: 'test-library',
    libraryArea: 'Vijay Nagar',
    planId: plan.id,
    planName: plan.name,
    planDuration: 'monthly',
    seatId: 'lib-1-A1',
    seatLabel: 'A1',
    seatCategory: 'standard',
    slot: 'full-day',
    startDate: TODAY,
    endDate: addDays(TODAY, 29),
    status: 'confirmed',
    price: calculateBookingPrice(plan, 'full-day', 'standard'),
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('calculateBookingPrice', () => {
  it('adds 18% GST to a full-day standard seat', () => {
    expect(calculateBookingPrice(plan, 'full-day', 'standard')).toEqual({
      base: 2000,
      slotAdjustment: 0,
      seatSurcharge: 0,
      subtotal: 2000,
      gst: 360,
      total: 2360,
    });
  });

  it('discounts half-day slots and adds the seat surcharge on the slot price', () => {
    const price = calculateBookingPrice(plan, 'morning', 'premium');
    expect(price.slotAdjustment).toBe(-800); // 60% of 2000 = 1200
    expect(price.seatSurcharge).toBe(180); // 15% of 1200
    expect(price.subtotal).toBe(1380);
    expect(price.total).toBe(1380 + Math.round(1380 * 0.18));
  });
});

describe('date utils', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
  });

  it('formats single-day and multi-day ranges', () => {
    expect(formatDateRange(TODAY, TODAY)).toContain('2026');
    expect(formatDateRange('2026-12-10', '2027-01-08')).toMatch(/–/);
  });

  it('resolves @today offsets recursively', () => {
    const now = new Date(2026, 11, 22);
    const resolved = resolveRelativeDates({ a: '@today+3d', list: ['@today-1d', 'plain'], n: 4 }, now);
    expect(resolved).toEqual({ a: '2026-12-25', list: ['2026-12-21', 'plain'], n: 4 });
  });
});

describe('booking utils', () => {
  it('treats full-day as overlapping every slot', () => {
    expect(slotsOverlap('full-day', 'evening')).toBe(true);
    expect(slotsOverlap('morning', 'evening')).toBe(false);
  });

  it('assigns bookings to tabs', () => {
    expect(bookingTab(booking({ startDate: addDays(TODAY, 2) }), TODAY)).toBe('upcoming');
    expect(bookingTab(booking({}), TODAY)).toBe('active');
    expect(bookingTab(booking({ status: 'cancelled' }), TODAY)).toBe('cancelled');
    expect(bookingTab(booking({ startDate: '2026-11-01', endDate: '2026-11-30' }), TODAY)).toBe('past');
  });

  it('marks finished confirmed bookings completed', () => {
    expect(normalizeBooking(booking({ endDate: '2026-12-01' }), TODAY).status).toBe('completed');
  });

  it('allows cancelling only before the start date', () => {
    expect(canCancel(booking({ startDate: addDays(TODAY, 1) }), TODAY)).toBe(true);
    expect(canCancel(booking({}), TODAY)).toBe(false);
    expect(canCancel(booking({ startDate: addDays(TODAY, 1), status: 'cancelled' }), TODAY)).toBe(false);
  });
});

describe('seat layout', () => {
  const library = {
    id: 'lib-x',
    totalSeats: 72,
    availableSeats: 36,
    facilities: [],
  } as unknown as Library;

  it('is deterministic and sized to the library', () => {
    const a = generateSeatLayout(library);
    expect(a).toHaveLength(72);
    expect(generateSeatLayout(library)).toEqual(a);
    expect(a[0].label).toBe('A1');
    expect(a[0].category).toBe('premium');
    expect(a[1].category).toBe('standard');
    expect(a.at(-1)?.category).toBe('cabin');
    expect(a.filter((s) => s.row === 'A')).toHaveLength(SEATS_PER_ROW);
  });

  it('always marks seats booked by others as occupied', () => {
    const seats = generateSeatLayout(library);
    const target = seats.find((s) => s.status !== 'blocked');
    const result = applyOccupancy(seats, library, TODAY, 'morning', new Set([target?.id ?? '']));
    expect(result.find((s) => s.id === target?.id)?.status).toBe('occupied');
    expect(result.filter((s) => s.status === 'blocked').length).toBe(seats.filter((s) => s.status === 'blocked').length);
  });
});

describe('downloads', () => {
  it('escapes CSV cells', () => {
    expect(toCsv(['a', 'b'], [['x, y', 'say "hi"']])).toBe('a,b\r\n"x, y","say ""hi"""');
  });

  it('builds an all-day ICS event with an exclusive end date', () => {
    const ics = buildIcs(
      { uid: 'b1', title: 'Seat A1', description: 'Plan; slot', location: 'Indore, MP', startDate: '2026-12-22', endDate: '2026-12-31' },
      new Date(Date.UTC(2026, 11, 1)),
    );
    expect(ics).toContain('DTSTART;VALUE=DATE:20261222');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    expect(ics).toContain('DESCRIPTION:Plan\\; slot');
    expect(ics).toContain('LOCATION:Indore\\, MP');
  });
});

describe('summarizeStudy', () => {
  it('totals the last 7 days and counts the streak', () => {
    const progress: StudyProgress = {
      userId: 'u1',
      weeklyGoalHours: 20,
      sessions: [
        { date: TODAY, hours: 3 },
        { date: addDays(TODAY, -1), hours: 4 },
        { date: addDays(TODAY, -2), hours: 3 },
        { date: addDays(TODAY, -4), hours: 2 },
        { date: addDays(TODAY, -10), hours: 5 },
      ],
    };
    const s = summarizeStudy(progress, TODAY);
    expect(s.last7Days).toHaveLength(7);
    expect(s.last7Days.at(-1)?.date).toBe(TODAY);
    expect(s.weekTotal).toBe(12);
    expect(s.goalPercent).toBe(60);
    expect(s.streak).toBe(3);
    expect(s.totalHours).toBe(17);
  });
});
