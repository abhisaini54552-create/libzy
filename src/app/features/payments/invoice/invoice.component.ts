import { Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { Booking, Library, Payment, SEAT_CATEGORY_META, SLOT_META, User } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { BookingService } from '../../../core/services/booking.service';
import { LibraryService } from '../../../core/services/library.service';
import { OwnerWorkspaceService } from '../../../core/services/owner/owner-workspace.service';
import { PaymentService } from '../../../core/services/payment/payment.service';
import { createApiError } from '../../../core/utils/api-error';
import { trackRequestFrom } from '../../../core/utils/request-state';
import { SUPPORT_CONTACT } from '../../../core/config/app.constants';
import { SharedModule } from '../../../shared/shared.module';

interface InvoiceData {
  payment: Payment;
  booking: Booking;
  library: Library | null;
  billedTo: User;
}

/** Reviewable tax receipt for a successful payment, printable or saveable as PDF. */
@Component({
  selector: 'app-invoice',
  standalone: true,
  templateUrl: './invoice.component.html',
  styleUrl: './invoice.component.scss',
  imports: [SharedModule],
})
export class InvoiceComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly payments = inject(PaymentService);
  private readonly bookings = inject(BookingService);
  private readonly libraries = inject(LibraryService);
  private readonly ownerWorkspace = inject(OwnerWorkspaceService);
  readonly paymentId = input<string | null>(null);
  readonly inline = input(false);
  readonly closed = output<void>();
  protected readonly returnPath = computed(() => this.auth.hasRole(['owner']) ? '/owner/earnings' : '/student/payments');

  protected readonly support = SUPPORT_CONTACT;
  protected readonly slotMeta = SLOT_META;
  protected readonly categoryMeta = SEAT_CATEGORY_META;

  private readonly routeId = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { requireSync: true });
  private readonly id = computed(() => this.paymentId() ?? this.routeId());

  protected readonly invoice = trackRequestFrom(this.id, (id) =>
    this.auth.hasRole(['owner']) ? this.ownerInvoice(id) : this.studentInvoice(id),
  );

  /** GST is split equally into CGST and SGST for intra-state supply. */
  protected readonly tax = computed(() => {
    const gst = this.invoice.data()?.booking.price.gst ?? 0;
    const cgst = Math.round((gst / 2) * 100) / 100;
    return { cgst, sgst: Math.round((gst - cgst) * 100) / 100 };
  });

  print(): void {
    document.body.classList.add('receipt-printing');
    window.addEventListener('afterprint', () => document.body.classList.remove('receipt-printing'), { once: true });
    window.print();
  }

  private studentInvoice(id: string) {
    return this.payments.getById(id).pipe(
      switchMap((payment) => {
        this.ensureReceiptIssued(payment);
        const billedTo = this.auth.user();
        if (!billedTo) throw createApiError(401, 'Please sign in again to view this receipt.');
        return this.bookings.getById(payment.bookingId).pipe(
          switchMap((booking) =>
            forkJoin({
              payment: of(payment),
              booking: of(booking),
              library: this.libraries.getById(booking.libraryId).pipe(catchError(() => of(null))),
              billedTo: of(billedTo),
            }),
          ),
        );
      }),
      map((data): InvoiceData => data),
    );
  }

  private ownerInvoice(id: string) {
    return this.ownerWorkspace.load().pipe(
      map((workspace) => {
        const payment = workspace.payments.find((item) => item.id === id);
        if (!payment) throw createApiError(404, 'We could not find this payment in your libraries.');
        this.ensureReceiptIssued(payment);

        const booking = workspace.bookings.find((item) => item.id === payment.bookingId);
        if (!booking) throw createApiError(404, 'The booking for this payment could not be found.');
        const billedTo = workspace.students.find((student) => student.id === booking.userId);
        if (!billedTo) throw createApiError(404, 'The student details for this receipt could not be found.');

        return {
          payment,
          booking,
          library: workspace.libraries.find((item) => item.id === booking.libraryId) ?? null,
          billedTo,
        };
      }),
    );
  }

  private ensureReceiptIssued(payment: Payment): void {
    if (!payment.invoiceNumber || (payment.status !== 'success' && payment.status !== 'refunded')) {
      throw createApiError(404, 'A receipt is available only for successful payments.');
    }
  }
}
