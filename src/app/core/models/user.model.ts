import { TimeSlot } from './booking.model';

export type UserRole = 'student' | 'owner' | 'admin';
export type SelfRegisterRole = Exclude<UserRole, 'admin'>;

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  city: string;
  avatarUrl?: string;
  active?: boolean;
  emailVerifiedAt?: string | null;
  createdAt: string;
  preferences?: UserPreferences;
}

export interface UserPreferences {
  targetExam?: string;
  preferredSlot?: TimeSlot;
}

export interface ProfileUpdate {
  name: string;
  phone: string;
  city: string;
  preferences: UserPreferences;
}

export interface AuthSession {
  user: User;
  token: string;
  expiresAt: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  remember: boolean;
}

export interface RegisterPayload {
  name: string;
  email: string;
  phone: string;
  city: string;
  password: string;
  role: SelfRegisterRole;
}

export const ROLE_HOME: Readonly<Record<UserRole, string>> = {
  student: '/student/dashboard',
  owner: '/owner/dashboard',
  admin: '/admin/dashboard',
};

export const ROLE_LABEL: Readonly<Record<UserRole, string>> = {
  student: 'Student',
  owner: 'Library Owner',
  admin: 'Administrator',
};
