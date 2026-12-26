import { Booking, Library, Membership, OwnerWorkspace, Payment, Seat, User } from '../models';
import { generateInsights, summarizeInsights } from './business-insights';
import {
  expiringWithoutRenewal,
  filterStudents,
  occupiedSeats,
  ownerOverview,
  revenueByLibrary,
  revenueByMonth,
  scopeWorkspace,
  slotDemand,
  studentRoster,
} from './owner-analytics';
import { addSeats, nextRow, removeSeat, setRowStatus, updateSeat } from './seat-editor';

const TODAY = '2026-12-15';

function library(id: string, seats: number): Library {
  return {
    id, slug: id, name: `Library ${id}`, ownerId: 'o1', description: '', address: { line1: '', area: 'Vijay Nagar', city: 'Indore', state: 'MP', pincode: '452010' },
    location: { lat: 22.7, lng: 75.8 }, coverImage: '', images: [], rating: 4.5, reviewCount: 3, pricePerDay: 80, pricePerMonth: 1500,
    totalSeats: seats, availableSeats: seats, facilities: [], openingHours: [], isOpen24x7: false, isVerified: true, isFeatured: false,
    phone: '9876543210', email: 'lib@example.com', tags: [],
  };
}

function booking(id: string, userId: string, libraryId: string, start: string, end: string, extra: Partial<Booking> = {}): Booking {
  return {
    id, code: id.toUpperCase(), userId, libraryId, libraryName: `Library ${libraryId}`, librarySlug: libraryId, libraryArea: 'Vijay Nagar',
    planId: 'p', planName: 'Monthly', planDuration: 'monthly', seatId: `${libraryId}-A${id.length}`, seatLabel: 'A1', seatCategory: 'standard',
    slot: 'full-day', startDate: start, endDate: end, status: 'confirmed',
    price: { base: 1500, slotAdjustment: 0, seatSurcharge: 0, subtotal: 1500, gst: 270, total: 1770 }, createdAt: `${start}T09:00:00`, ...extra,
  };
}

function payment(id: string, bookingId: string, userId: string, amount: number, createdAt: string, status: Payment['status'] = 'success'): Payment {
  return { id, userId, bookingId, description: '', amount, currency: 'INR', method: 'upi', methodLabel: 'UPI', status, gatewayRef: 'x', createdAt };
}

function membership(id: string, userId: string, libraryId: string, start: string, end: string): Membership {
  return {
    id, userId, bookingId: 'b', libraryId, libraryName: '', librarySlug: '', libraryArea: '', planId: 'p', planName: 'Monthly', duration: 'monthly',
    seatType: 'standard', seatLabel: 'A1', slot: 'full-day', startDate: start, endDate: end, status: 'active', autoRenew: false, amountPaid: 1500,
  };
}

const user = (id: string, name: string, phone: string): User => ({ id, name, email: `${id}@example.com`, phone, role: 'student', city: 'Indore', createdAt: '2026-01-01' });

function workspace(): OwnerWorkspace {
  const bookings = [
    booking('b1', 'u1', 'L1', '2026-12-01', '2026-12-30'),
    booking('bb2', 'u2', 'L1', '2026-12-10', '2026-12-20', { slot: 'morning', seatCategory: 'premium' }),
    booking('bbb3', 'u3', 'L2', '2026-11-01', '2026-11-30'),
    booking('bbbb4', 'u2', 'L2', '2026-12-15', '2026-12-15', { status: 'cancelled' }),
  ];
  return {
    libraries: [library('L1', 10), library('L2', 5)],
    bookings,
    payments: [
      payment('p1', 'b1', 'u1', 1770, '2026-12-01T09:00:00'),
      payment('p2', 'bb2', 'u2', 900, '2026-12-10T09:00:00'),
      payment('p3', 'bbb3', 'u3', 2000, '2026-11-01T09:00:00'),
      payment('p4', 'bbbb4', 'u2', 100, '2026-12-14T09:00:00', 'failed'),
    ],
    memberships: [membership('m1', 'u1', 'L1', '2026-12-01', '2026-12-30'), membership('m2', 'u2', 'L1', '2026-12-10', '2026-12-20')],
    students: [user('u1', 'Aarav Sharma', '9826012345'), user('u2', 'Isha Verma', '9893054321'), user('u3', 'Rohan Patel', '9111122222')],
  };
}

describe('owner analytics', () => {
  it('computes the overview from bookings, memberships and payments', () => {
    const o = ownerOverview(workspace(), TODAY);
    expect(o.libraries).toBe(2);
    expect(o.totalSeats).toBe(15);
    expect(o.bookingsToday).toBe(2);
    expect(o.availableSeats).toBe(13);
    expect(o.occupancyRate).toBe(13);
    expect(o.activeMemberships).toBe(2);
    expect(o.revenueThisMonth).toBe(2670);
    expect(o.revenueChange).toBe(34);
  });

  it('groups successful payments by month and by library', () => {
    const months = revenueByMonth(workspace().payments, TODAY, 3);
    expect(months.map((m) => m.amount)).toEqual([0, 2000, 2670]);
    const byLib = revenueByLibrary(workspace());
    expect(byLib[0].library.id).toBe('L1');
    expect(byLib[0].amount).toBe(2670);
  });

  it('scopes to one library and counts occupancy and slot demand', () => {
    const scoped = scopeWorkspace(workspace(), 'L2');
    expect(scoped.libraries.length).toBe(1);
    expect(scoped.payments.map((p) => p.id)).toEqual(['p3', 'p4']);
    expect(occupiedSeats(workspace().bookings, 'L1', TODAY)).toBe(2);
    expect(slotDemand(workspace().bookings, TODAY)).toEqual({ 'full-day': 1, morning: 1, afternoon: 0, evening: 0 });
  });

  it('builds the student roster with membership status and totals', () => {
    const roster = studentRoster(workspace(), TODAY);
    const isha = roster.find((s) => s.user.id === 'u2');
    expect(isha?.status).toBe('expiring');
    expect(isha?.totalPaid).toBe(900);
    expect(roster.find((s) => s.user.id === 'u1')?.status).toBe('active');
    expect(roster.find((s) => s.user.id === 'u3')?.status).toBe('none');
    expect(filterStudents(roster, { q: '98930', libraryId: 'all', status: 'all' }).map((s) => s.user.id)).toEqual(['u2']);
    expect(filterStudents(roster, { q: '', libraryId: 'L2', status: 'all' }).length).toBe(2);
    expect(filterStudents(roster, { q: 'rohan', libraryId: 'all', status: 'none' }).length).toBe(1);
  });

  it('finds memberships ending within a week without a renewal', () => {
    expect(expiringWithoutRenewal(workspace(), TODAY).map((m) => m.id)).toEqual(['m2']);
  });
});

describe('business insight rules', () => {
  it('explains revenue, occupancy, expiring memberships and failed payments with numbers', () => {
    const insights = generateInsights(workspace(), TODAY);
    const ids = insights.map((i) => i.id);
    expect(ids).toContain('revenue-trend');
    expect(ids).toContain('occupancy');
    expect(ids).toContain('expiring');
    expect(ids).toContain('failed-payments');
    expect(ids).toContain('library-share');
    expect(insights.find((i) => i.id === 'revenue-trend')?.title).toContain('up 34%');
    expect(summarizeInsights(workspace(), TODAY)).toContain('2 libraries with 15 seats');
  });

  it('returns nothing when the owner has no libraries', () => {
    expect(generateInsights({ libraries: [], bookings: [], payments: [], memberships: [], students: [] }, TODAY)).toEqual([]);
  });
});

describe('seat editor', () => {
  const base: Seat[] = addSeats([], 'L1', 'A', 3, 'standard');

  it('adds numbered seats and finds the next row', () => {
    expect(base.map((s) => s.label)).toEqual(['A1', 'A2', 'A3']);
    const more = addSeats(base, 'L1', 'a', 2, 'cabin');
    expect(more.map((s) => s.label)).toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);
    expect(more[4].features).toContain('Private cabin');
    expect(nextRow(more)).toBe('B');
    expect(nextRow([])).toBe('A');
  });

  it('updates, blocks and removes seats without mutating the input', () => {
    const premium = updateSeat(base, 'L1-A1', { category: 'premium' });
    expect(premium[0].category).toBe('premium');
    expect(base[0].category).toBe('standard');
    expect(setRowStatus(base, 'A', true).every((s) => s.status === 'blocked')).toBe(true);
    expect(removeSeat(base, 'L1-A2').map((s) => s.label)).toEqual(['A1', 'A3']);
  });
});
