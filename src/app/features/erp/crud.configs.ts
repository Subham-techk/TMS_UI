import type {
  Booking, Branch, Customer, Driver, ErpUser, FuelLog, MaintenanceJob, Material, Quotation, RateContract, RouteMaster, Tyre, Vehicle, Vendor, Voucher
} from '../../core/erp/erp.models';
import type { ErpStore } from '../../core/erp/erp-store.service';
import { findRate } from '../../core/erp/erp.calc';
import { BUSINESS_TYPES, EXPENSE_HEADS, FREIGHT_TERMS, GST_MECHANISMS, INCOME_HEADS, PACKING, PAY_MODES, RATE_BASIS, VEHICLE_TYPES } from '../../core/erp/erp.lists';
import { PATTERNS, STATES, addDays, computeFreight, gstinMismatch, inr, inrShort, num, round2, sum, today } from '../../core/erp/erp.util';
import type { CrudConfig, FieldDef } from '../../shared/components/crud-page/crud.types';
import type { SelectOption } from '../../shared/components/searchable-select/searchable-select.component';

const f = (key: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, ...extra });
const sel = (key: string, label: string, options: FieldDef['options'], extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type: 'select', options, ...extra });
const numf = (key: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type: 'number', min: 0, ...extra });
const datef = (key: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type: 'date', ...extra });

const gstin = (required = false) => f('gstin', 'GSTIN', { upper: true, maxLength: 15, required, pattern: PATTERNS.gstin, patternMsg: 'GSTIN must be 15 characters, e.g. 27AABCS1429B1Z5.' });
const pan = (required = false) => f('pan', 'PAN', { upper: true, maxLength: 10, required, pattern: PATTERNS.pan, patternMsg: 'PAN must look like AABCS1429B.' });
const mobile = (key: string, label: string, required = false) => f(key, label, { maxLength: 10, required, pattern: PATTERNS.mobile, patternMsg: 'Enter a 10-digit mobile number.' });
const pincode = (required = true) => f('pincode', 'PIN Code', { maxLength: 6, required, pattern: PATTERNS.pincode, patternMsg: 'Enter a 6-digit PIN code.' });
const stateSel = (required = true) => sel('state', 'State', STATES, { required });
const ifsc = () => f('ifsc', 'IFSC', { upper: true, maxLength: 11, pattern: PATTERNS.ifsc, patternMsg: 'IFSC must look like HDFC0001234.' });
const ACTIVE = ['Active', 'Inactive'] as const;
const PARTY_STATUS = ['Active', 'On Hold', 'Inactive'] as const;

const docSection = (types: string[]) => ({
  title: 'Documents',
  repeat: {
    key: 'documents', itemLabel: 'Document',
    blank: () => ({ type: types[0], number: '', expiry: '', fileName: '' }),
    fields: [sel('type', 'Document Type', types, { required: true }), f('number', 'Document No.'), datef('expiry', 'Valid Till'), f('fileName', 'Scanned Copy', { type: 'file', hint: 'Only the file name is kept until file storage is connected.' })]
  }
});

const customerOpts = (s: ErpStore): SelectOption[] => s.customers().filter((c) => c.status !== 'Inactive').map((c) => ({ value: c.id, label: c.name, sublabel: `${c.city} · ${c.partyType}` }));
const vehicleOpts = (s: ErpStore): SelectOption[] => s.vehicles().map((v) => ({ value: v.id, label: v.regNo, sublabel: `${v.type} · ${v.status}` }));
const driverOpts = (s: ErpStore): SelectOption[] => s.drivers().map((d) => ({ value: d.id, label: d.name, sublabel: `${d.phone} · ${d.status}` }));
const cityOpts = (s: ErpStore): SelectOption[] => s.cities().map((c) => ({ value: c, label: c }));
const branchOpts = (s: ErpStore): SelectOption[] => s.branches().map((b) => ({ value: b.id, label: b.name, sublabel: b.city }));
const materialOpts = (s: ErpStore): SelectOption[] => s.materials().map((m) => ({ value: m.name, label: m.name, sublabel: `HSN ${m.hsn}` }));
const duplicate = <T extends { id: string }>(list: T[], row: T, pick: (x: T) => string): boolean => !!pick(row) && list.some((x) => x.id !== row.id && pick(x).toLowerCase() === pick(row).toLowerCase());

export const CUSTOMERS: CrudConfig<Customer> = {
  key: 'customers', eyebrow: 'Masters', title: 'Customers', singular: 'Customer',
  subtitle: 'Consignors, consignees and billing parties with GST, credit terms, sites and contacts.',
  note: 'Billing party details print on the freight invoice; consignor and consignee details print on the LR.',
  statusField: 'status', statusValues: PARTY_STATUS,
  search: (c) => `${c.code} ${c.name} ${c.gstin} ${c.city} ${c.contacts.map((x) => x.name + x.phone).join(' ')}`,
  stats: (rows, s) => [
    { label: 'Active Customers', value: rows.filter((c) => c.status === 'Active').length, icon: 'building', accent: 'blue' },
    { label: 'Total Outstanding', value: inrShort(sum(rows, (c) => s.customerOutstanding(c.id))), icon: 'wallet', accent: 'amber' },
    { label: 'Over Credit Limit', value: rows.filter((c) => c.creditLimit > 0 && s.customerOutstanding(c.id) > c.creditLimit).length, icon: 'alert-triangle', accent: 'red' },
    { label: 'On Hold', value: rows.filter((c) => c.status === 'On Hold').length, icon: 'lock', accent: 'slate' }
  ],
  columns: [
    { key: 'name', label: 'Customer', value: (c) => c.name, sub: (c) => `${c.code} · ${c.category}` },
    { key: 'partyType', label: 'Party Type', value: (c) => c.partyType, sub: (c) => `${c.city}, ${c.state}` },
    { key: 'gstin', label: 'GSTIN', value: (c) => c.gstin || 'Unregistered', sub: (c) => c.gstMechanism, kind: 'code' },
    { key: 'contact', label: 'Primary Contact', value: (c) => c.contacts[0]?.name ?? '—', sub: (c) => c.contacts[0]?.phone ?? '' },
    { key: 'terms', label: 'Credit', value: (c) => `${c.creditDays} days`, sub: (c) => `Limit ${inr(c.creditLimit)}` },
    { key: 'outstanding', label: 'Outstanding', value: (c, s) => s.customerOutstanding(c.id), kind: 'money' },
    { key: 'status', label: 'Status', value: (c) => c.status, kind: 'badge' }
  ],
  blank: (s) => ({
    id: '', code: s.nextCode('CUST', 'code', 'customers'), name: '', partyType: 'Consignor & Billing Party', category: '', status: 'Active', gstType: 'Regular', gstin: '', pan: '', tan: '', cin: '', msme: '',
    address: '', city: '', state: s.company().state, pincode: '', contacts: [{ name: '', role: 'Logistics', phone: '', email: '' }], sites: [], creditLimit: 0, creditDays: 30, openingBalance: 0,
    gstMechanism: s.company().gstMechanism, tdsPct: 2, billingCycle: 'Monthly', freightTerms: 'To Be Billed', podRequired: 'Yes', documents: [], remarks: ''
  }),
  validate: (c, s) => {
    if (c.gstType !== 'Unregistered' && !c.gstin) return 'GSTIN is required for a registered customer. Choose GST Type "Unregistered" if they have none.';
    if (duplicate(s.customers(), c, (x) => x.code)) return `Customer code ${c.code} is already in use.`;
    if (duplicate(s.customers(), c, (x) => x.gstin)) return 'Another customer already has this GSTIN.';
    return gstinMismatch(c.gstin, c.state, c.pan);
  },
  watch: ['gstin'],
  derive: (c) => (PATTERNS.gstin.test(c.gstin) && !c.pan ? { pan: c.gstin.slice(2, 12) } : null),
  sections: [
    { title: 'Basic', fields: [
      f('code', 'Customer Code', { required: true, upper: true }), sel('status', 'Status', PARTY_STATUS, { required: true }),
      f('name', 'Company Name', { required: true, full: true }),
      sel('partyType', 'Party Type', ['Consignor & Billing Party', 'Consignor', 'Consignee', 'Billing Party', 'Broker / Agent'], { required: true, hint: 'Consignor sends the goods, consignee receives them.' }),
      f('category', 'Industry', { placeholder: 'e.g. Automotive, FMCG' }), f('remarks', 'Remarks', { type: 'textarea' })
    ] },
    { title: 'Tax & KYC', fields: [
      sel('gstType', 'GST Type', ['Regular', 'Composition', 'Unregistered'], { required: true }), gstin(), pan(),
      f('tan', 'TAN', { upper: true, maxLength: 10, pattern: PATTERNS.tan, patternMsg: 'TAN must look like PNES12345B.' }), f('cin', 'CIN', { upper: true, maxLength: 21 }), f('msme', 'MSME / Udyam No.', { upper: true })
    ] },
    { title: 'Address', fields: [f('address', 'Billing Address', { required: true, type: 'textarea' }), f('city', 'City', { required: true }), stateSel(), pincode()] },
    { title: 'Contacts', repeat: { key: 'contacts', itemLabel: 'Contact', min: 1, blank: () => ({ name: '', role: 'Logistics', phone: '', email: '' }), fields: [
      f('name', 'Name', { required: true }), sel('role', 'Department', ['Owner', 'Logistics', 'Accounts', 'Purchase', 'Warehouse']), mobile('phone', 'Mobile', true), f('email', 'Email', { pattern: /^\S+@\S+\.\S+$/, patternMsg: 'Enter a valid email.' })
    ] } },
    { title: 'Sites', repeat: { key: 'sites', itemLabel: 'Site', blank: () => ({ label: '', type: 'Pickup', address: '', city: '', state: '', pincode: '', gstin: '' }), fields: [
      f('label', 'Site Name', { required: true, placeholder: 'e.g. Chakan Plant' }), sel('type', 'Used For', ['Pickup', 'Delivery', 'Pickup & Delivery', 'Billing'], { required: true }),
      f('address', 'Address', { required: true, type: 'textarea' }), f('city', 'City', { required: true }), stateSel(), pincode(false), gstin()
    ] } },
    { title: 'Billing', fields: [
      numf('creditLimit', 'Credit Limit (₹)'), numf('creditDays', 'Credit Days', { max: 365 }), numf('openingBalance', 'Opening Balance (₹)', { hint: 'Amount due from before this system.' }),
      sel('gstMechanism', 'GST on Freight', GST_MECHANISMS, { required: true, hint: 'RCM: customer pays GST. Forward: you charge it on the bill.' }), numf('tdsPct', 'TDS %', { max: 30, hint: 'Usually 1% or 2% under 194C.' }),
      sel('billingCycle', 'Billing Cycle', ['Per LR', 'Weekly', 'Fortnightly', 'Monthly']), sel('freightTerms', 'Default Freight Terms', FREIGHT_TERMS), sel('podRequired', 'POD Needed Before Billing', ['Yes', 'No'])
    ] },
    docSection(['GST Certificate', 'PAN Card', 'Rate Agreement', 'KYC Form', 'TDS Declaration', 'Other'])
  ]
};

export const VENDORS: CrudConfig<Vendor> = {
  key: 'vendors', eyebrow: 'Masters', title: 'Vendors & Transporters', singular: 'Vendor',
  subtitle: 'Market vehicle owners, brokers, fuel pumps and workshops you pay.',
  statusField: 'vendorType', statusValues: ['Market Transporter', 'Broker', 'Fuel Pump', 'Workshop', 'Other'],
  search: (v) => `${v.code} ${v.name} ${v.city} ${v.contactName} ${v.phone} ${v.pan}`,
  columns: [
    { key: 'name', label: 'Vendor', value: (v) => v.name, sub: (v) => `${v.code} · ${v.city}` },
    { key: 'vendorType', label: 'Type', value: (v) => v.vendorType },
    { key: 'contact', label: 'Contact', value: (v) => v.contactName, sub: (v) => v.phone },
    { key: 'pan', label: 'PAN', value: (v) => v.pan || '—', sub: (v) => `TDS ${v.tdsPct}%`, kind: 'code' },
    { key: 'payable', label: 'Hire Payable', value: (v, s) => round2(sum(s.trips().filter((t) => t.vendorId === v.id && t.status !== 'Cancelled'), (t) => Math.max(0, s.tripMoney(t).hireBalance))), kind: 'money' },
    { key: 'status', label: 'Status', value: (v) => v.status, kind: 'badge' }
  ],
  blank: (s) => ({ id: '', code: s.nextCode('VEND', 'code', 'vendors'), name: '', vendorType: 'Market Transporter', status: 'Active', contactName: '', phone: '', email: '', gstin: '', pan: '', address: '', city: '', state: s.company().state, pincode: '', tdsPct: 1, creditDays: 7, openingBalance: 0, bankName: '', accountNo: '', ifsc: '', documents: [] }),
  validate: (v, s) => (duplicate(s.vendors(), v, (x) => x.code) ? `Vendor code ${v.code} is already in use.` : v.vendorType === 'Market Transporter' && !v.pan ? 'PAN is required for a transporter, otherwise TDS is deducted at 20%.' : gstinMismatch(v.gstin, v.state, v.pan)),
  sections: [
    { title: 'Basic', fields: [f('code', 'Vendor Code', { required: true, upper: true }), sel('vendorType', 'Vendor Type', ['Market Transporter', 'Broker', 'Fuel Pump', 'Workshop', 'Other'], { required: true }), f('name', 'Name', { required: true, full: true }), f('contactName', 'Contact Person', { required: true }), mobile('phone', 'Mobile', true), f('email', 'Email'), sel('status', 'Status', PARTY_STATUS)] },
    { title: 'Tax & Address', fields: [pan(), gstin(), numf('tdsPct', 'TDS %', { max: 30, hint: '194C: 1% individual / HUF, 2% others.' }), numf('creditDays', 'Credit Days'), f('address', 'Address', { type: 'textarea' }), f('city', 'City', { required: true }), stateSel(), pincode(false)] },
    { title: 'Bank', fields: [f('bankName', 'Bank Name'), f('accountNo', 'Account No.', { pattern: /^\d{9,18}$/, patternMsg: 'Account number must be 9 to 18 digits.' }), ifsc(), numf('openingBalance', 'Opening Payable (₹)')] },
    docSection(['PAN Card', 'TDS Declaration', 'Cancelled Cheque', 'GST Certificate', 'Other'])
  ]
};

export const VEHICLES: CrudConfig<Vehicle> = {
  key: 'vehicles', eyebrow: 'Masters', title: 'Vehicles', singular: 'Vehicle',
  subtitle: 'Own, leased and attached vehicles with insurance, fitness, permit and PUC dates.',
  statusField: 'status', statusValues: ['Available', 'On Trip', 'Maintenance', 'Inactive'],
  search: (v, s) => `${v.regNo} ${v.type} ${v.make} ${v.model} ${s.driverName(v.driverId)}`,
  stats: (rows) => [
    { label: 'Total Fleet', value: rows.filter((v) => v.status !== 'Inactive').length, icon: 'truck', accent: 'blue' },
    { label: 'Available', value: rows.filter((v) => v.status === 'Available').length, icon: 'check', accent: 'green' },
    { label: 'On Trip', value: rows.filter((v) => v.status === 'On Trip').length, icon: 'navigation', accent: 'amber' },
    { label: 'In Workshop', value: rows.filter((v) => v.status === 'Maintenance').length, icon: 'wrench', accent: 'red' }
  ],
  columns: [
    { key: 'regNo', label: 'Vehicle No.', value: (v) => v.regNo, sub: (v) => `${v.make} ${v.model} · ${v.year}`, kind: 'code' },
    { key: 'type', label: 'Type', value: (v) => v.type, sub: (v) => `${v.capacityTon} T · ${v.ownership}` },
    { key: 'driver', label: 'Driver', value: (v, s) => (v.driverId ? s.driverName(v.driverId) : 'Not assigned') },
    { key: 'odometer', label: 'Odometer', value: (v) => `${num(v.odometer)} km`, sub: (v) => `${v.kmpl} km/l` },
    { key: 'insuranceExpiry', label: 'Insurance', value: (v) => v.insuranceExpiry, kind: 'expiry' },
    { key: 'fitnessExpiry', label: 'Fitness', value: (v) => v.fitnessExpiry, kind: 'expiry' },
    { key: 'status', label: 'Status', value: (v) => v.status, kind: 'badge' }
  ],
  blank: () => ({ id: '', regNo: '', type: '32 ft MXL', make: '', model: '', year: new Date().getFullYear(), ownership: 'Own', capacityTon: 0, fuelType: 'Diesel', kmpl: 4, odometer: 0, chassisNo: '', engineNo: '', gpsId: '', fastagId: '', driverId: '', status: 'Available', insuranceNo: '', insuranceExpiry: '', fitnessExpiry: '', permitType: 'National Permit', permitExpiry: '', pucExpiry: '', roadTaxExpiry: '', nextServiceKm: 0, documents: [] }),
  validate: (v, s) => (duplicate(s.vehicles(), v, (x) => x.regNo) ? `Vehicle ${v.regNo} is already registered.` : v.driverId && s.vehicles().some((x) => x.id !== v.id && x.driverId === v.driverId) ? `${s.driverName(v.driverId)} is already assigned to ${s.vehicles().find((x) => x.id !== v.id && x.driverId === v.driverId)!.regNo}.` : null),
  sections: [
    { title: 'Vehicle', fields: [
      f('regNo', 'Registration No.', { required: true, upper: true, maxLength: 11, pattern: PATTERNS.regNo, patternMsg: 'Enter the number without spaces, e.g. MH12QX4471.' }), sel('type', 'Vehicle Type', VEHICLE_TYPES, { required: true }),
      f('make', 'Make', { required: true }), f('model', 'Model'), numf('year', 'Year', { min: 1990, max: new Date().getFullYear() + 1 }), sel('ownership', 'Ownership', ['Own', 'Leased', 'Attached'], { required: true }),
      numf('capacityTon', 'Capacity (Ton)', { required: true, min: 0.5 }), sel('fuelType', 'Fuel', ['Diesel', 'CNG', 'Electric', 'Petrol']), numf('kmpl', 'Standard Mileage (km/l)'), numf('odometer', 'Odometer (km)'),
      sel('driverId', 'Regular Driver', driverOpts), sel('status', 'Status', ['Available', 'On Trip', 'Maintenance', 'Inactive'])
    ] },
    { title: 'Identity', fields: [f('chassisNo', 'Chassis No.', { upper: true }), f('engineNo', 'Engine No.', { upper: true }), f('gpsId', 'GPS Device ID'), f('fastagId', 'FASTag ID'), numf('nextServiceKm', 'Next Service at (km)')] },
    { title: 'Compliance', fields: [f('insuranceNo', 'Insurance Policy No.'), datef('insuranceExpiry', 'Insurance Valid Till', { required: true }), datef('fitnessExpiry', 'Fitness Valid Till', { required: true }), sel('permitType', 'Permit Type', ['National Permit', 'State Permit', 'Goods Carriage Permit']), datef('permitExpiry', 'Permit Valid Till', { required: true }), datef('pucExpiry', 'PUC Valid Till'), datef('roadTaxExpiry', 'Road Tax Valid Till')] },
    docSection(['RC Book', 'Insurance Policy', 'Fitness Certificate', 'Permit', 'PUC', 'Road Tax Receipt', 'Other'])
  ]
};

export const DRIVERS: CrudConfig<Driver> = {
  key: 'drivers', eyebrow: 'Masters', title: 'Drivers', singular: 'Driver',
  subtitle: 'Licence, contact, salary and bank details of every driver.',
  statusField: 'status', statusValues: ['Available', 'On Trip', 'On Leave', 'Inactive'],
  search: (d) => `${d.code} ${d.name} ${d.phone} ${d.licenceNo} ${d.city}`,
  columns: [
    { key: 'name', label: 'Driver', value: (d) => d.name, sub: (d) => `${d.code} · ${d.city}` },
    { key: 'phone', label: 'Mobile', value: (d) => d.phone },
    { key: 'licenceNo', label: 'Licence', value: (d) => d.licenceNo, sub: (d) => d.licenceType, kind: 'code' },
    { key: 'licenceExpiry', label: 'Licence Validity', value: (d) => d.licenceExpiry, kind: 'expiry' },
    { key: 'vehicle', label: 'Vehicle', value: (d, s) => s.vehicles().find((v) => v.driverId === d.id)?.regNo ?? 'Not assigned' },
    { key: 'salary', label: 'Salary', value: (d) => d.salary, kind: 'money' },
    { key: 'status', label: 'Status', value: (d) => d.status, kind: 'badge' }
  ],
  blank: (s) => ({ id: '', code: s.nextCode('DRV', 'code', 'drivers'), name: '', phone: '', altPhone: '', address: '', city: '', state: s.company().state, licenceNo: '', licenceType: 'HMV', licenceExpiry: '', aadhaarLast4: '', joinDate: today(), salary: 0, bhattaPerDay: 0, bankName: '', accountNo: '', ifsc: '', emergencyName: '', emergencyPhone: '', status: 'Available', documents: [] }),
  validate: (d, s) => (duplicate(s.drivers(), d, (x) => x.licenceNo) ? 'Another driver already has this licence number.' : duplicate(s.drivers(), d, (x) => x.phone) ? 'Another driver already has this mobile number.' : null),
  sections: [
    { title: 'Personal', fields: [f('code', 'Driver Code', { required: true, upper: true }), f('name', 'Full Name', { required: true }), mobile('phone', 'Mobile', true), mobile('altPhone', 'Alternate Mobile'), f('address', 'Address', { type: 'textarea' }), f('city', 'City', { required: true }), stateSel(), f('aadhaarLast4', 'Aadhaar (last 4 digits)', { maxLength: 4, pattern: PATTERNS.last4, patternMsg: 'Enter only the last 4 digits.', hint: 'The full Aadhaar number is not stored.' })] },
    { title: 'Licence', fields: [f('licenceNo', 'Licence No.', { required: true, upper: true, maxLength: 16 }), sel('licenceType', 'Licence Type', ['HMV', 'HGMV', 'LMV', 'Trailer', 'Hazardous']), datef('licenceExpiry', 'Valid Till', { required: true }), datef('joinDate', 'Joining Date'), sel('status', 'Status', ['Available', 'On Trip', 'On Leave', 'Inactive'])] },
    { title: 'Pay & Bank', fields: [numf('salary', 'Monthly Salary (₹)'), numf('bhattaPerDay', 'Bhatta per Day (₹)'), f('bankName', 'Bank Name'), f('accountNo', 'Account No.', { pattern: /^\d{9,18}$/, patternMsg: 'Account number must be 9 to 18 digits.' }), ifsc(), f('emergencyName', 'Emergency Contact'), mobile('emergencyPhone', 'Emergency Mobile')] },
    docSection(['Driving Licence', 'Aadhaar (masked)', 'Photo', 'Police Verification', 'Other'])
  ]
};

export const ROUTES_CFG: CrudConfig<RouteMaster> = {
  key: 'routes', eyebrow: 'Masters', title: 'Routes', singular: 'Route',
  subtitle: 'Lanes you run, with distance, transit time and the standard toll, diesel and advance.',
  statusField: 'status', statusValues: ACTIVE,
  search: (r) => `${r.code} ${r.from} ${r.to} ${r.via}`,
  columns: [
    { key: 'code', label: 'Code', value: (r) => r.code, kind: 'code' },
    { key: 'lane', label: 'Lane', value: (r) => `${r.from} → ${r.to}`, sub: (r) => (r.via ? `via ${r.via}` : 'Direct') },
    { key: 'distanceKm', label: 'Distance', value: (r) => `${num(r.distanceKm)} km`, sub: (r) => `${r.transitDays} day(s)` },
    { key: 'tollEstimate', label: 'Toll', value: (r) => r.tollEstimate, kind: 'money' },
    { key: 'dieselLitres', label: 'Diesel', value: (r) => `${num(r.dieselLitres)} L` },
    { key: 'driverAdvance', label: 'Trip Advance', value: (r) => r.driverAdvance, kind: 'money' },
    { key: 'status', label: 'Status', value: (r) => r.status, kind: 'badge' }
  ],
  blank: () => ({ id: '', code: '', from: '', to: '', via: '', distanceKm: 0, transitDays: 1, tollEstimate: 0, dieselLitres: 0, driverAdvance: 0, status: 'Active' }),
  validate: (r, s) => (r.from.trim().toLowerCase() === r.to.trim().toLowerCase() ? 'From and To cannot be the same place.' : s.routes().some((x) => x.id !== r.id && x.from === r.from && x.to === r.to) ? `Route ${r.from} → ${r.to} already exists.` : null),
  watch: ['from', 'to'],
  derive: (r) => (!r.code && r.from.length >= 3 && r.to.length >= 3 ? { code: `${r.from.slice(0, 3)}-${r.to.slice(0, 3)}`.toUpperCase() } : null),
  sections: [
    { title: 'Lane', fields: [f('from', 'From City', { required: true }), f('to', 'To City', { required: true }), f('via', 'Via', { full: true, placeholder: 'e.g. Ahmedabad, Jaipur' }), f('code', 'Route Code', { required: true, upper: true }), sel('status', 'Status', ACTIVE)] },
    { title: 'Standards', fields: [numf('distanceKm', 'Distance (km)', { required: true, min: 1 }), numf('transitDays', 'Transit Days', { required: true, min: 1 }), numf('tollEstimate', 'Toll Estimate (₹)'), numf('dieselLitres', 'Diesel Required (L)'), numf('driverAdvance', 'Standard Trip Advance (₹)')] }
  ]
};

export const MATERIALS: CrudConfig<Material> = {
  key: 'materials', eyebrow: 'Masters', title: 'Materials', singular: 'Material',
  subtitle: 'Goods you carry, with HSN code and usual packing for the LR.',
  statusField: 'status', statusValues: ACTIVE,
  search: (m) => `${m.code} ${m.name} ${m.hsn}`,
  columns: [
    { key: 'code', label: 'Code', value: (m) => m.code, kind: 'code' }, { key: 'name', label: 'Material', value: (m) => m.name }, { key: 'hsn', label: 'HSN', value: (m) => m.hsn },
    { key: 'packing', label: 'Packing', value: (m) => m.packing }, { key: 'handling', label: 'Handling', value: (m) => m.handling || '—' }, { key: 'status', label: 'Status', value: (m) => m.status, kind: 'badge' }
  ],
  blank: (s) => ({ id: '', code: s.nextCode('MAT', 'code', 'materials'), name: '', hsn: '', packing: 'Box', handling: '', status: 'Active' }),
  validate: (m, s) => (duplicate(s.materials(), m, (x) => x.name) ? `Material ${m.name} already exists.` : null),
  sections: [{ title: 'Material', fields: [f('code', 'Code', { required: true, upper: true }), f('name', 'Material Name', { required: true }), f('hsn', 'HSN Code', { pattern: /^\d{4,8}$/, patternMsg: 'HSN is 4 to 8 digits.' }), sel('packing', 'Usual Packing', PACKING), f('handling', 'Handling Note', { placeholder: 'e.g. Fragile, Keep dry' }), sel('status', 'Status', ACTIVE)] }]
};

export const RATES: CrudConfig<RateContract> = {
  key: 'rates', eyebrow: 'Masters', title: 'Rate Contracts', singular: 'Rate Contract',
  subtitle: 'Agreed freight per customer, lane and vehicle type. Bookings pick the rate from here.',
  statusField: 'status', statusValues: ACTIVE,
  search: (r, s) => `${r.contractNo} ${s.customerName(r.customerId)} ${r.from} ${r.to} ${r.vehicleType}`,
  columns: [
    { key: 'contractNo', label: 'Contract', value: (r) => r.contractNo, kind: 'code' },
    { key: 'customer', label: 'Customer', value: (r, s) => s.customerName(r.customerId), sub: (r) => `${r.from} → ${r.to}` },
    { key: 'vehicleType', label: 'Vehicle', value: (r) => r.vehicleType },
    { key: 'rate', label: 'Rate', value: (r) => `${inr(r.rate)}`, sub: (r) => r.basis },
    { key: 'detention', label: 'Detention', value: (r) => `${inr(r.detentionPerDay)} / day`, sub: (r) => `after ${r.freeDays} free day(s)` },
    { key: 'validTo', label: 'Valid Till', value: (r) => r.validTo, kind: 'expiry' },
    { key: 'status', label: 'Status', value: (r) => r.status, kind: 'badge' }
  ],
  blank: (s) => ({ id: '', contractNo: s.nextCode('RC', 'contractNo', 'rates'), customerId: '', from: '', to: '', vehicleType: '32 ft MXL', basis: 'Per Trip', rate: 0, minWeightTon: 0, loadingCharge: 0, unloadingCharge: 0, detentionPerDay: 0, freeDays: 1, validFrom: today(), validTo: addDays(today(), 365), status: 'Active' }),
  validate: (r, s) => (r.validTo < r.validFrom ? 'Valid Till must be after Valid From.' : r.from === r.to ? 'From and To cannot be the same place.' : s.rates().some((x) => x.id !== r.id && x.status === 'Active' && r.status === 'Active' && x.customerId === r.customerId && x.from === r.from && x.to === r.to && x.vehicleType === r.vehicleType && x.validFrom <= r.validTo && x.validTo >= r.validFrom) ? 'An active contract already covers this customer, lane and vehicle for these dates.' : null),
  sections: [
    { title: 'Contract', fields: [f('contractNo', 'Contract No.', { required: true, upper: true }), sel('customerId', 'Customer', customerOpts, { required: true }), sel('from', 'From', cityOpts, { required: true }), sel('to', 'To', cityOpts, { required: true, hint: 'Add the lane in Routes if it is missing.' }), sel('vehicleType', 'Vehicle Type', VEHICLE_TYPES, { required: true }), sel('status', 'Status', ACTIVE)] },
    { title: 'Rate', fields: [sel('basis', 'Rate Basis', RATE_BASIS, { required: true }), numf('rate', 'Rate (₹)', { required: true, min: 1 }), numf('minWeightTon', 'Minimum Chargeable Weight (Ton)', { hint: 'Used only for Per Ton rates.' }), numf('loadingCharge', 'Loading Charge (₹)'), numf('unloadingCharge', 'Unloading Charge (₹)'), numf('detentionPerDay', 'Detention per Day (₹)'), numf('freeDays', 'Free Days'), datef('validFrom', 'Valid From', { required: true }), datef('validTo', 'Valid Till', { required: true })] }
  ]
};

export const BRANCHES: CrudConfig<Branch> = {
  key: 'branches', eyebrow: 'Administration', title: 'Branches', singular: 'Branch',
  subtitle: 'Booking offices, hubs and godowns. Each booking and LR belongs to one branch.',
  statusField: 'status', statusValues: ACTIVE,
  search: (b) => `${b.code} ${b.name} ${b.city} ${b.manager}`,
  columns: [
    { key: 'code', label: 'Code', value: (b) => b.code, kind: 'code' }, { key: 'name', label: 'Branch', value: (b) => b.name, sub: (b) => b.type }, { key: 'city', label: 'Location', value: (b) => b.city, sub: (b) => b.state },
    { key: 'gstin', label: 'GSTIN', value: (b) => b.gstin || 'Same as company' }, { key: 'manager', label: 'In-charge', value: (b) => b.manager, sub: (b) => b.phone }, { key: 'status', label: 'Status', value: (b) => b.status, kind: 'badge' }
  ],
  blank: (s) => ({ id: '', code: '', name: '', type: 'Booking Office', address: '', city: '', state: s.company().state, pincode: '', gstin: '', manager: '', phone: '', status: 'Active' }),
  validate: (b, s) => (duplicate(s.branches(), b, (x) => x.code) ? `Branch code ${b.code} is already in use.` : gstinMismatch(b.gstin, b.state, '')),
  sections: [{ title: 'Branch', fields: [f('code', 'Branch Code', { required: true, upper: true, maxLength: 6 }), f('name', 'Branch Name', { required: true }), sel('type', 'Type', ['Head Office', 'Booking Office', 'Transit Hub', 'Godown']), sel('status', 'Status', ACTIVE), f('address', 'Address', { type: 'textarea', required: true }), f('city', 'City', { required: true }), stateSel(), pincode(), gstin(), f('manager', 'In-charge', { required: true }), mobile('phone', 'Mobile', true)] }]
};

export const USERS: CrudConfig<ErpUser> = {
  key: 'users', eyebrow: 'Administration', title: 'Users & Roles', singular: 'User',
  subtitle: 'Staff list with the role that decides which menus they see.',
  note: 'This is the staff register. Individual logins for these users start working once the login API is connected.',
  statusField: 'role', statusValues: ['Admin', 'Dispatcher', 'Accountant', 'Driver'],
  search: (u) => `${u.name} ${u.email} ${u.phone} ${u.role}`,
  columns: [
    { key: 'name', label: 'User', value: (u) => u.name, sub: (u) => u.email }, { key: 'phone', label: 'Mobile', value: (u) => u.phone }, { key: 'role', label: 'Role', value: (u) => u.role },
    { key: 'branch', label: 'Branch', value: (u, s) => s.branchName(u.branchId) }, { key: 'status', label: 'Status', value: (u) => u.status, kind: 'badge' }
  ],
  blank: (s) => ({ id: '', name: '', email: '', phone: '', role: 'Dispatcher', branchId: s.branches()[0]?.id ?? '', status: 'Active' }),
  validate: (u, s) => (duplicate(s.data().users, u, (x) => x.email) ? 'Another user already has this email.' : null),
  sections: [{ title: 'User', fields: [f('name', 'Full Name', { required: true }), f('email', 'Email', { required: true, pattern: /^\S+@\S+\.\S+$/, patternMsg: 'Enter a valid email.' }), mobile('phone', 'Mobile', true), sel('role', 'Role', ['Admin', 'Dispatcher', 'Accountant', 'Driver'], { required: true, hint: 'Admin: everything. Dispatcher: booking to POD. Accountant: billing and reports.' }), sel('branchId', 'Branch', branchOpts, { required: true }), sel('status', 'Status', ACTIVE)] }]
};

export const QUOTATIONS: CrudConfig<Quotation> = {
  key: 'quotations', eyebrow: 'Booking', title: 'Quotations', singular: 'Quotation',
  subtitle: 'Freight quotes given to customers. An accepted quote becomes a booking in one click.',
  statusField: 'status', statusValues: ['Draft', 'Sent', 'Accepted', 'Rejected', 'Converted'],
  search: (q, s) => `${q.quoteNo} ${s.customerName(q.customerId)} ${q.from} ${q.to}`,
  columns: [
    { key: 'quoteNo', label: 'Quote No.', value: (q) => q.quoteNo, kind: 'code' }, { key: 'date', label: 'Date', value: (q) => q.date, kind: 'date' },
    { key: 'customer', label: 'Customer', value: (q, s) => s.customerName(q.customerId), sub: (q) => `${q.from} → ${q.to}` }, { key: 'vehicleType', label: 'Vehicle', value: (q) => q.vehicleType, sub: (q) => `${q.material} · ${q.weightTon} T` },
    { key: 'rate', label: 'Quoted', value: (q) => inr(q.rate), sub: (q) => q.basis }, { key: 'validTill', label: 'Valid Till', value: (q) => q.validTill, kind: 'date' }, { key: 'status', label: 'Status', value: (q) => q.status, kind: 'badge' }
  ],
  actions: [{ icon: 'arrow-right', label: 'Make Booking', show: (q) => q.status === 'Accepted' || q.status === 'Sent', run: (q, { store, router, toast }) => { const b = store.convertQuotation(q); toast.success('Booking created', `${b.bookingNo} made from ${q.quoteNo}. Complete the consignee and dates.`); router.navigateByUrl('/sales/bookings'); } }],
  blank: (s) => ({ id: '', quoteNo: s.nextNo('QTN', 'quoteNo', 'quotations'), date: today(), validTill: addDays(today(), 15), customerId: '', from: '', to: '', vehicleType: '32 ft MXL', material: '', weightTon: 0, basis: 'Per Trip', rate: 0, otherCharges: 0, status: 'Draft', remarks: '' }),
  validate: (q) => (q.validTill < q.date ? 'Valid Till cannot be before the quote date.' : q.from === q.to ? 'From and To cannot be the same place.' : null),
  watch: ['customerId', 'from', 'to', 'vehicleType'],
  derive: (q, s) => { const r = findRate(s.rates(), q.customerId, q.from, q.to, q.vehicleType, q.date); return r && !q.rate ? { basis: r.basis, rate: r.rate, otherCharges: r.loadingCharge + r.unloadingCharge } : null; },
  sections: [
    { title: 'Quote', fields: [f('quoteNo', 'Quote No.', { required: true, readonly: true }), sel('status', 'Status', ['Draft', 'Sent', 'Accepted', 'Rejected', 'Converted']), datef('date', 'Date', { required: true }), datef('validTill', 'Valid Till', { required: true }), sel('customerId', 'Customer', customerOpts, { required: true, full: true })] },
    { title: 'Load & Rate', fields: [sel('from', 'From', cityOpts, { required: true }), sel('to', 'To', cityOpts, { required: true }), sel('vehicleType', 'Vehicle Type', VEHICLE_TYPES, { required: true }), sel('material', 'Material', materialOpts), numf('weightTon', 'Weight (Ton)'), sel('basis', 'Rate Basis', RATE_BASIS, { required: true }), numf('rate', 'Rate (₹)', { required: true, min: 1, hint: 'Filled from the rate contract when one exists.' }), numf('otherCharges', 'Loading / Unloading (₹)'), f('remarks', 'Remarks', { type: 'textarea' })] }
  ]
};

export const BOOKINGS: CrudConfig<Booking> = {
  key: 'bookings', eyebrow: 'Booking', title: 'Bookings', singular: 'Booking',
  subtitle: 'Confirmed orders from customers: what to pick up, from where, to where and at what freight.',
  note: 'Freight is calculated from the rate contract. You can still change it for a one-off load.',
  statusField: 'status', statusValues: ['Confirmed', 'LR Created', 'Dispatched', 'Delivered', 'Cancelled'],
  search: (b, s) => `${b.bookingNo} ${s.customerName(b.customerId)} ${b.from} ${b.to} ${b.customerRef} ${b.material}`,
  stats: (rows) => [
    { label: 'Waiting for LR', value: rows.filter((b) => b.status === 'Confirmed').length, icon: 'clipboard-list', accent: 'amber', subtitle: 'Make the LR next' },
    { label: 'Waiting for Vehicle', value: rows.filter((b) => b.status === 'LR Created').length, icon: 'truck', accent: 'blue' },
    { label: 'On the Road', value: rows.filter((b) => b.status === 'Dispatched').length, icon: 'navigation', accent: 'green' },
    { label: 'Booked This Month', value: inrShort(sum(rows.filter((b) => b.date.slice(0, 7) === today().slice(0, 7) && b.status !== 'Cancelled'), (b) => b.freight)), icon: 'wallet', accent: 'slate' }
  ],
  columns: [
    { key: 'bookingNo', label: 'Booking No.', value: (b) => b.bookingNo, kind: 'code' }, { key: 'date', label: 'Date', value: (b) => b.date, kind: 'date' },
    { key: 'customer', label: 'Customer', value: (b, s) => s.customerName(b.customerId), sub: (b) => b.customerRef || '' }, { key: 'lane', label: 'Lane', value: (b) => `${b.from} → ${b.to}`, sub: (b) => b.vehicleType },
    { key: 'material', label: 'Load', value: (b) => b.material || '—', sub: (b) => `${b.weightTon} T · ${b.packages} pkgs` }, { key: 'freight', label: 'Freight', value: (b) => b.freight, kind: 'money' }, { key: 'status', label: 'Status', value: (b) => b.status, kind: 'badge' }
  ],
  actions: [{ icon: 'file-text', label: 'Make LR', show: (b) => b.status === 'Confirmed', run: (b, { router }) => router.navigate(['/sales/lr'], { queryParams: { booking: b.id } }) }],
  blank: (s) => ({ id: '', bookingNo: s.nextNo('BKG', 'bookingNo', 'bookings'), date: today(), branchId: s.branches()[0]?.id ?? '', customerId: '', consignorId: '', consigneeId: '', from: '', to: '', pickupAddress: '', deliveryAddress: '', pickupDate: today(), deliveryDate: '', vehicleType: '32 ft MXL', material: '', packages: 0, weightTon: 0, basis: 'Per Trip', rate: 0, freight: 0, freightTerms: 'To Be Billed', customerRef: '', quotationId: '', status: 'Confirmed', remarks: '' }),
  validate: (b, s) => {
    if (b.from === b.to) return 'From and To cannot be the same place.';
    if (b.deliveryDate && b.deliveryDate < b.pickupDate) return 'Delivery date cannot be before the pickup date.';
    if (b.freight <= 0) return 'Freight must be more than zero.';
    const c = s.customer(b.customerId);
    if (c?.status === 'On Hold') return `${c.name} is on hold. Release the customer before taking a booking.`;
    if (c && c.creditLimit > 0 && !s.booking(b.id) && s.customerOutstanding(c.id) + b.freight > c.creditLimit) return `This booking takes ${c.name} over the credit limit of ${inr(c.creditLimit)} (outstanding ${inr(s.customerOutstanding(c.id))}). Raise the limit in the customer master to continue.`;
    return null;
  },
  watch: ['customerId', 'consignorId', 'consigneeId', 'from', 'to', 'vehicleType', 'basis', 'rate', 'weightTon'],
  derive: (b, s, changed) => {
    const patch: Partial<Booking> = {};
    let { basis, rate } = b;
    if (changed === 'customerId') {
      const c = s.customer(b.customerId);
      if (c) { patch.freightTerms = c.freightTerms; if (!b.consignorId) patch.consignorId = c.id; if (!b.pickupAddress) patch.pickupAddress = `${c.address}, ${c.city}`; }
    }
    if (changed === 'consignorId') { const c = s.customer(b.consignorId); if (c) patch.pickupAddress = `${c.address}, ${c.city}`; }
    if (changed === 'consigneeId') { const c = s.customer(b.consigneeId); if (c) patch.deliveryAddress = `${c.address}, ${c.city}`; }
    if (['customerId', 'from', 'to', 'vehicleType'].includes(changed)) {
      const r = findRate(s.rates(), b.customerId, b.from, b.to, b.vehicleType, b.date);
      if (r) { basis = patch.basis = r.basis; rate = patch.rate = r.rate; }
      const lane = s.route(b.from, b.to);
      if (lane && !b.deliveryDate) patch.deliveryDate = addDays(b.pickupDate || b.date, lane.transitDays);
    }
    patch.freight = computeFreight(basis, +rate || 0, +b.weightTon || 0, s.route(b.from, b.to)?.distanceKm ?? 0);
    return patch;
  },
  sections: [
    { title: 'Booking', fields: [f('bookingNo', 'Booking No.', { required: true, readonly: true }), datef('date', 'Booking Date', { required: true }), sel('branchId', 'Branch', branchOpts, { required: true }), sel('status', 'Status', ['Confirmed', 'LR Created', 'Dispatched', 'Delivered', 'Cancelled']), sel('customerId', 'Billing Customer', customerOpts, { required: true, full: true }), f('customerRef', 'Customer PO / Reference')] },
    { title: 'Parties & Places', fields: [sel('consignorId', 'Consignor (Sender)', customerOpts, { required: true }), sel('consigneeId', 'Consignee (Receiver)', customerOpts, { required: true }), sel('from', 'From', cityOpts, { required: true }), sel('to', 'To', cityOpts, { required: true }), f('pickupAddress', 'Pickup Address', { type: 'textarea', required: true }), f('deliveryAddress', 'Delivery Address', { type: 'textarea', required: true }), datef('pickupDate', 'Pickup Date', { required: true }), datef('deliveryDate', 'Expected Delivery')] },
    { title: 'Load & Freight', fields: [sel('vehicleType', 'Vehicle Required', VEHICLE_TYPES, { required: true }), sel('material', 'Material', materialOpts, { required: true }), numf('packages', 'Packages'), numf('weightTon', 'Weight (Ton)', { required: true, min: 0.01 }), sel('basis', 'Rate Basis', RATE_BASIS, { required: true }), numf('rate', 'Rate (₹)', { required: true }), numf('freight', 'Freight Amount (₹)', { required: true, hint: 'Rate × weight or distance, as per the basis.' }), sel('freightTerms', 'Freight Terms', FREIGHT_TERMS, { required: true, hint: 'To Pay: consignee pays on delivery.' }), f('remarks', 'Remarks', { type: 'textarea' })] }
  ]
};

export const FUEL: CrudConfig<FuelLog> = {
  key: 'fuel', eyebrow: 'Fleet', title: 'Fuel Log', singular: 'Fuel Entry',
  subtitle: 'Every diesel fill with odometer reading, so mileage and cost per km stay visible.',
  search: (x, s) => `${x.slipNo} ${s.vehicleNo(x.vehicleId)} ${x.pump} ${x.city} ${s.driverName(x.driverId)}`,
  stats: (rows) => { const m = rows.filter((x) => x.date.slice(0, 7) === today().slice(0, 7)); return [
    { label: 'Diesel This Month', value: `${num(Math.round(sum(m, (x) => x.litres)))} L`, icon: 'fuel', accent: 'amber' }, { label: 'Spend This Month', value: inrShort(sum(m, (x) => x.amount)), icon: 'wallet', accent: 'red' },
    { label: 'Average Rate', value: `₹${(sum(m, (x) => x.amount) / (sum(m, (x) => x.litres) || 1)).toFixed(2)} / L`, icon: 'trending-up', accent: 'slate' }, { label: 'Fills This Month', value: m.length, icon: 'clipboard-list', accent: 'blue' }
  ]; },
  columns: [
    { key: 'slipNo', label: 'Slip No.', value: (x) => x.slipNo, kind: 'code' }, { key: 'date', label: 'Date', value: (x) => x.date, kind: 'date' }, { key: 'vehicle', label: 'Vehicle', value: (x, s) => s.vehicleNo(x.vehicleId), sub: (x, s) => s.driverName(x.driverId) },
    { key: 'pump', label: 'Pump', value: (x) => x.pump, sub: (x) => x.city }, { key: 'litres', label: 'Litres', value: (x) => `${num(x.litres)} L`, sub: (x) => `@ ₹${x.rate}` }, { key: 'odometer', label: 'Odometer', value: (x) => `${num(x.odometer)} km` },
    { key: 'amount', label: 'Amount', value: (x) => x.amount, kind: 'money' }, { key: 'paidBy', label: 'Paid By', value: (x) => x.paidBy }
  ],
  blank: (s) => ({ id: '', slipNo: s.nextNo('FUEL', 'slipNo', 'fuel'), date: today(), vehicleId: '', driverId: '', tripId: '', pump: '', city: '', litres: 0, rate: 0, amount: 0, odometer: 0, paidBy: 'Fuel Card', billNo: '' }),
  validate: (x) => (x.date > today() ? 'Fuel date cannot be in the future.' : null),
  watch: ['vehicleId', 'litres', 'rate'],
  derive: (x, s, changed) => {
    if (changed !== 'vehicleId') return { amount: round2((+x.litres || 0) * (+x.rate || 0)) };
    const v = s.vehicle(x.vehicleId);
    const trip = s.activeTrips().find((t) => t.vehicleId === x.vehicleId);
    return v ? { driverId: v.driverId, odometer: v.odometer, tripId: trip?.id ?? '' } : null;
  },
  sections: [
    { title: 'Fill', fields: [f('slipNo', 'Slip No.', { required: true, readonly: true }), datef('date', 'Date', { required: true }), sel('vehicleId', 'Vehicle', vehicleOpts, { required: true }), sel('driverId', 'Driver', driverOpts), sel('tripId', 'Against Trip', (s, v) => s.trips().filter((t) => t.vehicleId === v.vehicleId).slice(0, 15).map((t) => ({ value: t.id, label: t.tripNo, sublabel: `${t.from} → ${t.to} · ${t.status}` })), { hint: 'Links the diesel cost to the trip profit.' }), numf('odometer', 'Odometer (km)', { required: true, min: 1 })] },
    { title: 'Bill', fields: [f('pump', 'Pump Name', { required: true }), f('city', 'City'), numf('litres', 'Litres', { required: true, min: 1 }), numf('rate', 'Rate per Litre (₹)', { required: true, min: 1 }), numf('amount', 'Amount (₹)', { readonly: true }), sel('paidBy', 'Paid By', ['Fuel Card', 'Company', 'Driver Cash'], { required: true, hint: 'Driver Cash is adjusted in the driver settlement.' }), f('billNo', 'Bill No.')] }
  ]
};

export const MAINTENANCE: CrudConfig<MaintenanceJob> = {
  key: 'maintenance', eyebrow: 'Fleet', title: 'Maintenance', singular: 'Job Card',
  subtitle: 'Service and repair jobs with parts and labour cost per vehicle.',
  statusField: 'status', statusValues: ['Scheduled', 'In Progress', 'Completed'],
  search: (m, s) => `${m.jobNo} ${s.vehicleNo(m.vehicleId)} ${m.jobType} ${m.workshop} ${m.description}`,
  columns: [
    { key: 'jobNo', label: 'Job No.', value: (m) => m.jobNo, kind: 'code' }, { key: 'date', label: 'Date', value: (m) => m.date, kind: 'date' }, { key: 'vehicle', label: 'Vehicle', value: (m, s) => s.vehicleNo(m.vehicleId), sub: (m) => `${num(m.odometer)} km` },
    { key: 'jobType', label: 'Work', value: (m) => m.jobType, sub: (m) => m.description }, { key: 'workshop', label: 'Workshop', value: (m) => m.workshop }, { key: 'cost', label: 'Cost', value: (m) => +m.partsCost + +m.labourCost, kind: 'money' }, { key: 'status', label: 'Status', value: (m) => m.status, kind: 'badge' }
  ],
  blank: (s) => ({ id: '', jobNo: s.nextNo('JOB', 'jobNo', 'maintenance'), date: today(), vehicleId: '', jobType: 'Preventive Service', workshop: '', odometer: 0, description: '', partsCost: 0, labourCost: 0, billNo: '', completedOn: '', nextServiceKm: 0, status: 'Scheduled' }),
  validate: (m) => (m.status === 'Completed' && !m.completedOn ? 'Enter the completion date for a completed job.' : m.completedOn && m.completedOn < m.date ? 'Completion date cannot be before the job date.' : null),
  watch: ['vehicleId'],
  derive: (m, s) => { const v = s.vehicle(m.vehicleId); return v ? { odometer: v.odometer } : null; },
  sections: [
    { title: 'Job', fields: [f('jobNo', 'Job No.', { required: true, readonly: true }), datef('date', 'Job Date', { required: true }), sel('vehicleId', 'Vehicle', vehicleOpts, { required: true }), numf('odometer', 'Odometer (km)'), sel('jobType', 'Job Type', ['Preventive Service', 'Breakdown Repair', 'Brake Work', 'Clutch / Transmission', 'Electrical', 'Body Work', 'Tyre Work', 'Other'], { required: true }), sel('workshop', 'Workshop', (s) => s.vendors().filter((v) => v.vendorType === 'Workshop').map((v) => ({ value: v.name, label: v.name, sublabel: v.city })), { required: true, hint: 'Add workshops in Vendors.' }), f('description', 'Work Done', { type: 'textarea', required: true })] },
    { title: 'Cost & Status', fields: [numf('partsCost', 'Parts Cost (₹)'), numf('labourCost', 'Labour Cost (₹)'), f('billNo', 'Workshop Bill No.'), sel('status', 'Status', ['Scheduled', 'In Progress', 'Completed'], { required: true }), datef('completedOn', 'Completed On'), numf('nextServiceKm', 'Next Service at (km)')] }
  ]
};

export const TYRES: CrudConfig<Tyre> = {
  key: 'tyres', eyebrow: 'Fleet', title: 'Tyres', singular: 'Tyre',
  subtitle: 'Tyre-wise record of fitment, kilometres run and remaining life.',
  statusField: 'status', statusValues: ['In Use', 'In Stock', 'Retreading', 'Scrapped'],
  search: (t, s) => `${t.serialNo} ${t.brand} ${t.size} ${s.vehicleNo(t.vehicleId)}`,
  columns: [
    { key: 'serialNo', label: 'Serial No.', value: (t) => t.serialNo, kind: 'code' }, { key: 'brand', label: 'Tyre', value: (t) => t.brand, sub: (t) => `${t.size} · ${t.tyreType}` },
    { key: 'vehicle', label: 'Fitted On', value: (t, s) => (t.vehicleId ? s.vehicleNo(t.vehicleId) : 'In store'), sub: (t) => t.position },
    { key: 'run', label: 'Km Run', value: (t, s) => (t.vehicleId ? Math.max(0, (s.vehicle(t.vehicleId)?.odometer ?? 0) - t.fitKm) : 0), sub: (t) => `Life ${num(t.expectedLifeKm)} km` },
    { key: 'cost', label: 'Cost', value: (t) => t.cost, kind: 'money' }, { key: 'status', label: 'Status', value: (t) => t.status, kind: 'badge' }
  ],
  blank: () => ({ id: '', serialNo: '', brand: '', size: '295/80 R22.5', tyreType: 'Radial', vehicleId: '', position: '', fitDate: '', fitKm: 0, expectedLifeKm: 80000, cost: 0, status: 'In Stock' }),
  validate: (t, s) => (duplicate(s.data().tyres, t, (x) => x.serialNo) ? 'A tyre with this serial number already exists.' : t.status === 'In Use' && (!t.vehicleId || !t.position) ? 'Choose the vehicle and position for a tyre that is in use.' : null),
  watch: ['vehicleId'],
  derive: (t, s) => { const v = s.vehicle(t.vehicleId); return v && !t.fitKm ? { fitKm: v.odometer, fitDate: t.fitDate || today(), status: 'In Use' } : null; },
  sections: [
    { title: 'Tyre', fields: [f('serialNo', 'Serial No.', { required: true, upper: true }), f('brand', 'Brand', { required: true }), f('size', 'Size', { required: true }), sel('tyreType', 'Type', ['Radial', 'Nylon', 'Retreaded']), numf('cost', 'Purchase Cost (₹)'), numf('expectedLifeKm', 'Expected Life (km)'), sel('status', 'Status', ['In Use', 'In Stock', 'Retreading', 'Scrapped'], { required: true })] },
    { title: 'Fitment', fields: [sel('vehicleId', 'Vehicle', vehicleOpts), sel('position', 'Position', ['Front Left', 'Front Right', 'Rear Left Inner', 'Rear Left Outer', 'Rear Right Inner', 'Rear Right Outer', 'Lift Axle Left', 'Lift Axle Right', 'Stepney']), datef('fitDate', 'Fitted On'), numf('fitKm', 'Odometer at Fitment (km)')] }
  ]
};

export const VOUCHERS: CrudConfig<Voucher> = {
  key: 'vouchers', eyebrow: 'Billing & Accounts', title: 'Expense & Income', singular: 'Voucher',
  subtitle: 'Office and general entries that are not part of a trip: rent, salary, EMI, insurance and other income.',
  note: 'Trip expenses, diesel and workshop bills are entered on their own screens and reach the cash book by themselves.',
  statusField: 'type', statusValues: ['Expense', 'Income'],
  search: (v) => `${v.voucherNo} ${v.head} ${v.party} ${v.refNo}`,
  stats: (rows) => { const m = rows.filter((v) => v.date.slice(0, 7) === today().slice(0, 7)); return [
    { label: 'Expense This Month', value: inrShort(sum(m.filter((v) => v.type === 'Expense'), (v) => v.amount)), icon: 'trending-down', accent: 'red' }, { label: 'Income This Month', value: inrShort(sum(m.filter((v) => v.type === 'Income'), (v) => v.amount)), icon: 'trending-up', accent: 'green' },
    { label: 'Vouchers This Month', value: m.length, icon: 'clipboard-list', accent: 'blue' }, { label: 'Total Vouchers', value: rows.length, icon: 'layers', accent: 'slate' }
  ]; },
  columns: [
    { key: 'voucherNo', label: 'Voucher No.', value: (v) => v.voucherNo, kind: 'code' }, { key: 'date', label: 'Date', value: (v) => v.date, kind: 'date' }, { key: 'type', label: 'Type', value: (v) => v.type, kind: 'badge' },
    { key: 'head', label: 'Head', value: (v) => v.head, sub: (v) => v.party }, { key: 'mode', label: 'Mode', value: (v) => v.mode, sub: (v) => v.refNo }, { key: 'amount', label: 'Amount', value: (v) => v.amount, kind: 'money' }
  ],
  blank: (s) => ({ id: '', voucherNo: s.nextNo('VCH', 'voucherNo', 'vouchers'), date: today(), type: 'Expense', head: '', amount: 0, mode: 'NEFT', party: '', vehicleId: '', refNo: '', remarks: '' }),
  validate: (v) => (v.date > today() ? 'Voucher date cannot be in the future.' : v.mode !== 'Cash' && !v.refNo ? 'Enter the UTR / cheque number for a bank payment.' : null),
  sections: [{ title: 'Voucher', fields: [
    f('voucherNo', 'Voucher No.', { required: true, readonly: true }), datef('date', 'Date', { required: true }), sel('type', 'Type', ['Expense', 'Income'], { required: true }),
    sel('head', 'Account Head', (_s, v) => (v.type === 'Income' ? INCOME_HEADS : EXPENSE_HEADS).map((h) => ({ value: h, label: h })), { required: true }), numf('amount', 'Amount (₹)', { required: true, min: 1 }), sel('mode', 'Payment Mode', PAY_MODES, { required: true }),
    f('refNo', 'UTR / Cheque No.'), f('party', 'Paid To / Received From'), sel('vehicleId', 'Vehicle (if any)', vehicleOpts), f('remarks', 'Narration', { type: 'textarea' })
  ] }]
};

export { BUSINESS_TYPES };
