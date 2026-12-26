export type PlanDuration = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type SeatType = 'standard' | 'reserved';

export interface MembershipPlan {
  id: string;
  libraryId: string;
  name: string;
  duration: PlanDuration;
  durationDays: number;
  price: number;
  /** Undiscounted price, shown struck through when present. */
  originalPrice?: number;
  seatType: SeatType;
  features: string[];
  popular: boolean;
}

export const PLAN_DURATION_LABEL: Readonly<Record<PlanDuration, string>> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  quarterly: '3 months',
  yearly: 'year',
};
