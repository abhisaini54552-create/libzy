import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { PAYMENT_STATUS_META, Payment, PaymentStatus, StatMetric } from '../../../core/models';
import { PaymentService } from '../../../core/services/payment/payment.service';
import { ToastService } from '../../../core/services/toast.service';
import { todayIso } from '../../../core/utils/date';
import { downloadCsv } from '../../../core/utils/download';
import { paginate } from '../../../core/utils/library-query';
import { trackRequest } from '../../../core/utils/request-state';

type HistoryView = 'transactions' | 'invoices';
type StatusFilter = PaymentStatus | 'all';

const PER_PAGE = 10;

@Component({
  selector: 'app-payment-history',
  standalone: false,
  templateUrl: './payment-history.component.html',
  styleUrl: './payment-history.component.scss',
})
export class PaymentHistoryComponent {
  private readonly paymentService = inject(PaymentService);
  private readonly toast = inject(ToastService);

  protected readonly statusMeta = PAYMENT_STATUS_META;
  protected readonly statusOptions: ReadonlyArray<{ value: StatusFilter; label: string }> = [
    { value: 'all', label: 'All statuses' },
    ...Object.entries(PAYMENT_STATUS_META).map(([value, meta]) => ({ value: value as PaymentStatus, label: meta.label })),
  ];

  protected readonly payments = trackRequest(() => this.paymentService.listMine());
  protected readonly view = signal<HistoryView>('transactions');
  protected readonly status = signal<StatusFilter>('all');
  protected readonly page = linkedSignal({
    source: () => `${this.view()}|${this.status()}`,
    computation: () => 1,
  });

  protected readonly stats = computed(() => {
    const list = this.payments.data() ?? [];
    const sum = (items: Payment[]): number => items.reduce((total, p) => total + p.amount, 0);
    const paid = list.filter((p) => p.status === 'success');
    const refunded = list.filter((p) => p.status === 'refunded');
    return {
      spent: sum(paid),
      transactions: list.length,
      refunded: sum(refunded),
      failed: list.filter((p) => p.status === 'failed').length,
    };
  });

  protected readonly metrics = computed<StatMetric[]>(() => {
    const s = this.stats();
    return [
      { id: 'spent', label: 'Total spent', value: s.spent, format: 'currency', icon: 'payments', tone: 'primary' },
      { id: 'count', label: 'Transactions', value: s.transactions, format: 'number', icon: 'receipt_long', tone: 'accent' },
      { id: 'refunded', label: 'Refunded', value: s.refunded, format: 'currency', icon: 'currency_exchange', tone: 'success' },
      { id: 'failed', label: 'Failed attempts', value: s.failed, format: 'number', icon: 'error', tone: 'warning' },
    ];
  });

  private readonly invoices = computed(() => (this.payments.data() ?? []).filter((p) => !!p.invoiceNumber));
  private readonly filtered = computed(() => {
    const source = this.view() === 'invoices' ? this.invoices() : (this.payments.data() ?? []);
    const status = this.status();
    return status === 'all' ? source : source.filter((p) => p.status === status);
  });
  protected readonly invoiceCount = computed(() => this.invoices().length);
  protected readonly current = computed(() => paginate(this.filtered(), this.page(), PER_PAGE));

  onStatusChange(event: Event): void {
    this.status.set((event.target as HTMLSelectElement).value as StatusFilter);
  }

  exportCsv(): void {
    const rows = this.filtered();
    if (!rows.length) {
      this.toast.info('Nothing to export', 'There are no payments matching the current filter.');
      return;
    }
    downloadCsv(
      `libzy-payments-${todayIso()}.csv`,
      ['Date', 'Description', 'Amount (INR)', 'Method', 'Status', 'Reference', 'Invoice'],
      rows.map((p) => [
        p.createdAt.slice(0, 10),
        p.description,
        p.amount,
        p.methodLabel,
        this.statusMeta[p.status].label,
        p.gatewayRef,
        p.invoiceNumber ?? '',
      ]),
    );
    this.toast.success('Export ready', `${rows.length} payment${rows.length === 1 ? '' : 's'} downloaded as CSV.`);
  }
}
