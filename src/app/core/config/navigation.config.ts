import { NavItem, NavSection, UserRole } from '../models';

/**
 * Sidebar navigation per role. Each phase adds its routes here once the
 * corresponding feature module exists, so the menu never links to a missing page.
 */
export const DASHBOARD_NAVIGATION: Readonly<Record<UserRole, NavSection[]>> = {
  student: [
    {
      title: 'Overview',
      items: [
        { label: 'Dashboard', icon: 'space_dashboard', route: '/student/dashboard' },
        { label: 'Find libraries', icon: 'travel_explore', route: '/libraries' },
        { label: 'Saved libraries', icon: 'favorite', route: '/student/saved' },
      ],
    },
    {
      title: 'My study space',
      items: [
        { label: 'Bookings', icon: 'event_seat', route: '/student/bookings' },
        { label: 'Memberships', icon: 'workspace_premium', route: '/student/memberships' },
        { label: 'Payments', icon: 'receipt_long', route: '/student/payments' },
      ],
    },
    {
      title: 'Study tools',
      items: [
        { label: 'Study planner', icon: 'event_note', route: '/student/planner' },
        { label: 'Study assistant', icon: 'forum', route: '/student/assistant', exact: true },
        { label: 'Library matches', icon: 'travel_explore', route: '/student/assistant/matches' },
      ],
    },
    {
      title: 'Account',
      items: [
        { label: 'Notifications', icon: 'notifications', route: '/student/notifications' },
        { label: 'Profile & settings', icon: 'manage_accounts', route: '/student/profile' },
      ],
    },
  ],
  owner: [
    { title: 'Overview', items: [{ label: 'Dashboard', icon: 'space_dashboard', route: '/owner/dashboard' }] },
    { title: 'Manage', items: [
      { label: 'Libraries', icon: 'storefront', route: '/owner/libraries' },
      { label: 'Seats', icon: 'event_seat', route: '/owner/seats' },
      { label: 'Students', icon: 'groups', route: '/owner/students' },
      { label: 'Bookings', icon: 'event_available', route: '/owner/bookings' },
      { label: 'Reviews', icon: 'rate_review', route: '/owner/reviews' },
    ] },
    { title: 'Performance', items: [
      { label: 'Payments & earnings', icon: 'payments', route: '/owner/earnings' },
      { label: 'AI business insights', icon: 'auto_awesome', route: '/owner/insights' },
    ] },
    { title: 'Account', items: [
      { label: 'Notifications', icon: 'notifications', route: '/owner/notifications' },
      { label: 'Profile & settings', icon: 'manage_accounts', route: '/owner/profile' },
    ] },
  ],
  admin: [
    { title: 'Overview', items: [{ label: 'Dashboard', icon: 'space_dashboard', route: '/admin/dashboard' }] },
    { title: 'Platform', items: [
      { label: 'Library approvals', icon: 'verified', route: '/admin/libraries' },
      { label: 'Seat layouts', icon: 'event_seat', route: '/admin/seats' },
      { label: 'Users', icon: 'manage_accounts', route: '/admin/users' },
      { label: 'Review moderation', icon: 'rate_review', route: '/admin/reviews' },
      { label: 'Bookings', icon: 'event_seat', route: '/admin/bookings' },
      { label: 'Payments', icon: 'payments', route: '/admin/payments' },
      { label: 'Reports', icon: 'monitoring', route: '/admin/reports' },
    ] },
  ],
};

export const PUBLIC_NAVIGATION: readonly NavItem[] = [
  { label: 'Home', icon: 'home', route: '/', exact: true },
  { label: 'Find libraries', icon: 'travel_explore', route: '/libraries' },
  { label: 'How it works', icon: 'route', route: '/', fragment: 'how-it-works' },
  { label: 'For library owners', icon: 'storefront', route: '/auth/register', queryParams: { role: 'owner' } },
];
