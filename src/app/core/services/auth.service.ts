import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthUser, UserRole } from '../models/tms.models';

export interface DemoAccount extends AuthUser {
  password: string;
  description: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: 'USR-ADMIN',
    fullName: 'Alex Rivera',
    email: 'admin@meridiantms.io',
    password: 'password123',
    role: 'Admin',
    title: 'Fleet Operations Director',
    avatarInitials: 'AR',
    description: 'Full executive access across dispatch, fleet, partners, finance, and settings.'
  },
  {
    id: 'USR-DISP',
    fullName: 'Maya Lin',
    email: 'dispatch@meridiantms.io',
    password: 'password123',
    role: 'Dispatcher',
    title: 'Lead Dispatch Coordinator',
    avatarInitials: 'ML',
    description: 'Trip bookings, route lanes, vehicle allocation, drivers, and fuel tracking.'
  },
  {
    id: 'USR-ACCT',
    fullName: 'Jordan Blake',
    email: 'finance@meridiantms.io',
    password: 'password123',
    role: 'Accountant',
    title: 'Financial Controller',
    avatarInitials: 'JB',
    description: 'Income & expense ledger, customer invoicing, payments, and AR reports.'
  },
  {
    id: 'USR-DRV',
    fullName: 'Marcus Vance',
    email: 'm.vance@meridiantms.io',
    password: 'password123',
    role: 'Driver',
    title: 'Senior Linehaul Driver',
    avatarInitials: 'MV',
    linkedDriverId: 'DRV-201',
    description: 'Personal trip queue, delivery updates, assigned tractor, and fuel logs.'
  }
];

const ROUTE_ROLE_MATRIX: Record<string, UserRole[]> = {
  '/dashboard': ['Admin', 'Dispatcher', 'Accountant', 'Driver'],
  '/trips': ['Admin', 'Dispatcher', 'Driver'],
  '/routes': ['Admin', 'Dispatcher'],
  '/fleet': ['Admin', 'Dispatcher'],
  '/vehicles': ['Admin', 'Dispatcher', 'Driver'],
  '/drivers': ['Admin', 'Dispatcher'],
  '/fuel-maintenance': ['Admin', 'Dispatcher', 'Driver'],
  '/parties': ['Admin', 'Dispatcher', 'Accountant'],
  '/parties/customers': ['Admin', 'Dispatcher', 'Accountant'],
  '/parties/vendors': ['Admin', 'Accountant'],
  '/finance/ledger': ['Admin', 'Accountant'],
  '/finance/invoices': ['Admin', 'Accountant'],
  '/reports': ['Admin', 'Accountant'],
  '/settings': ['Admin']
};

const AUTH_STORAGE_KEY = 'meridian_tms_auth_user_v1';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly router = inject(Router);

  private readonly _currentUser = signal<AuthUser | null>(this.loadStoredUser());

  readonly currentUser = this._currentUser.asReadonly();
  readonly isAuthenticated = computed(() => !!this._currentUser());
  readonly role = computed<UserRole | null>(() => this._currentUser()?.role ?? null);

  login(email: string, password: string, preferredRole?: UserRole): { ok: boolean; error?: string } {
    const normalizedEmail = email.trim().toLowerCase();
    const matched = DEMO_ACCOUNTS.find((a) => a.email.toLowerCase() === normalizedEmail);

    if (matched) {
      if (password !== matched.password) {
        return { ok: false, error: 'Incorrect password. Demo password is "password123".' };
      }
      this.persistUser(matched);
      return { ok: true };
    }

    // Allow custom valid corporate login using selected role when password >= 6 chars
    if (!normalizedEmail.includes('@') || password.trim().length < 6) {
      return { ok: false, error: 'Enter a valid email and password (min 6 characters).' };
    }

    const fallbackRole: UserRole = preferredRole ?? 'Admin';
    const template = DEMO_ACCOUNTS.find((a) => a.role === fallbackRole) ?? DEMO_ACCOUNTS[0];
    const namePart = normalizedEmail.split('@')[0].replace(/[._-]+/g, ' ');
    const formattedName =
      namePart
        .split(' ')
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ') || template.fullName;
    const initials = formattedName
      .split(' ')
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join('');

    this.persistUser({
      ...template,
      id: `USR-${fallbackRole.toUpperCase()}`,
      fullName: formattedName,
      email: normalizedEmail,
      avatarInitials: initials || template.avatarInitials
    });
    return { ok: true };
  }

  loginAsRole(role: UserRole): void {
    const account = DEMO_ACCOUNTS.find((a) => a.role === role) ?? DEMO_ACCOUNTS[0];
    this.persistUser(account);
  }

  logout(): void {
    this._currentUser.set(null);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    this.router.navigateByUrl('/login');
  }

  canAccessRoute(route: string, roleOverride?: UserRole | null): boolean {
    const activeRole = roleOverride ?? this.role();
    if (!activeRole) return false;
    const allowed = ROUTE_ROLE_MATRIX[route];
    return allowed ? allowed.includes(activeRole) : true;
  }

  private persistUser(account: AuthUser): void {
    const user: AuthUser = {
      id: account.id,
      fullName: account.fullName,
      email: account.email,
      role: account.role,
      title: account.title,
      avatarInitials: account.avatarInitials,
      linkedDriverId: account.linkedDriverId
    };
    this._currentUser.set(user);
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    } catch {
      // Ignore storage errors
    }
  }

  private loadStoredUser(): AuthUser | null {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthUser;
      if (parsed && parsed.email && parsed.role) {
        return parsed;
      }
    } catch {
      // Ignore malformed storage
    }
    return null;
  }
}
