import { Component, computed, inject, signal } from '@angular/core';
import { of } from 'rxjs';
import { OwnerWorkspace, SLOT_META, TimeSlot } from '../../../core/models';
import { BusinessInsightsService } from '../../../core/services/owner/business-insights.service';
import { OwnerWorkspaceService } from '../../../core/services/owner/owner-workspace.service';
import { todayIso } from '../../../core/utils/date';
import { horizontalBarChart, membershipTrendChart, revenueLineChart, slotDoughnut } from '../../../core/utils/owner-charts';
import { membershipTrend, occupiedSeats, revenueByMonth, scopeWorkspace, slotDemand } from '../../../core/utils/owner-analytics';
import { trackRequest, trackRequestFrom } from '../../../core/utils/request-state';

/** Revenue, occupancy and membership analysis with rule-based (or AI) insights. */
@Component({
  selector: 'app-owner-insights',
  standalone: false,
  templateUrl: './owner-insights.component.html',
  styleUrl: './owner-insights.component.scss',
})
export class OwnerInsightsComponent {
  private readonly workspaceService = inject(OwnerWorkspaceService);
  private readonly insightsService = inject(BusinessInsightsService);
  private readonly today = todayIso();

  protected readonly workspace = trackRequest(() => this.workspaceService.load());
  protected readonly aiConnected = this.insightsService.connected;
  protected readonly libraryFilter = signal<string>('all');

  protected readonly scoped = computed<OwnerWorkspace | null>(() => {
    const ws = this.workspace.data();
    return ws ? scopeWorkspace(ws, this.libraryFilter()) : null;
  });

  protected readonly report = trackRequestFrom(this.scoped, (ws) =>
    ws ? this.insightsService.report(ws, this.libraryFilter(), this.today) : of(null),
  );

  private readonly revenue = computed(() => revenueByMonth(this.scoped()?.payments ?? [], this.today, 6));
  protected readonly revenueChart = computed(() => revenueLineChart(this.revenue()));
  protected readonly revenueLabel = computed(() => `Monthly revenue: ${this.revenue().map((p) => `${p.label} ₹${p.amount}`).join(', ')}.`);

  private readonly occupancy = computed(() => {
    const ws = this.scoped();
    if (!ws) return [];
    return ws.libraries.map((l) => ({
      name: l.name,
      pct: l.totalSeats ? Math.round((occupiedSeats(ws.bookings, l.id, this.today) / l.totalSeats) * 100) : 0,
    }));
  });
  protected readonly occupancyChart = computed(() => {
    const config = horizontalBarChart(this.occupancy().map((o) => o.name), this.occupancy().map((o) => o.pct), false);
    const x = config.options?.scales?.['x'];
    if (x) x.max = 100;
    return config;
  });
  protected readonly occupancyLabel = computed(() => `Seats booked today: ${this.occupancy().map((o) => `${o.name} ${o.pct}%`).join(', ')}.`);
  protected readonly occupancyHeight = computed(() => `${this.occupancy().length * 48 + 40}px`);

  private readonly demand = computed<Record<TimeSlot, number>>(() =>
    slotDemand(this.scoped()?.bookings ?? [], this.today),
  );
  protected readonly slotChart = computed(() => slotDoughnut(this.demand()));
  protected readonly slotLabel = computed(() =>
    `Current bookings by slot: ${(Object.keys(this.demand()) as TimeSlot[]).map((s) => `${SLOT_META[s].label} ${this.demand()[s]}`).join(', ')}.`,
  );

  private readonly trend = computed(() => membershipTrend(this.scoped()?.memberships ?? [], this.today, 6));
  protected readonly membershipChart = computed(() => membershipTrendChart(this.trend()));
  protected readonly membershipLabel = computed(() =>
    `Memberships per month: ${this.trend().map((r) => `${r.label} ${r.started} new, ${r.active} active`).join('; ')}.`,
  );

  protected onFilter(event: Event): void {
    this.libraryFilter.set((event.target as HTMLSelectElement).value);
  }
}
