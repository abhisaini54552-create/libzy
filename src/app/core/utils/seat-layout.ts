import { Library, Seat, SeatCategory, TimeSlot } from '../models';

export const SEATS_PER_ROW = 10;

/** FNV-1a hash mapped to [0, 1): stable pseudo-randomness for mock data. */
export function stableRandom(key: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0x100000000;
}

function categoryFor(rowIndex: number, rowCount: number, col: number, total: number): SeatCategory {
  if (total >= 70 && rowIndex === rowCount - 1) return 'cabin';
  if (col === 1 || col === SEATS_PER_ROW) return 'premium';
  return 'standard';
}

/** Deterministic seat plan for a library (used until owners manage layouts in Phase 5). */
export function generateSeatLayout(library: Library): Seat[] {
  const rowCount = Math.ceil(library.totalSeats / SEATS_PER_ROW);
  const hasCharging = library.facilities.includes('charging-points');
  const seats: Seat[] = [];

  for (let r = 0; r < rowCount; r++) {
    const row = String.fromCharCode(65 + r);
    for (let col = 1; col <= SEATS_PER_ROW && seats.length < library.totalSeats; col++) {
      const id = `${library.id}-${row}${col}`;
      const category = categoryFor(r, rowCount, col, library.totalSeats);
      const features: string[] = [];
      if (col === 1 || col === SEATS_PER_ROW) features.push('Window side');
      if (category === 'cabin') features.push('Private cabin');
      if (hasCharging || col % 2 === 0) features.push('Charging point');
      seats.push({
        id,
        libraryId: library.id,
        label: `${row}${col}`,
        row,
        number: col,
        category,
        status: stableRandom(id) < 0.03 ? 'blocked' : 'available',
        features,
      });
    }
  }
  return seats;
}

/**
 * Marks seats occupied for a date and slot: a stable share matching the library's
 * current occupancy, plus any seats the user has already booked.
 */
export function applyOccupancy(
  seats: readonly Seat[],
  library: Library,
  date: string,
  slot: TimeSlot,
  bookedSeatIds: ReadonlySet<string> = new Set(),
): Seat[] {
  const occupancy = 1 - library.availableSeats / library.totalSeats;
  return seats.map((seat) => {
    if (seat.status === 'blocked') return seat;
    const taken = bookedSeatIds.has(seat.id) || stableRandom(`${seat.id}|${date}|${slot}`) < occupancy;
    return { ...seat, status: taken ? 'occupied' : 'available' };
  });
}
