export interface AuthHighlight {
  icon: string;
  title: string;
  text: string;
}

export const AUTH_HIGHLIGHTS: readonly AuthHighlight[] = [
  { icon: 'travel_explore', title: 'Discover nearby libraries', text: 'Compare price, facilities and live seat availability.' },
  { icon: 'event_seat', title: 'Book your seat in seconds', text: 'Pick a seat, choose a plan and pay securely.' },
  { icon: 'insights', title: 'Grow your library business', text: 'Owners track occupancy, members and revenue in one place.' },
];
