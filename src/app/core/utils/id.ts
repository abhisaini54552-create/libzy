const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** Unique id for client-created mock records, e.g. "bkg-m4x2k9-7QF3". */
export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${randomChars(4)}`;
}

/** Human-friendly booking reference shown at the library desk, e.g. "SL-7K3F9Q". */
export function createBookingCode(): string {
  return `SL-${randomChars(6)}`;
}

/** Indian financial-year invoice number, e.g. "SL/26-27/48213". */
export function createInvoiceNumber(now: Date = new Date()): string {
  const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const fy = `${String(fyStart).slice(2)}-${String(fyStart + 1).slice(2)}`;
  return `SL/${fy}/${String(Math.floor(10000 + Math.random() * 89999))}`;
}
