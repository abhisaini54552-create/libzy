export type PaymentMethod = 'upi' | 'card' | 'netbanking';
export type PaymentStatus = 'success' | 'failed' | 'pending' | 'refunded';

export interface Payment {
  id: string;
  userId: string;
  bookingId: string;
  description: string;
  amount: number;
  currency: 'INR';
  method: PaymentMethod;
  /** Safe display label, e.g. "UPI · aarav@okaxis" or "Visa •••• 4242". Never full card data. */
  methodLabel: string;
  status: PaymentStatus;
  gatewayRef: string;
  invoiceNumber?: string;
  failureReason?: string;
  createdAt: string;
}

export type PaymentMethodDetails =
  | { type: 'upi'; vpa: string }
  | { type: 'card'; number: string; expiry: string; cvv: string; name: string }
  | { type: 'netbanking'; bank: string };

export interface PaymentRequest {
  bookingId: string;
  amount: number;
  description: string;
  customer: { name: string; email: string; phone: string };
  /** Collected by our own form only for gateways that are not hosted (mock). */
  details?: PaymentMethodDetails;
}

export interface GatewayResult {
  status: 'success' | 'failed';
  method: PaymentMethod;
  methodLabel: string;
  gatewayRef: string;
  failureReason?: string;
}

export const PAYMENT_STATUS_META: Readonly<Record<PaymentStatus, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }>> = {
  success: { label: 'Paid', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  pending: { label: 'Pending', tone: 'warning' },
  refunded: { label: 'Refunded', tone: 'neutral' },
};

export const NET_BANKING_BANKS: readonly string[] = [
  'State Bank of India',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Bank of Baroda',
  'Punjab National Bank',
];
