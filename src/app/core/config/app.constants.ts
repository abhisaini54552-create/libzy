import { SelfRegisterRole } from '../models';

export const INDIAN_CITIES: readonly string[] = [
  'Indore',
  'Bhopal',
  'Ujjain',
  'Jabalpur',
  'Gwalior',
  'Dewas',
  'Kota',
  'Jaipur',
  'Delhi',
  'Lucknow',
  'Pune',
  'Mumbai',
  'Hyderabad',
  'Bengaluru',
  'Patna',
  'Prayagraj',
];

export const SUPPORT_CONTACT = {
  email: 'support@smartlibrary.in',
  phone: '+91 731 400 2200',
  address: 'Vijay Nagar, Indore, Madhya Pradesh 452010',
} as const;

export interface DemoAccount {
  role: SelfRegisterRole | 'admin';
  label: string;
  icon: string;
  email: string;
  password: string;
}

/** Demo credentials shown on the login page while `environment.useMockApi` is true. */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { role: 'student', label: 'Student', icon: 'school', email: 'student@smartlibrary.in', password: 'Student@123' },
  { role: 'owner', label: 'Owner', icon: 'storefront', email: 'owner@smartlibrary.in', password: 'Owner@123' },
  { role: 'admin', label: 'Admin', icon: 'admin_panel_settings', email: 'admin@smartlibrary.in', password: 'Admin@123' },
];

/** Exams students commonly prepare for; used for profile preferences. */
export const TARGET_EXAMS: readonly string[] = [
  'MPPSC',
  'UPSC CSE',
  'SSC CGL',
  'Banking (IBPS / SBI)',
  'JEE',
  'NEET',
  'CA',
  'GATE',
  'CAT',
  'Other',
];
