/** Static marketing copy for the landing page (kept out of templates). */

export interface IconCard {
  icon: string;
  title: string;
  text: string;
}

export interface HeroStat {
  value: string;
  label: string;
}

export interface RoleCta {
  icon: string;
  title: string;
  text: string;
  points: string[];
  cta: string;
  role: 'student' | 'owner';
}

export const HERO_STATS: readonly HeroStat[] = [
  { value: '480+', label: 'Verified libraries' },
  { value: '12,000+', label: 'Students studying' },
  { value: '4.8★', label: 'Average rating' },
];

export const HOW_IT_WORKS: readonly IconCard[] = [
  { icon: 'travel_explore', title: 'Search nearby', text: 'Find libraries by city, area or name and compare facilities, prices and ratings.' },
  { icon: 'event_seat', title: 'Pick your seat', text: 'See the live seat layout, choose your slot and the membership that fits your budget.' },
  { icon: 'payments', title: 'Pay securely', text: 'Check out with UPI, cards or net banking and get an instant digital invoice.' },
  { icon: 'auto_stories', title: 'Start studying', text: 'Show your booking at the desk and track your study progress from your dashboard.' },
];

export const FEATURES: readonly IconCard[] = [
  { icon: 'near_me', title: 'Location-aware discovery', text: 'Distance-sorted results with filters for AC, Wi-Fi, opening hours and free seats.' },
  { icon: 'grid_view', title: 'Visual seat booking', text: 'Interactive seat maps show available, occupied and premium seats at a glance.' },
  { icon: 'workspace_premium', title: 'Flexible memberships', text: 'Daily, monthly and yearly plans with transparent INR pricing and no hidden fees.' },
  { icon: 'smart_toy', title: 'AI study tools', text: 'A study assistant and planner designed to help you build a consistent routine.' },
  { icon: 'monitoring', title: 'Owner analytics', text: 'Occupancy, revenue and membership trends with business insights for owners.' },
  { icon: 'verified_user', title: 'Verified & trusted', text: 'Every listing is reviewed by our team and rated by real students.' },
];

export const ROLE_CTAS: readonly RoleCta[] = [
  {
    icon: 'school',
    title: 'For students',
    text: 'Stop wandering between libraries. Find a quiet seat that fits your schedule and budget.',
    points: ['Compare libraries side by side', 'Book seats and memberships online', 'Plan your study week with AI'],
    cta: 'Join as a student',
    role: 'student',
  },
  {
    icon: 'storefront',
    title: 'For library owners',
    text: 'Fill empty seats and run your library with modern tools built for Indian study centres.',
    points: ['Get discovered by nearby students', 'Manage seats, members and payments', 'Track revenue and occupancy'],
    cta: 'List your library',
    role: 'owner',
  },
];

/** Shortcuts under the hero search; each is a tag libraries are searchable by. */
export const POPULAR_EXAMS: readonly string[] = ['MPPSC', 'UPSC', 'SSC', 'Banking', 'JEE', 'NEET', 'GATE'];

export interface BrowseNeed extends IconCard {
  tone: 'primary' | 'accent' | 'success' | 'warning';
  /** Filters understood by the /libraries page. */
  params: Record<string, string | number | boolean>;
}

export const BROWSE_NEEDS: readonly BrowseNeed[] = [
  { icon: 'dark_mode', tone: 'primary', title: 'Open 24×7', text: 'Late nights and early mornings', params: { hours: '24x7' } },
  { icon: 'ac_unit', tone: 'accent', title: 'Air conditioned', text: 'Stay cool through long sessions', params: { ac: 'ac' } },
  { icon: 'wifi', tone: 'primary', title: 'Wi-Fi included', text: 'For online classes and mock tests', params: { wifi: true } },
  { icon: 'savings', tone: 'success', title: 'Under ₹1,200 a month', text: 'Good seats on a student budget', params: { maxPrice: 1200, sort: 'price_asc' } },
  { icon: 'star', tone: 'warning', title: 'Rated 4.5 and up', text: 'Favourites of other students', params: { rating: 4.5, sort: 'rating' } },
  { icon: 'event_available', tone: 'success', title: 'Seats free now', text: 'Skip the full halls', params: { available: true } },
];

/** Answers describe rules the app enforces; update them together with the booking logic. */
export const FAQS: ReadonlyArray<{ question: string; answer: string }> = [
  { question: 'Can I choose my exact seat?', answer: 'Yes. Every library has a seat map showing which seats are free for your dates and slot. Depending on the library, you can pick a standard desk, a premium window-side seat or a private cabin.' },
  { question: 'Do I have to pay for the full day?', answer: 'No. Besides the full day you can book a morning, afternoon or evening slot. These cost 60% of the full-day price.' },
  { question: 'Can I cancel a booking?', answer: 'You can cancel free of charge until the day before your booking starts, and the amount goes back to your original payment method. A booking cannot be cancelled once its start date arrives.' },
  { question: 'Are there any extra charges?', answer: 'You see the full breakdown before you pay: plan price, any premium or cabin seat charge, and 18% GST.' },
  { question: 'How can I pay?', answer: 'You can pay by UPI, card or net banking, and you get a digital invoice for every successful payment.' },
  { question: 'I run a library. How do I list it?', answer: 'Create an owner account, then add your library with its photos, prices and seats. Our team reviews each new listing before it appears in search.' },
];
