import type { UserRole } from '../models/auth.models';
import type { IconName } from '../../shared/components/app-icon/app-icon.component';

export interface ModuleMenuItem {
  label: string;
  route: string;
  icon: IconName;
  roles: UserRole[];
  /** Short explanation shown in search and on the module launcher. */
  hint: string;
}

export interface AppModule {
  id: 'overview' | 'masters' | 'sales' | 'dispatch' | 'fleet' | 'accounts' | 'reports' | 'admin';
  label: string;
  tagline: string;
  description: string;
  icon: IconName;
  accent: string;
  accentSoft: string;
  items: ModuleMenuItem[];
}

export const HOME_ROUTE = '/home';
export const LANDING_ROUTE = '/dashboard';

const ALL: UserRole[] = ['Admin', 'Dispatcher', 'Accountant', 'Driver'];
const OPS: UserRole[] = ['Admin', 'Dispatcher'];
const FIN: UserRole[] = ['Admin', 'Accountant'];
const OFFICE: UserRole[] = ['Admin', 'Dispatcher', 'Accountant'];
const ROAD: UserRole[] = ['Admin', 'Dispatcher', 'Driver'];

/** The menu, in the order work flows through a transport company. */
export const APP_MODULES: AppModule[] = [
  {
    id: 'overview', label: 'Overview', tagline: 'Today at a glance', description: 'Live dashboard of bookings, running vehicles, pending work and money due.',
    icon: 'dashboard', accent: '#0f766e', accentSoft: '#e6f4f2',
    items: [{ label: 'Dashboard', route: '/dashboard', icon: 'dashboard', roles: ALL, hint: 'KPIs, pipeline and alerts' }]
  },
  {
    id: 'masters', label: 'Masters', tagline: 'Permanent records', description: 'Customers, transporters, vehicles, drivers, routes, materials and rate contracts.',
    icon: 'layers', accent: '#7c3aed', accentSoft: '#f1eaff',
    items: [
      { label: 'Customers', route: '/masters/customers', icon: 'building', roles: OFFICE, hint: 'Consignor, consignee, GST and credit terms' },
      { label: 'Vendors & Transporters', route: '/masters/vendors', icon: 'package', roles: OFFICE, hint: 'Market vehicle owners, pumps, workshops' },
      { label: 'Vehicles', route: '/masters/vehicles', icon: 'truck', roles: OPS, hint: 'Fleet register with document dates' },
      { label: 'Drivers', route: '/masters/drivers', icon: 'users', roles: OPS, hint: 'Licence, bank and salary details' },
      { label: 'Routes', route: '/masters/routes', icon: 'route', roles: OPS, hint: 'Lanes, distance and standard costs' },
      { label: 'Materials', route: '/masters/materials', icon: 'package', roles: OPS, hint: 'Goods with HSN and packing' },
      { label: 'Rate Contracts', route: '/masters/rates', icon: 'file-text', roles: FIN, hint: 'Customer-wise freight rates' }
    ]
  },
  {
    id: 'sales', label: 'Booking', tagline: 'Orders and bilty', description: 'Quote a customer, confirm the booking and issue the lorry receipt.',
    icon: 'clipboard-list', accent: '#0d8bc4', accentSoft: '#e5f4fb',
    items: [
      { label: 'Quotations', route: '/sales/quotations', icon: 'file-text', roles: OPS, hint: 'Freight quotes sent to customers' },
      { label: 'Bookings', route: '/sales/bookings', icon: 'clipboard-list', roles: OPS, hint: 'Confirmed pickup orders' },
      { label: 'LR / Bilty', route: '/sales/lr', icon: 'file-text', roles: OFFICE, hint: 'Lorry receipts with e-way bill' }
    ]
  },
  {
    id: 'dispatch', label: 'Dispatch', tagline: 'Trips and delivery', description: 'Place a vehicle, start the trip, follow it on the road and collect the POD.',
    icon: 'navigation', accent: '#ea580c', accentSoft: '#fff0e6',
    items: [
      { label: 'Trips & Dispatch', route: '/dispatch/trips', icon: 'truck', roles: ROAD, hint: 'Vehicle, driver, advance and expenses' },
      { label: 'Tracking', route: '/dispatch/tracking', icon: 'map-pin', roles: ROAD, hint: 'Running vehicles and status updates' },
      { label: 'Proof of Delivery', route: '/dispatch/pod', icon: 'check', roles: OFFICE, hint: 'Signed receipts, shortage and damage' }
    ]
  },
  {
    id: 'fleet', label: 'Fleet', tagline: 'Running the vehicles', description: 'Diesel, workshop jobs, tyres and every document that expires.',
    icon: 'truck', accent: '#b45309', accentSoft: '#fdf3e2',
    items: [
      { label: 'Fuel Log', route: '/fleet/fuel', icon: 'fuel', roles: ROAD, hint: 'Diesel slips and mileage' },
      { label: 'Maintenance', route: '/fleet/maintenance', icon: 'wrench', roles: OPS, hint: 'Service and repair job cards' },
      { label: 'Tyres', route: '/fleet/tyres', icon: 'settings', roles: OPS, hint: 'Tyre stock and fitment' },
      { label: 'Document Expiry', route: '/fleet/compliance', icon: 'shield', roles: OPS, hint: 'Insurance, permit, fitness, licence' }
    ]
  },
  {
    id: 'accounts', label: 'Billing & Accounts', tagline: 'Invoice to payment', description: 'Bill the customer, collect payment, pay transporters and settle drivers.',
    icon: 'wallet', accent: '#059669', accentSoft: '#e3f7ef',
    items: [
      { label: 'Freight Invoices', route: '/accounts/invoices', icon: 'file-text', roles: FIN, hint: 'GST freight bills from LRs' },
      { label: 'Customer Receipts', route: '/accounts/receipts', icon: 'wallet', roles: FIN, hint: 'Payments received and TDS' },
      { label: 'Transporter Payments', route: '/accounts/vendor-payments', icon: 'package', roles: FIN, hint: 'Lorry hire balance payable' },
      { label: 'Driver Settlement', route: '/accounts/settlements', icon: 'users', roles: FIN, hint: 'Advance against trip expenses' },
      { label: 'Expense & Income', route: '/accounts/vouchers', icon: 'clipboard-list', roles: FIN, hint: 'Office and other vouchers' },
      { label: 'Cash & Bank Book', route: '/accounts/cashbook', icon: 'bar-chart', roles: FIN, hint: 'Every rupee in and out' }
    ]
  },
  {
    id: 'reports', label: 'Reports', tagline: 'Registers and MIS', description: 'Trip profit, outstanding, ledgers and registers with CSV export.',
    icon: 'bar-chart', accent: '#db2777', accentSoft: '#fde8f2',
    items: [
      { label: 'Trip Profit & Loss', route: '/reports/trip-profit', icon: 'trending-up', roles: FIN, hint: 'Freight against cost per trip' },
      { label: 'Outstanding & Ageing', route: '/reports/outstanding', icon: 'clock', roles: FIN, hint: 'Receivables by age' },
      { label: 'Customer Ledger', route: '/reports/customer-ledger', icon: 'building', roles: FIN, hint: 'Invoices and receipts per customer' },
      { label: 'Vehicle Performance', route: '/reports/vehicle', icon: 'truck', roles: FIN, hint: 'Earnings, diesel and mileage' },
      { label: 'LR Register', route: '/reports/lr-register', icon: 'file-text', roles: FIN, hint: 'All lorry receipts' },
      { label: 'GST Register', route: '/reports/gst', icon: 'file-text', roles: FIN, hint: 'Invoice-wise tax summary' }
    ]
  },
  {
    id: 'admin', label: 'Administration', tagline: 'Company setup', description: 'Company profile, branches, users and document numbering.',
    icon: 'settings', accent: '#94795a', accentSoft: '#f5efe7',
    items: [
      { label: 'Company Profile', route: '/admin/company', icon: 'building', roles: ['Admin'], hint: 'GST, bank, numbering and terms' },
      { label: 'Branches', route: '/admin/branches', icon: 'map-pin', roles: ['Admin'], hint: 'Offices and hubs' },
      { label: 'Users', route: '/admin/users', icon: 'users', roles: ['Admin'], hint: 'Staff and the role each one has' },
      { label: 'Roles & Permissions', route: '/admin/roles', icon: 'shield', roles: ['Admin'], hint: 'Which menus each role can open' }
    ]
  }
];

export const ROUTE_ROLES: Record<string, UserRole[]> = Object.fromEntries(
  APP_MODULES.flatMap((m) => m.items.map((i) => [i.route, i.roles]))
);
