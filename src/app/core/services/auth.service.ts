import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ApiService, apiError } from '../api/api.service';
import { SessionService } from '../api/session.service';
import { CompanyProfile, Role } from '../erp/erp.models';
import { roleCan } from '../erp/roles.util';
import { AuthUser } from '../models/auth.models';

/** Response of `POST /auth/login` and `POST /auth/register`. */
export interface AuthResponse { token: string; user: AuthUser; }

/** Body of `POST /auth/register`: the company and its first admin user. */
export interface RegisterRequest {
  company: CompanyProfile;
  admin: { name: string; email: string; phone: string; password: string };
}

export interface AuthResult { ok: boolean; error?: string; }

const ROLE_TITLE: Record<string, string> = { Admin: 'Company Admin', Dispatcher: 'Traffic In-charge', Accountant: 'Accounts', Driver: 'Driver' };
const initialsOf = (name: string): string => name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'U';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly _currentUser = signal<AuthUser | null>(null);

  readonly currentUser = this._currentUser.asReadonly();
  readonly isAuthenticated = computed(() => !!this._currentUser());
  readonly role = computed<string | null>(() => this._currentUser()?.role ?? null);
  /** Roles saved by the company. The data store keeps this in step with `/roles`. */
  readonly roles = signal<readonly Role[]>([]);

  constructor() {
    // The interceptor clears the token when the server answers 401; drop the user with it.
    effect(() => { if (!this.session.token()) untracked(() => this._currentUser.set(null)); });
  }

  /** `POST /auth/login` */
  async signIn(email: string, password: string): Promise<AuthResult> {
    try {
      const res = await this.api.post<AuthResponse>('auth/login', { email: email.trim().toLowerCase(), password });
      return this.accept(res);
    } catch (e) {
      return { ok: false, error: apiError(e) };
    }
  }

  /** `POST /auth/register`: creates the company with its first admin and signs that admin in. */
  async register(request: RegisterRequest): Promise<AuthResult> {
    try {
      const res = await this.api.post<AuthResponse>('auth/register', request);
      return this.accept(res);
    } catch (e) {
      return { ok: false, error: apiError(e) };
    }
  }

  /** `GET /auth/me`: restores the signed-in user after a page refresh. Runs once before the app starts. */
  async restore(): Promise<void> {
    if (!this.session.token()) return;
    try {
      this._currentUser.set(this.normalize(await this.api.get<AuthUser>('auth/me')));
    } catch (e) {
      // Only a rejected token ends the session; if the server is just unreachable the token is kept for the next try.
      if (e instanceof HttpErrorResponse && (e.status === 401 || e.status === 403)) this.session.set(null);
    }
  }

  /** Starts a session from a token and user the API has issued. */
  startSession(token: string, user: AuthUser): void {
    this.session.set(token);
    this._currentUser.set(this.normalize(user));
  }

  logout(): void {
    this.session.set(null);
    this._currentUser.set(null);
    this.router.navigateByUrl('/login');
  }

  /** Whether the signed-in user's role may open a menu route. Menu, search, dashboard and route guard all ask here. */
  canAccessRoute(route: string): boolean {
    const role = this.role();
    return !!role && roleCan(role, route, this.roles());
  }

  private accept(res: AuthResponse | null): AuthResult {
    if (!res?.token || !res.user?.email || !res.user.role) return { ok: false, error: 'The server sent an unexpected sign-in response.' };
    this.startSession(res.token, res.user);
    return { ok: true };
  }

  private normalize(u: AuthUser): AuthUser {
    return { ...u, title: u.title || ROLE_TITLE[u.role] || u.role, avatarInitials: u.avatarInitials || initialsOf(u.fullName || u.email) };
  }
}
