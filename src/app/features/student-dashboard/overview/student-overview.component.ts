import { Component, computed, inject } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { of } from 'rxjs';
import {
  BOOKING_STATUS_META,
  Library,
  NOTIFICATION_ICON,
  PAYMENT_STATUS_META,
  SLOT_META,
  StatMetric,
} from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingService } from '../../../core/services/booking.service';
import { GeolocationService } from '../../../core/services/geolocation.service';
import { LibraryService } from '../../../core/services/library.service';
import { MembershipService } from '../../../core/services/membership.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PaymentService } from '../../../core/services/payment/payment.service';
import { SavedLibrariesService } from '../../../core/services/saved-libraries.service';
import { StudyProgressService } from '../../../core/services/study-progress.service';
import { bookingTab } from '../../../core/utils/booking';
import { daysBetween, todayIso } from '../../../core/utils/date';
import { trackRequest, trackRequestFrom } from '../../../core/utils/request-state';
import { summarizeStudy } from '../../../core/utils/study';

const PRIMARY = '#2563EB';
const GOAL_LINE = '#94A3B8';

@Component({
  selector: 'app-student-overview',
  standalone: false,
  templateUrl: './student-overview.component.html',
  styleUrl: './student-overview.component.scss',
})
export class StudentOverviewComponent {
  private readonly auth = inject(AuthService);
  private readonly bookingService = inject(BookingService);
  private readonly membershipService = inject(MembershipService);
  private readonly paymentService = inject(PaymentService);
  private readonly studyService = inject(StudyProgressService);
  private readonly libraryService = inject(LibraryService);
  private readonly saved = inject(SavedLibrariesService);
  private readonly geo = inject(GeolocationService);
  protected readonly notifications = inject(NotificationService);

  protected readonly slotMeta = SLOT_META;
  protected readonly bookingStatus = BOOKING_STATUS_META;
  protected readonly paymentStatus = PAYMENT_STATUS_META;
  protected readonly notificationIcon = NOTIFICATION_ICON;

  protected readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? 'there');
  protected readonly targetExam = computed(() => this.auth.user()?.preferences?.targetExam ?? null);

  protected readonly bookings = trackRequest(() => this.bookingService.listMine());
  protected readonly memberships = trackRequest(() => this.membershipService.listMine());
  protected readonly payments = trackRequest(() => this.paymentService.listMine());
  protected readonly study = trackRequest(() => this.studyService.getMine());
  protected readonly savedLibraries = trackRequestFrom(this.saved.savedIds, (ids) =>
    ids.length ? this.libraryService.getByIds(ids, this.geo.location()) : of<Library[]>([]),
  );

  protected readonly loading = computed(
    () => !this.bookings.data() && !this.bookings.error() && !this.memberships.data() && !this.memberships.error(),
  );

  protected readonly upcoming = computed(() =>
    (this.bookings.data() ?? [])
      .filter((b) => {
        const tab = bookingTab(b);
        return tab === 'upcoming' || tab === 'active';
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 4),
  );
  protected readonly pendingPayment = computed(() =>
    (this.bookings.data() ?? []).find((b) => b.status === 'pending_payment' && b.startDate >= todayIso()) ?? null,
  );

  protected readonly activeMembership = computed(() => {
    const active = (this.memberships.data() ?? [])
      .filter((m) => m.status === 'active')
      .sort((a, b) => a.endDate.localeCompare(b.endDate));
    const m = active[0];
    if (!m) return null;
    const today = todayIso();
    const total = daysBetween(m.startDate, m.endDate) + 1;
    const left = Math.max(0, daysBetween(m.startDate > today ? m.startDate : today, m.endDate) + 1);
    return { membership: m, daysLeft: left, percentUsed: m.startDate > today ? 0 : Math.round(((total - left) / total) * 100) };
  });

  protected readonly studySummary = computed(() => {
    const progress = this.study.data();
    return progress ? summarizeStudy(progress) : null;
  });

  protected readonly metrics = computed<StatMetric[]>(() => {
    const memberships = this.memberships.data() ?? [];
    const bookings = this.bookings.data() ?? [];
    const payments = this.payments.data() ?? [];
    const summary = this.studySummary();
    return [
      {
        id: 'memberships',
        label: 'Active memberships',
        value: memberships.filter((m) => m.status === 'active').length,
        format: 'number',
        icon: 'workspace_premium',
        tone: 'primary',
      },
      {
        id: 'upcoming',
        label: 'Upcoming bookings',
        value: bookings.filter((b) => bookingTab(b) === 'upcoming').length,
        format: 'number',
        icon: 'event_upcoming',
        tone: 'accent',
      },
      {
        id: 'hours',
        label: 'Study hours this week',
        value: summary?.weekTotal ?? 0,
        format: 'number',
        icon: 'timer',
        tone: 'success',
        suffix: summary ? `/ ${summary.weeklyGoal} h` : 'h',
      },
      {
        id: 'spent',
        label: 'Total spent',
        value: payments.filter((p) => p.status === 'success').reduce((sum, p) => sum + p.amount, 0),
        format: 'currency',
        icon: 'payments',
        tone: 'warning',
      },
    ];
  });

  protected readonly studyChart = computed<ChartConfiguration | null>(() => {
    const summary = this.studySummary();
    if (!summary) return null;
    const dailyGoal = Math.round((summary.weeklyGoal / 7) * 10) / 10;
    return {
      type: 'bar',
      data: {
        labels: summary.last7Days.map((d) => d.label),
        datasets: [
          {
            type: 'bar',
            label: 'Hours studied',
            data: summary.last7Days.map((d) => d.hours),
            backgroundColor: PRIMARY,
            borderRadius: 6,
            maxBarThickness: 28,
          },
          {
            type: 'line',
            label: 'Daily goal',
            data: summary.last7Days.map(() => dailyGoal),
            borderColor: GOAL_LINE,
            borderDash: [5, 4],
            borderWidth: 1.5,
            pointRadius: 0,
            fill: false,
          },
        ],
      },
      options: {
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } },
          tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y} h` } },
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { stepSize: 2 }, grid: { color: '#E2E8F0' } },
        },
      },
    };
  });
  protected readonly studyChartLabel = computed(() => {
    const s = this.studySummary();
    return s
      ? `Hours studied over the last 7 days: ${s.last7Days.map((d) => `${d.label} ${d.hours}`).join(', ')}. Weekly goal ${s.weeklyGoal} hours.`
      : '';
  });

  protected readonly recentPayments = computed(() => (this.payments.data() ?? []).slice(0, 4));
  protected readonly recentNotifications = computed(() =>
    [...this.notifications.notifications()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4),
  );
}
