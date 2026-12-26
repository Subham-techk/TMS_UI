import { Route, Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/guards/auth.guard';
import { ROUTE_ROLES } from './core/services/navigation.config';
import { ShellComponent } from './layout/shell/shell.component';
import type { CrudConfig } from './shared/components/crud-page/crud.types';

const APP = 'Meridian TMS';
const configs = () => import('./features/erp/crud.configs');
type ConfigName = Exclude<keyof Awaited<ReturnType<typeof configs>>, 'BUSINESS_TYPES'>;

/** A menu screen. Its allowed roles come from the navigation config, so menu and guard never disagree. */
function page(path: string, title: string, extra: Partial<Route>): Route {
  return { path, title: `${title} · ${APP}`, canActivate: [roleGuard], ...extra, data: { roles: ROUTE_ROLES[`/${path.replace('/:tab', '')}`] ?? ROUTE_ROLES[`/${path}`], ...extra.data } };
}

/** A list-and-form screen driven by a config object. */
function crud(path: string, title: string, name: ConfigName): Route {
  return page(path, title, {
    loadComponent: () => import('./shared/components/crud-page/crud-page.component').then((m) => m.CrudPageComponent),
    resolve: { config: () => configs().then((m) => m[name] as CrudConfig) }
  });
}

const REPORT_TABS = ['trip-profit', 'outstanding', 'customer-ledger', 'vehicle', 'lr-register', 'gst'];

export const routes: Routes = [
  {
    path: 'company-registration',
    title: `Register Company · ${APP}`,
    canActivate: [guestGuard],
    loadChildren: () => import('./features/cmonboarding/company-registration/company-registration.routes').then((m) => m.COMPANY_REGISTRATION_ROUTES)
  },
  { path: 'login', title: `Sign In · ${APP}`, canActivate: [guestGuard], loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent) },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'home', title: `All Modules · ${APP}`, loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent) },
      page('dashboard', 'Dashboard', { loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent) }),

      crud('masters/customers', 'Customers', 'CUSTOMERS'),
      crud('masters/vendors', 'Vendors & Transporters', 'VENDORS'),
      crud('masters/vehicles', 'Vehicles', 'VEHICLES'),
      crud('masters/drivers', 'Drivers', 'DRIVERS'),
      crud('masters/routes', 'Routes', 'ROUTES_CFG'),
      crud('masters/materials', 'Materials', 'MATERIALS'),
      crud('masters/rates', 'Rate Contracts', 'RATES'),

      crud('sales/quotations', 'Quotations', 'QUOTATIONS'),
      crud('sales/bookings', 'Bookings', 'BOOKINGS'),
      page('sales/lr', 'LR / Bilty', { loadComponent: () => import('./features/erp/lr.component').then((m) => m.LrComponent) }),

      page('dispatch/trips', 'Trips & Dispatch', { loadComponent: () => import('./features/erp/trips.component').then((m) => m.TripsComponent) }),
      page('dispatch/tracking', 'Tracking', { loadComponent: () => import('./features/erp/tracking.component').then((m) => m.TrackingComponent) }),
      page('dispatch/pod', 'Proof of Delivery', { loadComponent: () => import('./features/erp/pod.component').then((m) => m.PodComponent) }),

      crud('fleet/fuel', 'Fuel Log', 'FUEL'),
      crud('fleet/maintenance', 'Maintenance', 'MAINTENANCE'),
      crud('fleet/tyres', 'Tyres', 'TYRES'),
      page('fleet/compliance', 'Document Expiry', { loadComponent: () => import('./features/erp/registers.component').then((m) => m.ComplianceComponent) }),

      page('accounts/invoices', 'Freight Invoices', { loadComponent: () => import('./features/erp/invoices.component').then((m) => m.InvoicesComponent) }),
      page('accounts/receipts', 'Customer Receipts', { loadComponent: () => import('./features/erp/receipts.component').then((m) => m.ReceiptsComponent) }),
      page('accounts/vendor-payments', 'Transporter Payments', { data: { mode: 'vendor' }, loadComponent: () => import('./features/erp/settle.component').then((m) => m.SettleComponent) }),
      page('accounts/settlements', 'Driver Settlement', { data: { mode: 'driver' }, loadComponent: () => import('./features/erp/settle.component').then((m) => m.SettleComponent) }),
      crud('accounts/vouchers', 'Expense & Income', 'VOUCHERS'),
      page('accounts/cashbook', 'Cash & Bank Book', { loadComponent: () => import('./features/erp/registers.component').then((m) => m.CashbookComponent) }),

      { path: 'reports', pathMatch: 'full', redirectTo: 'reports/trip-profit' },
      {
        path: 'reports/:tab', title: `Reports · ${APP}`, canActivate: [roleGuard], data: { roles: ROUTE_ROLES['/reports/trip-profit'] },
        canMatch: [(_r: Route, segments: { path: string }[]) => REPORT_TABS.includes(segments[1]?.path)],
        loadComponent: () => import('./features/erp/reports.component').then((m) => m.ReportsComponent)
      },

      page('admin/company', 'Company Profile', { loadComponent: () => import('./features/erp/company.component').then((m) => m.CompanyComponent) }),
      crud('admin/branches', 'Branches', 'BRANCHES'),
      crud('admin/users', 'Users & Roles', 'USERS')
    ]
  },
  { path: '**', redirectTo: 'dashboard' }
];
