import { Booking, Seat } from './booking.model';
import { DayOfWeek, Facility, GeoLocation, Library, OpeningHours } from './library.model';
import { Membership } from './student.model';
import { Payment } from './payment.model';
import { User } from './user.model';

/** Editable fields of a library listing (everything the owner controls). */
export interface LibraryDraft {
  name: string;
  description: string;
  phone: string;
  email: string;
  address: Library['address'];
  location: GeoLocation;
  facilities: Facility[];
  openingHours: OpeningHours[];
  isOpen24x7: boolean;
  totalSeats: number;
  pricePerDay: number;
  pricePerMonth: number;
  coverImage: string;
  images: string[];
  tags: string[];
}

/** A library's customised seat plan; libraries without one use the generated default. */
export interface SeatLayoutRecord {
  id: string;
  libraryId: string;
  seats: Seat[];
  updatedAt: string;
}

/** Everything the owner pages compute from. Maps to Laravel `/api/owners/me/*`. */
export interface OwnerWorkspace {
  libraries: Library[];
  bookings: Booking[];
  payments: Payment[];
  memberships: Membership[];
  students: User[];
}

export type StudentMembershipStatus = 'active' | 'expiring' | 'expired' | 'none';

export interface OwnerStudent {
  user: User;
  libraryIds: string[];
  libraryNames: string[];
  status: StudentMembershipStatus;
  currentMembership: Membership | null;
  bookingsCount: number;
  totalPaid: number;
  lastBookingAt: string | null;
}

export interface RevenuePoint {
  key: string;
  label: string;
  amount: number;
  bookings: number;
}

export interface ActivityItem {
  id: string;
  icon: string;
  tone: 'primary' | 'accent' | 'success' | 'warning' | 'danger' | 'neutral';
  text: string;
  at: string;
  link?: string;
}

export interface BusinessInsight {
  id: string;
  icon: string;
  tone: 'primary' | 'accent' | 'success' | 'warning' | 'danger';
  title: string;
  detail: string;
  action?: { label: string; link: string };
}

export interface InsightReport {
  insights: BusinessInsight[];
  /** 'rules' = computed in the app from booking data; 'ai' = written by the AI service. */
  source: 'rules' | 'ai';
  summary?: string;
}

export const WEEK_DAYS: readonly DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const STUDENT_STATUS_META: Readonly<Record<StudentMembershipStatus, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }>> = {
  active: { label: 'Active member', tone: 'success' },
  expiring: { label: 'Expiring soon', tone: 'warning' },
  expired: { label: 'Expired', tone: 'danger' },
  none: { label: 'Day passes only', tone: 'neutral' },
};

export interface OwnerStudentFilter {
  q: string;
  libraryId: string | 'all';
  status: StudentMembershipStatus | 'all';
}
