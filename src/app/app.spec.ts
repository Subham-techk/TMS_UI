import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { AuthService } from './core/services/auth.service';
import { Router } from '@angular/router';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { HomeComponent } from './features/home/home.component';
import { InvoicesComponent } from './features/invoices/invoices.component';
import { LoginComponent } from './features/auth/login.component';
import { TripsComponent } from './features/trips/trips.component';
import { ShellComponent } from './layout/shell/shell.component';

describe('Meridian TMS ERP App', () => {
  let auth: AuthService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App, ShellComponent, TripsComponent, InvoicesComponent, DashboardComponent, LoginComponent],
      providers: [provideRouter(routes)]
    }).compileComponents();
    auth = TestBed.inject(AuthService);
    auth.loginAsRole('Admin');
  });

  it('should create the root app shell', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should list role-filtered modules on the home page', () => {
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Trips & Dispatch');
    expect(el.textContent).toContain('Finance & Billing');
    expect(el.textContent).toContain('Administration');

    auth.loginAsRole('Driver');
    fixture.detectChanges();
    expect(el.textContent).toContain('Trips & Dispatch');
    expect(el.textContent).not.toContain('Finance & Billing');
    expect(el.textContent).not.toContain('System Settings');
  });

  it('should filter home modules by the search box', () => {
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    (fixture.componentInstance as any).query.set('invoice');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Finance & Billing');
    expect(el.textContent).not.toContain('Fleet & Resources');
  });

  it('should hide the sidebar on home and show only the active module menu inside a module', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('aside.sidebar')).toBeNull();

    await router.navigateByUrl('/fleet');
    fixture.detectChanges();
    const sidebar = el.querySelector('aside.sidebar') as HTMLElement;
    expect(sidebar).not.toBeNull();
    expect(sidebar.textContent).toContain('Fleet & Resources');
    expect(sidebar.textContent).toContain('Driver Management');
    expect(sidebar.textContent).not.toContain('Invoices & Payments');
    expect(sidebar.textContent).not.toContain('Trips & Bookings');
  });

  it('should switch dashboard views according to signed-in role', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Revenue vs. Operating Expenses');

    auth.loginAsRole('Dispatcher');
    fixture.detectChanges();
    expect(el.textContent).toContain('Dispatch Queue (Pending & Assigned)');

    auth.loginAsRole('Accountant');
    fixture.detectChanges();
    expect(el.textContent).toContain('Open & Overdue Customer Invoices');

    auth.loginAsRole('Driver');
    fixture.detectChanges();
    expect(el.textContent).toContain('My Assigned Trips & Route Manifest');
  });

  it('should validate required fields on Trip booking reactive form', () => {
    const fixture = TestBed.createComponent(TripsComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance as any;
    cmp.openCreate();
    expect(cmp.form.invalid).toBeTrue();
    cmp.form.patchValue({ cargoDescription: 'Medical Supplies' });
    expect(cmp.form.valid).toBeTrue();
  });

  it('should compute invoice subtotal and tax totals dynamically in InvoicesComponent', () => {
    const fixture = TestBed.createComponent(InvoicesComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance as any;
    cmp.openCreate();
    cmp.addLineItem('Detention Fee', 2, 100);
    expect(cmp.formSubtotal()).toBe(2600);
    expect(cmp.formTotal()).toBe(2821);
  });

  it('should validate LoginComponent reactive form', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance as any;
    cmp.form.patchValue({ email: 'invalid-email', password: '123' });
    expect(cmp.form.invalid).toBeTrue();
    cmp.form.patchValue({ email: 'dispatch@meridiantms.io', password: 'password123' });
    expect(cmp.form.valid).toBeTrue();
  });
});
