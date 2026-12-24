import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { routes } from '../../app.routes';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes)]
    });
    auth = TestBed.inject(AuthService);
  });

  it('should start unauthenticated when localStorage is empty', () => {
    expect(auth.isAuthenticated()).toBeFalse();
    expect(auth.role()).toBeNull();
  });

  it('should reject invalid demo password and accept valid credentials', () => {
    const bad = auth.login('admin@meridiantms.io', 'wrong');
    expect(bad.ok).toBeFalse();
    expect(auth.isAuthenticated()).toBeFalse();

    const ok = auth.login('finance@meridiantms.io', 'password123');
    expect(ok.ok).toBeTrue();
    expect(auth.isAuthenticated()).toBeTrue();
    expect(auth.role()).toBe('Accountant');
  });

  it('should enforce role-based route permissions accurately', () => {
    auth.loginAsRole('Admin');
    expect(auth.canAccessRoute('/settings')).toBeTrue();
    expect(auth.canAccessRoute('/finance/invoices')).toBeTrue();

    auth.loginAsRole('Dispatcher');
    expect(auth.canAccessRoute('/trips')).toBeTrue();
    expect(auth.canAccessRoute('/settings')).toBeFalse();
    expect(auth.canAccessRoute('/finance/invoices')).toBeFalse();

    auth.loginAsRole('Accountant');
    expect(auth.canAccessRoute('/finance/invoices')).toBeTrue();
    expect(auth.canAccessRoute('/drivers')).toBeFalse();

    auth.loginAsRole('Driver');
    expect(auth.canAccessRoute('/trips')).toBeTrue();
    expect(auth.canAccessRoute('/vehicles')).toBeTrue();
    expect(auth.canAccessRoute('/finance/ledger')).toBeFalse();
  });
});
