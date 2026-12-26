import { PlanDuration } from './membership.model';

export type TimeSlot = 'full-day' | 'morning' | 'afternoon' | 'evening';
export type SeatCategory = 'standard' | 'premium' | 'cabin';
export type SeatStatus = 'available' | 'occupied' | 'blocked';

export interface Seat {
  id: string;
  libraryId: string;
  label: string;
  row: string;
  number: number;
  category: SeatCategory;
  status: SeatStatus;
  features: string[];
}

export interface SeatLayout {
  libraryId: string;
  date: string;
  slot: TimeSlot;
  seatsPerRow: number;
  seats: Seat[];
}

export interface PriceBreakdown {
  base: number;
  slotAdjustment: number;
  seatSurcharge: number;
  subtotal: number;
  gst: number;
  total: number;
}

export type BookingStatus = 'pending_payment' | 'confirmed' | 'cancelled' | 'completed';

export interface Booking {
  id: string;
  code: string;
  userId: string;
  libraryId: string;
  libraryName: string;
  librarySlug: string;
  libraryArea: string;
  planId: string;
  planName: string;
  planDuration: PlanDuration;
  seatId: string;
  seatLabel: string;
  seatCategory: SeatCategory;
  slot: TimeSlot;
  /** ISO dates (YYYY-MM-DD), inclusive. */
  startDate: string;
  endDate: string;
  status: BookingStatus;
  price: PriceBreakdown;
  paymentId?: string;
  createdAt: string;
}

/** What the booking wizard submits. */
export interface BookingDraft {
  libraryId: string;
  planId: string;
  seatId: string;
  slot: TimeSlot;
  startDate: string;
}

export type BookingTab = 'upcoming' | 'active' | 'past' | 'cancelled';

export const SLOT_META: Readonly<Record<TimeSlot, { label: string; hours: string; icon: string; priceFactor: number }>> = {
  'full-day': { label: 'Full day', hours: 'All opening hours', icon: 'wb_sunny', priceFactor: 1 },
  morning: { label: 'Morning', hours: '6:00 AM – 12:00 PM', icon: 'wb_twilight', priceFactor: 0.6 },
  afternoon: { label: 'Afternoon', hours: '12:00 PM – 6:00 PM', icon: 'light_mode', priceFactor: 0.6 },
  evening: { label: 'Evening', hours: '6:00 PM – 11:00 PM', icon: 'nights_stay', priceFactor: 0.6 },
};

export const SEAT_CATEGORY_META: Readonly<Record<SeatCategory, { label: string; description: string; surchargeRate: number }>> = {
  standard: { label: 'Standard', description: 'Comfortable desk with reading lamp', surchargeRate: 0 },
  premium: { label: 'Premium', description: 'Window side, extra desk space', surchargeRate: 0.15 },
  cabin: { label: 'Cabin', description: 'Private partitioned cabin', surchargeRate: 0.35 },
};

export const BOOKING_STATUS_META: Readonly<Record<BookingStatus, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }>> = {
  pending_payment: { label: 'Payment pending', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  completed: { label: 'Completed', tone: 'neutral' },
};
