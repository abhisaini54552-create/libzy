import {
  ActivityItem,
  Booking,
  Library,
  Membership,
  OwnerStudent,
  OwnerStudentFilter,
  OwnerWorkspace,
  Payment,
  RevenuePoint,
  StudentMembershipStatus,
  TimeSlot,
} from '../models';
import { addDays, daysBetween, parseIsoDate } from './date';

const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short' });
const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export const EXPIRING_WINDOW_DAYS = 7;

const isLive = (b: Booking): boolean => b.status === 'confirmed' || b.status === 'pending_payment' || b.status === 'completed';
const covers = (b: Booking, date: string): boolean => b.startDate <= date && b.endDate >= date;

/** Restricts a workspace to one library ('all' keeps everything). */
export function scopeWorkspace(ws: OwnerWorkspace, libraryId: string | 'all'): OwnerWorkspace {
  if (libraryId === 'all') return ws;
  const bookings = ws.bookings.filter((b) => b.libraryId === libraryId);
  const bookingIds = new Set(bookings.map((b) => b.id));
  const userIds = new Set(bookings.map((b) => b.userId));
  return {
    libraries: ws.libraries.filter((l) => l.id === libraryId),
    bookings,
    payments: ws.payments.filter((p) => bookingIds.has(p.bookingId)),
    memberships: ws.memberships.filter((m) => m.libraryId === libraryId),
    students: ws.students.filter((s) => userIds.has(s.id)),
  };
}

/** Seats with a confirmed booking covering `date` (any slot), per library. */
export function occupiedSeats(bookings: readonly Booking[], libraryId: string, date: string): number {
  return new Set(
    bookings.filter((b) => b.libraryId === libraryId && b.status === 'confirmed' && covers(b, date)).map((b) => b.seatId),
  ).size;
}

export interface OwnerOverview {
  libraries: number;
  students: number;
  activeMemberships: number;
  bookingsToday: number;
  totalSeats: number;
  availableSeats: number;
  occupancyRate: number;
  revenueThisMonth: number;
  revenueChange: number | null;
}

export function ownerOverview(ws: OwnerWorkspace, today: string): OwnerOverview {
  const totalSeats = ws.libraries.reduce((sum, l) => sum + l.totalSeats, 0);
  const occupied = ws.libraries.reduce((sum, l) => sum + occupiedSeats(ws.bookings, l.id, today), 0);
  const months = revenueByMonth(ws.payments, today, 2);
  const [last, current] = months;
  return {
    libraries: ws.libraries.length,
    students: new Set(ws.bookings.filter(isLive).map((b) => b.userId)).size,
    activeMemberships: ws.memberships.filter((m) => m.status === 'active' && m.startDate <= today).length,
    bookingsToday: ws.bookings.filter((b) => b.status === 'confirmed' && covers(b, today)).length,
    totalSeats,
    availableSeats: Math.max(0, totalSeats - occupied),
    occupancyRate: totalSeats ? Math.round((occupied / totalSeats) * 100) : 0,
    revenueThisMonth: current.amount,
    revenueChange: last.amount ? Math.round(((current.amount - last.amount) / last.amount) * 100) : null,
  };
}

/** Successful payments per calendar month, oldest first, ending with the current month. */
export function revenueByMonth(payments: readonly Payment[], today: string, months = 6): RevenuePoint[] {
  const now = parseIsoDate(today);
  const points: RevenuePoint[] = Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: MONTH.format(d), amount: 0, bookings: 0 };
  });
  const byKey = new Map(points.map((p) => [p.key, p]));
  for (const p of payments) {
    if (p.status !== 'success') continue;
    const point = byKey.get(p.createdAt.slice(0, 7));
    if (point) {
      point.amount += p.amount;
      point.bookings += 1;
    }
  }
  return points;
}

export function revenueByLibrary(ws: OwnerWorkspace): Array<{ library: Library; amount: number }> {
  const libraryOf = new Map(ws.bookings.map((b) => [b.id, b.libraryId]));
  const totals = new Map<string, number>();
  for (const p of ws.payments) {
    if (p.status !== 'success') continue;
    const lib = libraryOf.get(p.bookingId);
    if (lib) totals.set(lib, (totals.get(lib) ?? 0) + p.amount);
  }
  return ws.libraries.map((library) => ({ library, amount: totals.get(library.id) ?? 0 })).sort((a, b) => b.amount - a.amount);
}

/** Bookings covering today or later, by time slot. */
export function slotDemand(bookings: readonly Booking[], today: string): Record<TimeSlot, number> {
  const counts: Record<TimeSlot, number> = { 'full-day': 0, morning: 0, afternoon: 0, evening: 0 };
  for (const b of bookings) if (b.status === 'confirmed' && b.endDate >= today) counts[b.slot]++;
  return counts;
}

/** New memberships started each month, and memberships active at the end of each month. */
export function membershipTrend(memberships: readonly Membership[], today: string, months = 6): Array<{ label: string; started: number; active: number }> {
  const now = parseIsoDate(today);
  return Array.from({ length: months }, (_, i) => {
    const first = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const key = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`;
    const end = i === months - 1 ? today : `${key}-${String(last.getDate()).padStart(2, '0')}`;
    const valid = memberships.filter((m) => m.status !== 'cancelled');
    return {
      label: MONTH.format(first),
      started: valid.filter((m) => m.startDate.startsWith(key)).length,
      active: valid.filter((m) => m.startDate <= end && m.endDate >= end).length,
    };
  });
}

export function studentRoster(ws: OwnerWorkspace, today: string): OwnerStudent[] {
  const libName = new Map(ws.libraries.map((l) => [l.id, l.name]));
  const paidByBooking = new Map(ws.payments.filter((p) => p.status === 'success').map((p) => [p.bookingId, p.amount]));
  return ws.students
    .map((user) => {
      const bookings = ws.bookings.filter((b) => b.userId === user.id);
      const memberships = ws.memberships
        .filter((m) => m.userId === user.id && m.status !== 'cancelled')
        .sort((a, b) => b.endDate.localeCompare(a.endDate));
      const current = memberships.find((m) => m.startDate <= today && m.endDate >= today) ?? null;
      let status: StudentMembershipStatus = 'none';
      if (current) status = daysBetween(today, current.endDate) < EXPIRING_WINDOW_DAYS ? 'expiring' : 'active';
      else if (memberships.length) status = 'expired';
      const libraryIds = [...new Set(bookings.map((b) => b.libraryId))];
      return {
        user,
        libraryIds,
        libraryNames: libraryIds.map((id) => libName.get(id) ?? ''),
        status,
        currentMembership: current,
        bookingsCount: bookings.length,
        totalPaid: bookings.reduce((sum, b) => sum + (paidByBooking.get(b.id) ?? 0), 0),
        lastBookingAt: bookings.map((b) => b.createdAt).sort().at(-1) ?? null,
      };
    })
    .sort((a, b) => a.user.name.localeCompare(b.user.name));
}

export function recentActivity(ws: OwnerWorkspace, limit = 8): ActivityItem[] {
  const name = new Map(ws.students.map((s) => [s.id, s.name]));
  const bookingById = new Map(ws.bookings.map((b) => [b.id, b]));
  const items: ActivityItem[] = [];
  for (const b of ws.bookings) {
    const who = name.get(b.userId) ?? 'A student';
    items.push({
      id: `b-${b.id}`,
      icon: b.status === 'cancelled' ? 'event_busy' : 'event_seat',
      tone: b.status === 'cancelled' ? 'danger' : 'primary',
      text: b.status === 'cancelled'
        ? `${who} cancelled seat ${b.seatLabel} at ${b.libraryName}`
        : `${who} booked seat ${b.seatLabel} at ${b.libraryName} (${b.planName})`,
      at: b.createdAt,
      link: `/owner/students/${b.userId}`,
    });
  }
  for (const p of ws.payments) {
    const b = bookingById.get(p.bookingId);
    const who = name.get(p.userId) ?? 'A student';
    if (p.status === 'failed') {
      items.push({ id: `p-${p.id}`, icon: 'error', tone: 'warning', text: `Payment of ${INR.format(p.amount)} by ${who} failed`, at: p.createdAt });
    } else if (p.status === 'success') {
      items.push({ id: `p-${p.id}`, icon: 'payments', tone: 'success', text: `${INR.format(p.amount)} received from ${who}${b ? ` for ${b.libraryName}` : ''}`, at: p.createdAt });
    }
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** Active memberships ending within the window whose student has not booked a renewal. */
export function expiringWithoutRenewal(ws: OwnerWorkspace, today: string, windowDays = EXPIRING_WINDOW_DAYS): Membership[] {
  const limit = addDays(today, windowDays);
  return ws.memberships.filter((m) => {
    if (m.status !== 'active' || m.endDate < today || m.endDate > limit) return false;
    return !ws.bookings.some((b) => b.userId === m.userId && b.libraryId === m.libraryId && b.startDate > m.endDate && b.status !== 'cancelled');
  });
}

/** Search by name, email or phone (digits), then filter by library and membership status. */
export function filterStudents(roster: readonly OwnerStudent[], filter: OwnerStudentFilter): OwnerStudent[] {
  const q = filter.q.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  return roster.filter((s) => {
    if (filter.libraryId !== 'all' && !s.libraryIds.includes(filter.libraryId)) return false;
    if (filter.status !== 'all' && s.status !== filter.status) return false;
    if (!q) return true;
    return (
      s.user.name.toLowerCase().includes(q) ||
      s.user.email.toLowerCase().includes(q) ||
      (digits.length >= 3 && s.user.phone.includes(digits))
    );
  });
}
