import { MembershipPlan, PriceBreakdown, SEAT_CATEGORY_META, SLOT_META, SeatCategory, TimeSlot } from '../models';

export const GST_RATE = 0.18;

/**
 * Booking price: plan price, adjusted for a half-day slot, plus a seat-category
 * surcharge, plus 18% GST. Mirrors what the Laravel API should compute server-side.
 */
export function calculateBookingPrice(plan: MembershipPlan, slot: TimeSlot, category: SeatCategory): PriceBreakdown {
  const base = plan.price;
  const slotPrice = Math.round(base * SLOT_META[slot].priceFactor);
  const seatSurcharge = Math.round(slotPrice * SEAT_CATEGORY_META[category].surchargeRate);
  const subtotal = slotPrice + seatSurcharge;
  const gst = Math.round(subtotal * GST_RATE);
  return { base, slotAdjustment: slotPrice - base, seatSurcharge, subtotal, gst, total: subtotal + gst };
}
