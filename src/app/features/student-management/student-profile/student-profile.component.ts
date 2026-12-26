import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { BOOKING_STATUS_META, PAYMENT_STATUS_META, Payment, SLOT_META, STUDENT_STATUS_META } from '../../../core/models';
import { OwnerWorkspaceService } from '../../../core/services/owner/owner-workspace.service';
import { ToastService } from '../../../core/services/toast.service';
import { daysBetween, formatDate, todayIso } from '../../../core/utils/date';
import { downloadCsv } from '../../../core/utils/download';
import { recentActivity, revenueByMonth, studentRoster } from '../../../core/utils/owner-analytics';
import { revenueLineChart } from '../../../core/utils/owner-charts';
import { trackRequest } from '../../../core/utils/request-state';
import { bookingHabits, reservedDays, studentNextSteps } from '../../../core/utils/student-insights';

type HistoryTab = 'bookings' | 'payments' | 'memberships';

interface ProfileStat {
  label: string;
  value: number;
  prefix?: string;
  caption: string;
  icon: string;
  tone: 'primary' | 'accent' | 'success' | 'warning';
}

/** One student's memberships, bookings and payments at the owner's libraries. */
@Component({
  selector: 'app-student-profile',
  standalone: false,
  templateUrl: './student-profile.component.html',
  styleUrl: './student-profile.component.scss',
})
export class StudentProfileComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly workspaceService = inject(OwnerWorkspaceService);
  private readonly toast = inject(ToastService);
  private readonly today = todayIso();

  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { requireSync: true });
  protected readonly workspace = trackRequest(() => this.workspaceService.load());

  protected readonly bookingMeta = BOOKING_STATUS_META;
  protected readonly paymentMeta = PAYMENT_STATUS_META;
  protected readonly statusMeta = STUDENT_STATUS_META;
  protected readonly slotMeta = SLOT_META;
  protected readonly tab = toSignal(this.route.queryParamMap.pipe(map((p) => (p.get('tab') as HistoryTab | null) ?? 'bookings')), {
    initialValue: 'bookings' as HistoryTab,
  });
  protected readonly receiptId = signal<string | null>(null);

  protected readonly student = computed(() => {
    const ws = this.workspace.data();
    return ws ? (studentRoster(ws, this.today).find((s) => s.user.id === this.id()) ?? null) : null;
  });
  protected readonly bookings = computed(() => (this.workspace.data()?.bookings ?? []).filter((b) => b.userId === this.id()));
  protected readonly payments = computed(() =>
    (this.workspace.data()?.payments ?? []).filter((p) => p.userId === this.id()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
  protected readonly memberships = computed(() =>
    (this.workspace.data()?.memberships ?? []).filter((m) => m.userId === this.id()).sort((a, b) => b.startDate.localeCompare(a.startDate)),
  );
  protected readonly daysLeft = computed(() => {
    const m = this.student()?.currentMembership;
    return m ? Math.max(0, daysBetween(this.today, m.endDate)) : 0;
  });
  /** Share of the current membership already used, 0–100. */
  protected readonly membershipUsed = computed(() => {
    const m = this.student()?.currentMembership;
    if (!m) return 0;
    const total = Math.max(1, daysBetween(m.startDate, m.endDate));
    return Math.min(100, Math.max(0, (daysBetween(m.startDate, this.today) / total) * 100));
  });

  protected readonly firstName = computed(() => this.student()?.user.name.split(' ')[0] ?? '');
  protected readonly stats = computed<ProfileStat[]>(() => {
    const s = this.student();
    if (!s) return [];
    const paid = this.payments().filter((p) => p.status === 'success');
    const average = paid.length ? paid.reduce((sum, p) => sum + p.amount, 0) / paid.length : 0;
    return [
      { label: 'Total paid', value: s.totalPaid, prefix: '₹', caption: 'Successful payments', icon: 'payments', tone: 'success' },
      { label: 'Bookings', value: s.bookingsCount, caption: `At ${s.libraryIds.length} of your libraries`, icon: 'event_seat', tone: 'primary' },
      { label: 'Days reserved', value: reservedDays(this.bookings()), caption: 'Past and upcoming', icon: 'calendar_month', tone: 'accent' },
      { label: 'Average payment', value: average, prefix: '₹', caption: 'Per successful payment', icon: 'trending_up', tone: 'warning' },
    ];
  });
  protected readonly nextSteps = computed(() => {
    const s = this.student();
    return s ? studentNextSteps(s, this.bookings(), this.payments(), this.today) : [];
  });
  protected readonly habits = computed(() => bookingHabits(this.bookings()));
  protected readonly activity = computed(() => {
    const ws = this.workspace.data();
    return ws ? recentActivity({ ...ws, bookings: this.bookings(), payments: this.payments() }, 6) : [];
  });

  private readonly monthlyPayments = computed(() => revenueByMonth(this.payments(), this.today));
  protected readonly hasRecentPayments = computed(() => this.monthlyPayments().some((m) => m.amount > 0));
  protected readonly paymentChart = computed(() => revenueLineChart(this.monthlyPayments()));
  protected readonly paymentChartLabel = computed(
    () => `Payments per month: ${this.monthlyPayments().map((m) => `${m.label} ₹${m.amount}`).join(', ')}`,
  );

  /** Opens WhatsApp with a draft; the owner still reviews and sends it. */
  protected readonly messageLink = computed(() => {
    const s = this.student();
    if (!s) return '';
    const m = s.currentMembership;
    const text = m
      ? `Hi ${this.firstName()}, your ${m.planName} plan at ${m.libraryName} (seat ${m.seatLabel}) runs until ${formatDate(m.endDate)}. Would you like to renew and keep your seat?`
      : `Hi ${this.firstName()}, would you like to reserve a regular seat at ${s.libraryNames[0] || 'our library'}? Reply here and I can share the membership plans.`;
    return `https://wa.me/91${s.user.phone}?text=${encodeURIComponent(text)}`;
  });

  /** Keeps the tab in the URL without the router scrolling back to the top. */
  protected selectTab(tab: HistoryTab): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, scroll: 'manual' });
  }

  protected canViewReceipt(payment: Payment): boolean {
    return !!payment.invoiceNumber && (payment.status === 'success' || payment.status === 'refunded');
  }

  protected openReceipt(payment: Payment): void {
    if (this.canViewReceipt(payment)) this.receiptId.set(payment.id);
  }

  protected closeReceipt(): void {
    this.receiptId.set(null);
  }

  protected exportHistory(): void {
    const s = this.student();
    if (!s) return;
    const bookingById = new Map(this.bookings().map((b) => [b.id, b]));
    if (!this.payments().length) {
      this.toast.info(`${s.user.name} has no payments to export.`);
      return;
    }
    downloadCsv(
      `${s.user.name.toLowerCase().replace(/\s+/g, '-')}-payments.csv`,
      ['Date', 'Description', 'Library', 'Method', 'Status', 'Amount (INR)', 'Invoice'],
      this.payments().map((p) => [
        p.createdAt.slice(0, 10),
        p.description,
        bookingById.get(p.bookingId)?.libraryName ?? '',
        p.methodLabel,
        PAYMENT_STATUS_META[p.status].label,
        p.amount,
        p.invoiceNumber ?? '',
      ]),
    );
    this.toast.success('Payment history exported.');
  }
}
