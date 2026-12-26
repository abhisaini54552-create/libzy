import { ChartConfiguration } from 'chart.js';
import { RevenuePoint, SLOT_META, TimeSlot } from '../models';

const PRIMARY = '#2563EB';
const ACCENT = '#14B8A6';
const GRID = '#E2E8F0';
export const CHART_PALETTE = ['#2563EB', '#14B8A6', '#F59E0B', '#8B5CF6', '#EF4444', '#0EA5E9', '#64748B'];

const compactInr = (value: number | string): string => {
  const n = Number(value);
  if (n >= 100_000) return `₹${(n / 100_000).toFixed(1)}L`;
  if (n >= 1000) return `₹${Number((n / 1000).toFixed(1))}k`;
  return `₹${n}`;
};
const fullInr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function revenueLineChart(points: readonly RevenuePoint[]): ChartConfiguration {
  return {
    type: 'line',
    data: {
      labels: points.map((p) => p.label),
      datasets: [{
        label: 'Revenue',
        data: points.map((p) => p.amount),
        borderColor: PRIMARY,
        backgroundColor: 'rgba(37, 99, 235, 0.12)',
        fill: true,
        tension: 0.35,
        pointRadius: 3,
      }],
    },
    options: {
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => fullInr.format(ctx.parsed.y ?? 0) } } },
      scales: { y: { beginAtZero: true, grid: { color: GRID }, ticks: { callback: compactInr } }, x: { grid: { display: false } } },
    },
  };
}

export function horizontalBarChart(labels: string[], values: number[], money = true): ChartConfiguration {
  return {
    type: 'bar',
    data: { labels, datasets: [{ label: money ? 'Revenue' : 'Count', data: values, backgroundColor: PRIMARY, borderRadius: 4, maxBarThickness: 20 }] },
    options: {
      indexAxis: 'y',
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => (money ? fullInr.format(ctx.parsed.x ?? 0) : String(ctx.parsed.x)) } } },
      scales: { x: { beginAtZero: true, grid: { color: GRID }, ticks: money ? { callback: compactInr } : { precision: 0 } }, y: { grid: { display: false } } },
    },
  };
}

export function slotDoughnut(demand: Record<TimeSlot, number>): ChartConfiguration {
  const slots = Object.keys(demand) as TimeSlot[];
  const config: ChartConfiguration<'doughnut'> = {
    type: 'doughnut',
    data: {
      labels: slots.map((s) => SLOT_META[s].label),
      datasets: [{ data: slots.map((s) => demand[s]), backgroundColor: CHART_PALETTE.slice(0, slots.length), borderWidth: 0 }],
    },
    options: { cutout: '62%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } } } },
  };
  // Chart.js's per-type configs don't widen to the generic type; the shape is valid at runtime.
  return config as unknown as ChartConfiguration;
}

export function membershipTrendChart(rows: ReadonlyArray<{ label: string; started: number; active: number }>): ChartConfiguration {
  return {
    type: 'bar',
    data: {
      labels: rows.map((r) => r.label),
      datasets: [
        { label: 'New memberships', data: rows.map((r) => r.started), backgroundColor: PRIMARY, borderRadius: 4, maxBarThickness: 22 },
        { label: 'Active at month end', data: rows.map((r) => r.active), backgroundColor: ACCENT, borderRadius: 4, maxBarThickness: 22 },
      ],
    },
    options: {
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } } },
      scales: { y: { beginAtZero: true, grid: { color: GRID }, ticks: { precision: 0 } }, x: { grid: { display: false } } },
    },
  };
}
