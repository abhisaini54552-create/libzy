import { Booking, BookingTab, Membership, TimeSlot } from '../models';
import { todayIso } from './date';

export function slotsOverlap(a: TimeSlot, b: TimeSlot): boolean {
  return a === b || a === 'full-day' || b === 'full-day';
}

/** Confirmed bookings whose end date has passed are reported as completed. */
export function normalizeBooking(booking: Booking, today: string = todayIso()): Booking {
  return booking.status === 'confirmed' && booking.endDate < today ? { ...booking, status: 'completed' } : booking;
}

export function normalizeMembership(membership: Membership, today: string = todayIso()): Membership {
  return membership.status === 'active' && membership.endDate < today ? { ...membership, status: 'expired' } : membership;
}

export function bookingTab(booking: Booking, today: string = todayIso()): BookingTab {
  if (booking.status === 'cancelled') return 'cancelled';
  if (booking.status === 'completed' || booking.endDate < today) return 'past';
  if (booking.status === 'confirmed' && booking.startDate <= today) return 'active';
  return 'upcoming';
}

/** A booking can be cancelled until the day it starts. */
export function canCancel(booking: Booking, today: string = todayIso()): boolean {
  return (booking.status === 'confirmed' || booking.status === 'pending_payment') && booking.startDate > today;
}
