import { Seat, SeatCategory } from '../models';

/** Pure helpers for the owner's seat plan editor. */

export function sortSeats(seats: readonly Seat[]): Seat[] {
  return [...seats].sort((a, b) => a.row.localeCompare(b.row) || a.number - b.number);
}

/** Next unused row letter after the last row (A…Z). Null when all 26 are used. */
export function nextRow(seats: readonly Seat[]): string | null {
  const rows = seats.map((s) => s.row.charCodeAt(0));
  const next = rows.length ? Math.max(...rows) + 1 : 65;
  return next <= 90 ? String.fromCharCode(next) : null;
}

/** Adds `count` seats to a row, numbering after the row's highest seat. */
export function addSeats(
  seats: readonly Seat[],
  libraryId: string,
  row: string,
  count: number,
  category: SeatCategory,
): Seat[] {
  const letter = row.toUpperCase();
  const start = Math.max(0, ...seats.filter((s) => s.row === letter).map((s) => s.number));
  const added: Seat[] = Array.from({ length: count }, (_, i) => {
    const number = start + i + 1;
    return {
      id: `${libraryId}-${letter}${number}`,
      libraryId,
      label: `${letter}${number}`,
      row: letter,
      number,
      category,
      status: 'available',
      features: category === 'cabin' ? ['Private cabin'] : [],
    };
  });
  return sortSeats([...seats, ...added]);
}

export function updateSeat(seats: readonly Seat[], id: string, patch: Partial<Pick<Seat, 'category' | 'status' | 'features'>>): Seat[] {
  return seats.map((s) => (s.id === id ? { ...s, ...patch } : s));
}

export function removeSeat(seats: readonly Seat[], id: string): Seat[] {
  return seats.filter((s) => s.id !== id);
}

export function setRowStatus(seats: readonly Seat[], row: string, blocked: boolean): Seat[] {
  return seats.map((s) => (s.row === row ? { ...s, status: blocked ? 'blocked' : 'available' } : s));
}
