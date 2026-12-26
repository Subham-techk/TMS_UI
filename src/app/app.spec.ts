import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { API_TEST_PROVIDERS, signInWithSampleData } from './core/erp/erp.testing';
import { AuthService } from './core/services/auth.service';
import { APP_MODULES } from './core/services/navigation.config';

describe('Transport ERP app', () => {
  let auth: AuthService;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({ providers: [...API_TEST_PROVIDERS, provideRouter(routes)] }).compileComponents();
    auth = TestBed.inject(AuthService);
    signInWithSampleData('Admin');
    harness = await RouterTestingHarness.create();
  });

  const text = () => (harness.routeNativeElement?.ownerDocument.body.textContent ?? '');

  it('renders every menu screen for the admin without errors', async () => {
    for (const item of APP_MODULES.flatMap((m) => m.items)) {
      await harness.navigateByUrl(item.route);
      harness.detectChanges();
      expect(TestBed.inject(Router).url).withContext(item.route).toBe(item.route);
      expect(text().length).withContext(item.route).toBeGreaterThan(200);
    }
  });

  it('shows the full menu to admin and a short one to the driver', async () => {
    await harness.navigateByUrl('/dashboard');
    harness.detectChanges();
    const menu = () => document.querySelector('aside.sidebar')!.textContent!;
    expect(menu()).toContain('Masters');
    expect(menu()).toContain('Billing & Accounts');
    expect(text()).toContain('Work in progress');

    signInWithSampleData('Driver');
    harness.detectChanges();
    expect(menu()).toContain('Dispatch');
    expect(menu()).not.toContain('Billing & Accounts');
    expect(menu()).not.toContain('Masters');
  });

  it('keeps roles out of screens they cannot open', async () => {
    signInWithSampleData('Dispatcher');
    await harness.navigateByUrl('/accounts/invoices');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    signInWithSampleData('Accountant');
    await harness.navigateByUrl('/masters/vehicles');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    await harness.navigateByUrl('/accounts/invoices');
    expect(TestBed.inject(Router).url).toBe('/accounts/invoices');
  });

  it('sends signed-out visitors to the login page', async () => {
    auth.logout();
    await harness.navigateByUrl('/masters/customers');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('gives a role created by the company only the menus ticked for it', async () => {
    const store = signInWithSampleData('Branch Manager');
    store.save('roles', { id: '', name: 'Branch Manager', description: '', permissions: ['/sales/lr', '/reports/lr-register'], status: 'Active' });
    await harness.navigateByUrl('/sales/lr');
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/sales/lr');
    const menu = document.querySelector('aside.sidebar')!.textContent!;
    expect(menu).toContain('LR / Bilty');
    expect(menu).toContain('LR Register');
    expect(menu).not.toContain('GST Register');
    expect(menu).not.toContain('Bookings');
    expect(menu).not.toContain('Dispatch');
    expect(menu).not.toContain('Administration');
    await harness.navigateByUrl('/reports/lr-register');
    expect(TestBed.inject(Router).url).toBe('/reports/lr-register');
    await harness.navigateByUrl('/reports/gst');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    await harness.navigateByUrl('/admin/roles');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });

  it('lets the company change a standard role, but never the admin', async () => {
    const store = signInWithSampleData('Dispatcher');
    await harness.navigateByUrl('/dispatch/trips');
    expect(TestBed.inject(Router).url).toBe('/dispatch/trips');
    store.save('roles', { id: '', name: 'Dispatcher', description: '', permissions: ['/sales/lr'], status: 'Active' });
    await harness.navigateByUrl('/masters/vehicles');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    await harness.navigateByUrl('/sales/lr');
    expect(TestBed.inject(Router).url).toBe('/sales/lr');

    const admin = signInWithSampleData('Admin');
    admin.save('roles', { id: '', name: 'Admin', description: '', permissions: [], status: 'Inactive' });
    await harness.navigateByUrl('/admin/roles');
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/admin/roles');
    expect(text()).toContain('Roles & Permissions');
    expect(text()).toContain('Full access. Cannot be changed.');
  });

  it('opens only the dashboard for a role that is switched off or unknown', async () => {
    const store = signInWithSampleData('Temp Staff');
    await harness.navigateByUrl('/sales/lr');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    store.save('roles', { id: '', name: 'Temp Staff', description: '', permissions: ['/sales/lr'], status: 'Inactive' });
    await harness.navigateByUrl('/sales/lr');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });
});
