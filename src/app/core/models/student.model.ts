import { TimeSlot } from './booking.model';
import { PlanDuration, SeatType } from './membership.model';

export type MembershipStatus = 'active' | 'expired' | 'cancelled';

export interface Membership {
  id: string;
  userId: string;
  bookingId: string;
  libraryId: string;
  libraryName: string;
  librarySlug: string;
  libraryArea: string;
  planId: string;
  planName: string;
  duration: PlanDuration;
  seatType: SeatType;
  seatLabel: string;
  slot: TimeSlot;
  startDate: string;
  endDate: string;
  status: MembershipStatus;
  autoRenew: boolean;
  amountPaid: number;
}

export type NotificationType = 'booking' | 'payment' | 'membership' | 'reminder' | 'system';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  link?: string;
}

export const NOTIFICATION_ICON: Readonly<Record<NotificationType, { icon: string; tone: 'primary' | 'accent' | 'success' | 'warning' | 'neutral' }>> = {
  booking: { icon: 'event_seat', tone: 'primary' },
  payment: { icon: 'payments', tone: 'success' },
  membership: { icon: 'workspace_premium', tone: 'accent' },
  reminder: { icon: 'alarm', tone: 'warning' },
  system: { icon: 'campaign', tone: 'neutral' },
};

export interface StudySession {
  date: string;
  hours: number;
}

export interface StudyProgress {
  userId: string;
  weeklyGoalHours: number;
  sessions: StudySession[];
}
