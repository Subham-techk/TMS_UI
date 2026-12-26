import { CollectionKey } from '../erp/erp.models';

/** Base URL of the backend. Change this one line when the API is hosted elsewhere. */
export const API_BASE_URL = 'https://localhost:7001/api';

/** REST resource path of every data collection, e.g. `GET {API_BASE_URL}/lorry-receipts`. */
export const RESOURCE: Record<CollectionKey, string> = {
  customers: 'customers',
  vendors: 'vendors',
  vehicles: 'vehicles',
  drivers: 'drivers',
  routes: 'routes',
  materials: 'materials',
  rates: 'rate-contracts',
  branches: 'branches',
  roles: 'roles',
  users: 'users',
  quotations: 'quotations',
  bookings: 'bookings',
  lrs: 'lorry-receipts',
  trips: 'trips',
  fuel: 'fuel-logs',
  maintenance: 'maintenance-jobs',
  tyres: 'tyres',
  invoices: 'invoices',
  receipts: 'receipts',
  vendorPayments: 'vendor-payments',
  settlements: 'settlements',
  vouchers: 'vouchers'
};

/** Collections in the order they are created on the server: masters first, then documents that refer to them. */
export const COLLECTIONS = Object.keys(RESOURCE) as CollectionKey[];
