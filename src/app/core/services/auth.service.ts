import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, delay, map, of, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  AuthSession,
  LoginCredentials,
  ProfileUpdate,
  ROLE_HOME,
  RegisterPayload,
  User,
  UserRole,
} from '../models';
import { createApiError } from '../utils/api-error';
import { resolveRelativeDates } from '../utils/date';
import { createId } from '../utils/id';
import { ApiService } from './api.service';
import { StorageService } from './storage.service';

/** Demo-only record shape used by the mock backend (assets/mock-data/users.json). */
interface MockUserRecord extends User {
  password: string;
}

const SESSION_KEY = 'session';
const REGISTERED_USERS_KEY = 'mock-registered-users';
const USER_OVERRIDES_KEY = 'mock-user-overrides';
const RESET_TOKEN_KEY = 'mock-password-reset';
const EMAIL_VERIFY_KEY = 'mock-email-verification';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly storage = inject(StorageService);
  private readonly router = inject(Router);

  private readonly sessionState = signal<AuthSession | null>(this.restoreSession());

  readonly session = this.sessionState.asReadonly();
  readonly user = computed(() => this.sessionState()?.user ?? null);
  readonly role = computed(() => this.user()?.role ?? null);
  readonly isAuthenticated = computed(() => this.sessionState() !== null);

  token(): string | null {
    return this.sessionState()?.token ?? null;
  }

  homeRoute(role: UserRole | null = this.role()): string {
    return role ? ROLE_HOME[role] : '/';
  }

  hasRole(roles: readonly UserRole[]): boolean {
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  login(credentials: LoginCredentials): Observable<User> {
    const request$ = this.api.useMock
      ? this.mockLogin(credentials)
      : this.api
          .post<ApiResponse<AuthSession>>('auth/login', {
            email: credentials.email,
            password: credentials.password,
          })
          .pipe(map((res) => res.data));

    return request$.pipe(
      tap((session) => this.persist(session, credentials.remember)),
      map((session) => session.user),
    );
  }

  register(payload: RegisterPayload): Observable<User> {
    const request$ = this.api.useMock
      ? this.mockRegister(payload)
      : this.api.post<ApiResponse<AuthSession>>('auth/register', payload).pipe(map((res) => res.data));

    return request$.pipe(
      tap((session) => this.persist(session, true)),
      map((session) => session.user),
    );
  }

  logout(redirect = true): void {
    if (!this.api.useMock && this.token()) {
      this.api.post<void>('auth/logout', {}).subscribe({ error: () => undefined });
    }
    this.sessionState.set(null);
    this.storage.remove(SESSION_KEY);
    if (redirect) {
      void this.router.navigate(['/auth/login']);
    }
  }

  updateProfile(update: ProfileUpdate): Observable<User> {
    const session = this.sessionState();
    if (!session) return throwError(() => createApiError(401, 'Please sign in again.'));
    const request$: Observable<User> = this.api.useMock
      ? of<User>({ ...session.user, ...update, name: update.name.trim() }).pipe(
          delay(environment.mockLatencyMs),
          tap((user) => this.saveOverride(user.id, user)),
        )
      : this.api.put<ApiResponse<User>>('auth/me', update).pipe(map((res) => res.data));
    return request$.pipe(tap((user) => this.updateSessionUser(user)));
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    const user = this.user();
    if (!user) return throwError(() => createApiError(401, 'Please sign in again.'));
    if (!this.api.useMock) {
      return this.api.put<void>('auth/password', {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: newPassword,
      });
    }

    return this.mockUsers().pipe(
      switchMap((users) => {
        const record = users.find((u) => u.id === user.id);
        if (!record || record.password !== currentPassword) {
          throw createApiError(422, 'Your current password is incorrect.', {
            currentPassword: ['Your current password is incorrect.'],
          });
        }
        this.saveOverride(user.id, { password: newPassword });
        return of(undefined);
      }),
    );
  }

  requestPasswordReset(email: string): Observable<{ demoToken?: string }> {
    if (!this.api.useMock) {
      return this.api.post<ApiResponse<void>>('auth/forgot-password', { email }).pipe(map(() => ({})));
    }
    return this.mockUsers().pipe(
      map((users) => {
        const account = users.find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
        if (!account) return {};
        const demoToken = createId('reset');
        this.storage.set(RESET_TOKEN_KEY, { email: account.email, token: demoToken, expiresAt: Date.now() + 60 * 60 * 1000 });
        return { demoToken };
      }),
    );
  }

  resetPassword(email: string, token: string, password: string): Observable<void> {
    if (!this.api.useMock) {
      return this.api.post<ApiResponse<void>>('auth/reset-password', {
        email,
        token,
        password,
        password_confirmation: password,
      }).pipe(map(() => undefined));
    }
    const reset = this.storage.get<{ email: string; token: string; expiresAt: number }>(RESET_TOKEN_KEY);
    if (
      !reset ||
      reset.expiresAt < Date.now() ||
      reset.email !== email.trim().toLowerCase() ||
      reset.token !== token
    ) {
      return throwError(() => createApiError(422, 'This password reset link is invalid or has expired.'));
    }
    return this.mockUsers().pipe(
      map((users) => {
        const account = users.find((item) => item.email.toLowerCase() === reset.email);
        if (!account) throw createApiError(422, 'This password reset link is invalid or has expired.');
        this.saveOverride(account.id, { password });
        this.storage.remove(RESET_TOKEN_KEY);
      }),
    );
  }

  verifyEmail(id: string, hash: string): Observable<void> {
    if (!this.api.useMock) {
      return this.api.post<ApiResponse<void>>('auth/email/verify', { id, hash }).pipe(map(() => undefined));
    }
    const user = this.user();
    const verification = this.storage.get<{ userId: string; token: string }>(EMAIL_VERIFY_KEY);
    if (!user || user.id !== id || !verification || verification.userId !== id || verification.token !== hash) {
      return throwError(() => createApiError(403, 'This verification link is invalid.'));
    }
    this.updateSessionUser({ ...user, emailVerifiedAt: new Date().toISOString() });
    this.storage.remove(EMAIL_VERIFY_KEY);
    return of(undefined);
  }

  resendVerificationEmail(): Observable<{ demoUrl?: string }> {
    if (!this.api.useMock) {
      return this.api.post<ApiResponse<void>>('auth/email/verification-notification', {}).pipe(map(() => ({})));
    }
    const user = this.user();
    if (!user) return throwError(() => createApiError(401, 'Please sign in to request email verification.'));
    const token = createId('verify');
    this.storage.set(EMAIL_VERIFY_KEY, { userId: user.id, token });
    return of({ demoUrl: `/verify-email/${encodeURIComponent(user.id)}/${encodeURIComponent(token)}` }).pipe(
      delay(environment.mockLatencyMs),
    );
  }

  // ---- Mock backend -------------------------------------------------------

  private mockLogin({ email, password }: LoginCredentials): Observable<AuthSession> {
    return this.mockUsers().pipe(
      map((users) => {
        const match = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
        if (!match || match.password !== password || match.active === false) {
          throw createApiError(401, 'Invalid email or password.');
        }
        return this.createSession(this.stripPassword(match));
      }),
    );
  }

  private mockRegister(payload: RegisterPayload): Observable<AuthSession> {
    return this.mockUsers().pipe(
      map((users) => {
        const email = payload.email.trim().toLowerCase();
        if (users.some((u) => u.email.toLowerCase() === email)) {
          throw createApiError(422, 'This email is already registered.', {
            email: ['This email is already registered.'],
          });
        }
        const record: MockUserRecord = {
          id: `u-${payload.role}-${Date.now()}`,
          name: payload.name.trim(),
          email,
          phone: payload.phone,
          city: payload.city,
          role: payload.role,
          password: payload.password,
          createdAt: new Date().toISOString(),
        };
        this.storage.set(REGISTERED_USERS_KEY, [...this.registeredUsers(), record]);
        return this.createSession(this.stripPassword(record));
      }),
    );
  }

  private mockUsers(): Observable<MockUserRecord[]> {
    const overrides = this.storage.get<Record<string, Partial<MockUserRecord>>>(USER_OVERRIDES_KEY) ?? {};
    return this.api
      .mock<MockUserRecord[]>('users')
      .pipe(map((seed) => [...resolveRelativeDates(seed), ...this.registeredUsers()].map((u) => ({ ...u, ...overrides[u.id] }))));
  }

  private registeredUsers(): MockUserRecord[] {
    return this.storage.get<MockUserRecord[]>(REGISTERED_USERS_KEY) ?? [];
  }

  private stripPassword(record: MockUserRecord): User {
    const { password: _password, ...user } = record;
    return user;
  }

  private createSession(user: User): AuthSession {
    return {
      user,
      token: `mock.${btoa(user.id)}.${Date.now()}`,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    };
  }

  private saveOverride(userId: string, patch: Partial<MockUserRecord>): void {
    const overrides = this.storage.get<Record<string, Partial<MockUserRecord>>>(USER_OVERRIDES_KEY) ?? {};
    overrides[userId] = { ...overrides[userId], ...patch };
    this.storage.set(USER_OVERRIDES_KEY, overrides);
  }

  // ---- Session persistence ------------------------------------------------

  private updateSessionUser(user: User): void {
    const session = this.sessionState();
    if (!session) return;
    const updated: AuthSession = { ...session, user };
    this.sessionState.set(updated);
    const area = this.storage.get<AuthSession>(SESSION_KEY, 'local') ? 'local' : 'session';
    this.storage.set(SESSION_KEY, updated, area);
  }

  private persist(session: AuthSession, remember: boolean): void {
    this.sessionState.set(session);
    this.storage.remove(SESSION_KEY);
    this.storage.set(SESSION_KEY, session, remember ? 'local' : 'session');
  }

  private restoreSession(): AuthSession | null {
    const session =
      this.storage.get<AuthSession>(SESSION_KEY, 'local') ?? this.storage.get<AuthSession>(SESSION_KEY, 'session');
    if (!session || new Date(session.expiresAt).getTime() <= Date.now()) {
      this.storage.remove(SESSION_KEY);
      return null;
    }
    return session;
  }
}
