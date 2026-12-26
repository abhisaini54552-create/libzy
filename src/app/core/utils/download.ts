/** Client-side file generation: CSV exports and calendar (.ics) files. */

export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: readonly string[], rows: ReadonlyArray<ReadonlyArray<string | number>>): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function downloadCsv(filename: string, headers: readonly string[], rows: ReadonlyArray<ReadonlyArray<string | number>>): void {
  // BOM so Excel opens UTF-8 (₹) correctly.
  downloadFile(filename, '\uFEFF' + toCsv(headers, rows), 'text/csv;charset=utf-8');
}

export interface CalendarEvent {
  uid: string;
  title: string;
  description: string;
  location: string;
  /** All-day event range, ISO dates inclusive. */
  startDate: string;
  endDate: string;
}

const icsDate = (iso: string): string => iso.replace(/-/g, '');
const icsEscape = (text: string): string => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

export function buildIcs(event: CalendarEvent, now: Date = new Date()): string {
  const end = new Date(`${event.endDate}T00:00:00`);
  end.setDate(end.getDate() + 1); // DTEND is exclusive for all-day events
  const endIso = `${end.getFullYear()}${String(end.getMonth() + 1).padStart(2, '0')}${String(end.getDate()).padStart(2, '0')}`;
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Libzy//Bookings//EN',
    'BEGIN:VEVENT',
    `UID:${event.uid}@libzy`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(event.startDate)}`,
    `DTEND;VALUE=DATE:${endIso}`,
    `SUMMARY:${icsEscape(event.title)}`,
    `DESCRIPTION:${icsEscape(event.description)}`,
    `LOCATION:${icsEscape(event.location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
