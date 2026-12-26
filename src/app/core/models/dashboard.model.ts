import { Tone } from './ui.model';
import { UserRole } from './user.model';

export type MetricFormat = 'number' | 'currency' | 'percent';

export interface StatMetric {
  id: string;
  label: string;
  value: number;
  format: MetricFormat;
  icon: string;
  tone: Tone;
  /** Percentage change versus the previous period. */
  trend?: number;
  caption?: string;
  suffix?: string;
}

export type DashboardStatsResponse = Record<UserRole, StatMetric[]>;
