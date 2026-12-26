import { BusinessInsight, OwnerWorkspace, SLOT_META, TimeSlot } from '../models';
import { addDays } from './date';
import { expiringWithoutRenewal, ownerOverview, revenueByLibrary, revenueByMonth, slotDemand } from './owner-analytics';

const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const CHURN_WINDOW_DAYS = 30;

/**
 * Plain, explainable rules over the owner's own booking data. Each insight states
 * the numbers it is based on — nothing here is model-generated.
 */
export function generateInsights(ws: OwnerWorkspace, today: string): BusinessInsight[] {
  if (!ws.libraries.length) return [];
  const insights: BusinessInsight[] = [];

  // 1. Revenue trend, month to date vs the whole of last month.
  const [prev, current] = revenueByMonth(ws.payments, today, 2);
  if (prev.amount > 0) {
    const change = Math.round(((current.amount - prev.amount) / prev.amount) * 100);
    insights.push({
      id: 'revenue-trend',
      icon: change >= 0 ? 'trending_up' : 'trending_down',
      tone: change >= 0 ? 'success' : 'warning',
      title: change >= 0 ? `Revenue is up ${change}% on ${prev.label}` : `Revenue is ${Math.abs(change)}% below ${prev.label} so far`,
      detail: `${INR.format(current.amount)} collected in ${current.label} (${current.bookings} payments) against ${INR.format(prev.amount)} in ${prev.label}.`,
    });
  }

  // 2. Occupancy today.
  const overview = ownerOverview(ws, today);
  if (overview.totalSeats > 0) {
    const low = overview.occupancyRate < 50;
    insights.push({
      id: 'occupancy',
      icon: 'event_seat',
      tone: low ? 'warning' : 'primary',
      title: `${overview.occupancyRate}% of seats are booked today`,
      detail: low
        ? `${overview.availableSeats} of ${overview.totalSeats} seats are free. A short-term offer on daily passes could fill them.`
        : `${overview.availableSeats} of ${overview.totalSeats} seats are still free across your libraries.`,
      action: { label: 'Open seat manager', link: '/owner/seats' },
    });
  }

  // 3. Memberships about to lapse without a renewal.
  const expiring = expiringWithoutRenewal(ws, today);
  if (expiring.length) {
    insights.push({
      id: 'expiring',
      icon: 'hourglass_bottom',
      tone: 'warning',
      title: `${expiring.length} membership${expiring.length === 1 ? '' : 's'} end within a week`,
      detail: 'None of these students has booked a renewal yet. A reminder now is the cheapest way to keep them.',
      action: { label: 'View students', link: '/owner/students' },
    });
  }

  // 4. Slot demand: the quietest slot among part-day slots.
  const demand = slotDemand(ws.bookings, today);
  const partDay: TimeSlot[] = ['morning', 'afternoon', 'evening'];
  const totalPart = partDay.reduce((s, k) => s + demand[k], 0);
  if (totalPart >= 3) {
    const quietest = partDay.reduce((a, b) => (demand[b] < demand[a] ? b : a));
    const busiest = partDay.reduce((a, b) => (demand[b] > demand[a] ? b : a));
    if (quietest !== busiest) {
      insights.push({
        id: 'slot-demand',
        icon: 'schedule',
        tone: 'accent',
        title: `${SLOT_META[quietest].label} is your quietest slot`,
        detail: `${demand[quietest]} current bookings for ${SLOT_META[quietest].label.toLowerCase()} against ${demand[busiest]} for ${SLOT_META[busiest].label.toLowerCase()}. Consider a lower price for this slot.`,
      });
    }
  }

  // 5. Revenue concentration across libraries.
  const byLibrary = revenueByLibrary(ws);
  const total = byLibrary.reduce((s, r) => s + r.amount, 0);
  if (byLibrary.length > 1 && total > 0) {
    const top = byLibrary[0];
    const share = Math.round((top.amount / total) * 100);
    const weakest = byLibrary[byLibrary.length - 1];
    insights.push({
      id: 'library-share',
      icon: 'storefront',
      tone: 'primary',
      title: `${top.library.name} earns ${share}% of your revenue`,
      detail: `${weakest.library.name} brings in the least (${INR.format(weakest.amount)}). Compare its prices and facilities with your top library.`,
      action: { label: 'Manage libraries', link: '/owner/libraries' },
    });
  }

  // 6. Students who have not booked recently.
  const cutoff = addDays(today, -CHURN_WINDOW_DAYS);
  const lapsed = ws.students.filter((s) => {
    const own = ws.bookings.filter((b) => b.userId === s.id && b.status !== 'cancelled');
    return own.length > 0 && own.every((b) => b.endDate < today && b.endDate >= cutoff);
  });
  if (lapsed.length) {
    insights.push({
      id: 'lapsed',
      icon: 'person_off',
      tone: 'danger',
      title: `${lapsed.length} student${lapsed.length === 1 ? '' : 's'} stopped booking this month`,
      detail: `Their last booking ended within the past ${CHURN_WINDOW_DAYS} days and they have nothing upcoming.`,
      action: { label: 'View students', link: '/owner/students' },
    });
  }

  // 7. Failed payments.
  const failed = ws.payments.filter((p) => p.status === 'failed' && p.createdAt.slice(0, 10) >= cutoff);
  if (failed.length) {
    insights.push({
      id: 'failed-payments',
      icon: 'credit_card_off',
      tone: 'warning',
      title: `${failed.length} payment${failed.length === 1 ? '' : 's'} failed in the last ${CHURN_WINDOW_DAYS} days`,
      detail: `${INR.format(failed.reduce((s, p) => s + p.amount, 0))} did not come through. UPI is usually the most reliable option for students.`,
    });
  }

  // 8. Premium seat uptake.
  const live = ws.bookings.filter((b) => b.status === 'confirmed');
  if (live.length >= 5) {
    const premium = live.filter((b) => b.seatCategory !== 'standard').length;
    const pct = Math.round((premium / live.length) * 100);
    insights.push({
      id: 'premium-uptake',
      icon: 'workspace_premium',
      tone: 'accent',
      title: `${pct}% of bookings are premium or cabin seats`,
      detail: pct >= 30
        ? 'Demand for better seats is strong. Converting a row of standard seats could raise revenue.'
        : 'Most students choose standard seats, so keep the premium surcharge modest.',
    });
  }

  return insights;
}

/** A short plain-language paragraph built from the same numbers. */
export function summarizeInsights(ws: OwnerWorkspace, today: string): string {
  const o = ownerOverview(ws, today);
  const trend = o.revenueChange === null ? '' : ` That is ${o.revenueChange >= 0 ? 'up' : 'down'} ${Math.abs(o.revenueChange)}% on last month.`;
  return `You run ${o.libraries} ${o.libraries === 1 ? 'library' : 'libraries'} with ${o.totalSeats} seats. ` +
    `${o.occupancyRate}% are booked today and ${o.activeMemberships} memberships are active. ` +
    `${INR.format(o.revenueThisMonth)} has been collected this month.${trend}`;
}
