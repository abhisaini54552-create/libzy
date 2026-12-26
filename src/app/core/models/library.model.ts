export type Facility =
  | 'ac'
  | 'wifi'
  | 'parking'
  | 'power-backup'
  | 'cctv'
  | 'drinking-water'
  | 'lockers'
  | 'cafeteria'
  | 'washroom'
  | 'charging-points';

export type DayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface GeoLocation {
  lat: number;
  lng: number;
}

export interface Address {
  line1: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
}

export interface OpeningHours {
  day: DayOfWeek;
  open: string;
  close: string;
  closed: boolean;
}

export interface Library {
  id: string;
  slug: string;
  name: string;
  ownerId: string;
  description: string;
  address: Address;
  location: GeoLocation;
  coverImage: string;
  images: string[];
  rating: number;
  reviewCount: number;
  pricePerDay: number;
  pricePerMonth: number;
  totalSeats: number;
  availableSeats: number;
  facilities: Facility[];
  openingHours: OpeningHours[];
  isOpen24x7: boolean;
  isVerified: boolean;
  verificationStatus?: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  isFeatured: boolean;
  phone: string;
  email: string;
  tags: string[];
  /** Populated client-side from the user's location. */
  distanceKm?: number;
}

export const FACILITY_META: Readonly<Record<Facility, { label: string; icon: string }>> = {
  ac: { label: 'Air conditioned', icon: 'ac_unit' },
  wifi: { label: 'High-speed Wi-Fi', icon: 'wifi' },
  parking: { label: 'Parking', icon: 'local_parking' },
  'power-backup': { label: 'Power backup', icon: 'battery_charging_full' },
  cctv: { label: 'CCTV security', icon: 'videocam' },
  'drinking-water': { label: 'RO drinking water', icon: 'water_drop' },
  lockers: { label: 'Personal lockers', icon: 'lock' },
  cafeteria: { label: 'Cafeteria', icon: 'local_cafe' },
  washroom: { label: 'Clean washrooms', icon: 'wc' },
  'charging-points': { label: 'Charging points', icon: 'power' },
};

export interface UserLocation extends GeoLocation {
  label: string;
  source: 'device' | 'default';
}

export type LibrarySort = 'relevance' | 'distance' | 'price_asc' | 'price_desc' | 'rating';
export type AcFilter = 'any' | 'ac' | 'non-ac';
export type HoursFilter = 'any' | 'open-now' | '24x7';

export interface LibraryQuery {
  q: string;
  city: string;
  area: string;
  /** Maximum monthly price in INR; null means no limit. */
  maxPrice: number | null;
  ac: AcFilter;
  wifi: boolean;
  hours: HoursFilter;
  availableOnly: boolean;
  minRating: number;
  sort: LibrarySort;
  page: number;
  perPage: number;
}

export const DEFAULT_LIBRARY_QUERY: Readonly<LibraryQuery> = {
  q: '',
  city: '',
  area: '',
  maxPrice: null,
  ac: 'any',
  wifi: false,
  hours: 'any',
  availableOnly: false,
  minRating: 0,
  sort: 'relevance',
  page: 1,
  perPage: 9,
};

export const LIBRARY_SORT_OPTIONS: ReadonlyArray<{ value: LibrarySort; label: string }> = [
  { value: 'relevance', label: 'Recommended' },
  { value: 'distance', label: 'Nearest first' },
  { value: 'rating', label: 'Top rated' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

export interface AreaSummary {
  area: string;
  city: string;
  libraryCount: number;
  startingPrice: number;
  coverImage: string;
}
