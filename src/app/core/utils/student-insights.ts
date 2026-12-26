import { Booking, OwnerStudent, Payment, SLOT_META, TimeSlot } from '../models';
import { daysBetween, formatDate } from './date';

export interface StudentNextStep {
  icon: string;
  tone: 'primary' | 'accent' | 'success' | 'warning' | 'danger';
  title: string;
  detail: string;
}

export interface HabitRow {
  label: string;
  count: number;
  /** Share of all counted bookings, 0–100. */
  percent: number;
}

const LOYAL_BOOKINGS = 3;
const MAX_STEPS = 4;
const isPaidFor = (b: Booking): boolean => b.status === 'confirmed' || b.status === 'completed';

/** Distinct calendar days covered by confirmed and completed bookings. */
export function reservedDays(bookings: readonly Booking[]): number {
  const ranges = bookings.filter(isPaidFor).sort((a, b) => a.startDate.localeCompare(b.startDate));
  let days = 0;
  let coveredTo = '';
  for (const { startDate, endDate } of ranges) {
    if (coveredTo && endDate <= coveredTo) continue;
    days += coveredTo && startDate <= coveredTo ? daysBetween(coveredTo, endDate) : daysBetween(startDate, endDate) + 1;
    coveredTo = endDate;
  }
  return days;
}

/** Which slots and libraries a student books most; null before their first paid booking. */
export function bookingHabits(bookings: readonly Booking[]): { slots: HabitRow[]; libraries: HabitRow[] } | null {
  const counted = bookings.filter(isPaidFor);
  if (!counted.length) return null;
  const rank = (labelOf: (b: Booking) => string): HabitRow[] => {
    const counts = new Map<string, number>();
    for (const b of counted) counts.set(labelOf(b), (counts.get(labelOf(b)) ?? 0) + 1);
    return [...counts]
      .map(([label, count]) => ({ label, count, percent: Math.round((count / counted.length) * 100) }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  };
  return { slots: rank((b) => SLOT_META[b.slot as TimeSlot].label), libraries: rank((b) => b.libraryName) };
}

/** Rule-based follow-ups for the owner, most urgent first. */
export function studentNextSteps(
  student: OwnerStudent,
  bookings: readonly Booking[],
  payments: readonly Payment[],
  today: string,
): StudentNextStep[] {
  const steps: StudentNextStep[] = [];
  const m = student.currentMembership;

  const pending = bookings.filter((b) => b.status === 'pending_payment').length;
  if (pending) {
    steps.push({ icon: 'hourglass_top', tone: 'danger', title: 'Follow up on a pending payment', detail: `${pending} ${pending === 1 ? 'booking is' : 'bookings are'} waiting for payment.` });
  }

  const paid = new Set(payments.filter((p) => p.status === 'success').map((p) => p.bookingId));
  const open = new Set(bookings.filter((b) => b.status !== 'cancelled' && b.status !== 'pending_payment').map((b) => b.id));
  if (payments.some((p) => p.status === 'failed' && open.has(p.bookingId) && !paid.has(p.bookingId))) {
    steps.push({ icon: 'credit_card_off', tone: 'warning', title: 'Check a failed payment', detail: 'A payment failed and has not been completed since.' });
  }

  const renewed = !!m && bookings.some((b) => b.libraryId === m.libraryId && b.startDate > m.endDate && b.status === 'confirmed');
  if (m && renewed) {
    steps.push({ icon: 'verified', tone: 'success', title: 'Renewal already booked', detail: `The next booking at ${m.libraryName} is confirmed.` });
  } else if (m && student.status === 'expiring') {
    steps.push({ icon: 'alarm', tone: 'warning', title: 'Ask about renewal now', detail: `The plan ends on ${formatDate(m.endDate)} and no renewal is booked.` });
  } else if (m) {
    steps.push({ icon: 'event_repeat', tone: 'primary', title: 'Plan the renewal', detail: `The plan runs until ${formatDate(m.endDate)}. A reminder in the last week works well.` });
  } else if (student.status === 'expired') {
    steps.push({ icon: 'replay', tone: 'warning', title: 'Win them back', detail: 'No membership is running today. Offer a seat they have used before.' });
  } else {
    steps.push({ icon: 'workspace_premium', tone: 'primary', title: 'Suggest a membership', detail: 'They have only bought short passes so far.' });
  }

  const next = bookings
    .filter((b) => b.status === 'confirmed' && b.startDate > today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  if (next) {
    steps.push({ icon: 'event_upcoming', tone: 'accent', title: 'Prepare for the next visit', detail: `Seat ${next.seatLabel} at ${next.libraryName} on ${formatDate(next.startDate)}.` });
  }

  if (bookings.filter(isPaidFor).length >= LOYAL_BOOKINGS) {
    steps.push({ icon: 'star', tone: 'success', title: 'Ask for a review', detail: 'A returning student is a good person to ask for feedback.' });
  }
  if (!student.user.preferences?.targetExam) {
    steps.push({ icon: 'school', tone: 'primary', title: 'Ask what they are preparing for', detail: 'Their target exam is not on the profile yet.' });
  }
  return steps.slice(0, MAX_STEPS);
}
