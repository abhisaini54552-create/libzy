import { Component, computed, inject, signal } from '@angular/core';
import { of } from 'rxjs';
import { BOOKING_STATUS_META, OwnerWorkspace, SLOT_META, StatMetric } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { BusinessInsightsService } from '../../../core/services/owner/business-insights.service';
import { OwnerWorkspaceService } from '../../../core/services/owner/owner-workspace.service';
import { todayIso } from '../../../core/utils/date';
import { horizontalBarChart, revenueLineChart } from '../../../core/utils/owner-charts';
import { ownerOverview, recentActivity, revenueByLibrary, revenueByMonth, scopeWorkspace } from '../../../core/utils/owner-analytics';
import { trackRequest, trackRequestFrom } from '../../../core/utils/request-state';

const RECENT_BOOKINGS = 6;

@Component({
  selector: 'app-owner-overview',
  standalone: false,
  templateUrl: './owner-overview.component.html',
  styleUrl: './owner-overview.component.scss',
})
export class OwnerOverviewComponent {
  private readonly auth = inject(AuthService);
  private readonly insightsService = inject(BusinessInsightsService);
  private readonly workspaceService = inject(OwnerWorkspaceService);
  protected readonly workspace = trackRequest(() => this.workspaceService.load());
  private readonly today = todayIso();

  protected readonly statusMeta = BOOKING_STATUS_META;
  protected readonly slotMeta = SLOT_META;
  protected readonly aiConnected = this.insightsService.connected;
  protected readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? 'there');
  protected readonly libraryFilter = signal<string>('all');

  protected readonly scoped = computed<OwnerWorkspace | null>(() => {
    const ws = this.workspace.data();
    return ws ? scopeWorkspace(ws, this.libraryFilter()) : null;
  });

  protected readonly metrics = computed<StatMetric[]>(() => {
    const ws = this.scoped();
    if (!ws) return [];
    const o = ownerOverview(ws, this.today);
    return [
      { id: 'libraries', label: 'Libraries', value: o.libraries, format: 'number', icon: 'storefront', tone: 'primary', caption: `${o.totalSeats} seats in total` },
      { id: 'students', label: 'Students', value: o.students, format: 'number', icon: 'groups', tone: 'accent', caption: 'With a booking at your libraries' },
      { id: 'memberships', label: 'Active memberships', value: o.activeMemberships, format: 'number', icon: 'workspace_premium', tone: 'success' },
      { id: 'today', label: "Today's bookings", value: o.bookingsToday, format: 'number', icon: 'event_available', tone: 'primary' },
      { id: 'available', label: 'Seats free today', value: o.availableSeats, format: 'number', icon: 'event_seat', tone: 'warning', caption: `${o.occupancyRate}% occupancy` },
      {
        id: 'revenue',
        label: 'Revenue this month',
        value: o.revenueThisMonth,
        format: 'currency',
        icon: 'payments',
        tone: 'success',
        ...(o.revenueChange === null ? {} : { trend: o.revenueChange, caption: 'vs last month' }),
      },
    ];
  });

  protected readonly revenue = computed(() => {
    const ws = this.scoped();
    return ws ? revenueByMonth(ws.payments, this.today, 6) : [];
  });
  protected readonly revenueChart = computed(() => revenueLineChart(this.revenue()));
  protected readonly revenueLabel = computed(() =>
    `Revenue over the last six months: ${this.revenue().map((p) => `${p.label} ₹${p.amount}`).join(', ')}.`,
  );
  protected readonly sixMonthTotal = computed(() => this.revenue().reduce((sum, p) => sum + p.amount, 0));

  protected readonly byLibrary = computed(() => {
    const ws = this.scoped();
    return ws ? revenueByLibrary(ws) : [];
  });
  protected readonly libraryChart = computed(() =>
    horizontalBarChart(this.byLibrary().map((r) => r.library.name), this.byLibrary().map((r) => r.amount)),
  );
  protected readonly libraryLabel = computed(() =>
    `Revenue by library: ${this.byLibrary().map((r) => `${r.library.name} ₹${r.amount}`).join(', ')}.`,
  );

  protected readonly recentBookings = computed(() => (this.scoped()?.bookings ?? []).slice(0, RECENT_BOOKINGS));
  protected readonly studentNames = computed(() => new Map((this.scoped()?.students ?? []).map((s) => [s.id, s.name])));
  protected readonly activity = computed(() => {
    const ws = this.scoped();
    return ws ? recentActivity(ws, 8) : [];
  });

  protected readonly insights = trackRequestFrom(this.scoped, (ws) =>
    ws ? this.insightsService.report(ws, this.libraryFilter(), this.today) : of(null),
  );
  protected readonly topInsights = computed(() => this.insights.data()?.insights.slice(0, 3) ?? []);

  protected onFilter(event: Event): void {
    this.libraryFilter.set((event.target as HTMLSelectElement).value);
  }
}
