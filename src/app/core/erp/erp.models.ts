/** Domain models for the transport ERP. Dates are ISO `yyyy-mm-dd` strings; money is in rupees. */

export interface Contact { name: string; role: string; phone: string; email: string; }

export interface SiteAddress {
  label: string;
  type: 'Pickup' | 'Delivery' | 'Pickup & Delivery' | 'Billing';
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
}

export interface DocumentRef { type: string; number: string; expiry: string; fileName: string; }

export type GstMechanism = 'RCM 5%' | 'Forward 5%' | 'Forward 18%' | 'Exempt';

export interface Customer {
  id: string;
  code: string;
  name: string;
  partyType: string;
  category: string;
  status: 'Active' | 'On Hold' | 'Inactive';
  gstType: 'Regular' | 'Composition' | 'Unregistered';
  gstin: string;
  pan: string;
  tan: string;
  cin: string;
  msme: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  contacts: Contact[];
  sites: SiteAddress[];
  creditLimit: number;
  creditDays: number;
  openingBalance: number;
  gstMechanism: GstMechanism;
  tdsPct: number;
  billingCycle: string;
  freightTerms: FreightTerms;
  podRequired: 'Yes' | 'No';
  documents: DocumentRef[];
  remarks: string;
}

export interface Vendor {
  id: string;
  code: string;
  name: string;
  vendorType: string;
  status: 'Active' | 'On Hold' | 'Inactive';
  contactName: string;
  phone: string;
  email: string;
  gstin: string;
  pan: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  tdsPct: number;
  creditDays: number;
  openingBalance: number;
  bankName: string;
  accountNo: string;
  ifsc: string;
  documents: DocumentRef[];
}

export interface Vehicle {
  id: string;
  regNo: string;
  type: string;
  make: string;
  model: string;
  year: number;
  ownership: 'Own' | 'Leased' | 'Attached';
  capacityTon: number;
  fuelType: string;
  kmpl: number;
  odometer: number;
  chassisNo: string;
  engineNo: string;
  gpsId: string;
  fastagId: string;
  driverId: string;
  status: 'Available' | 'On Trip' | 'Maintenance' | 'Inactive';
  insuranceNo: string;
  insuranceExpiry: string;
  fitnessExpiry: string;
  permitType: string;
  permitExpiry: string;
  pucExpiry: string;
  roadTaxExpiry: string;
  nextServiceKm: number;
  documents: DocumentRef[];
}

export interface Driver {
  id: string;
  code: string;
  name: string;
  phone: string;
  altPhone: string;
  address: string;
  city: string;
  state: string;
  licenceNo: string;
  licenceType: string;
  licenceExpiry: string;
  aadhaarLast4: string;
  joinDate: string;
  salary: number;
  bhattaPerDay: number;
  bankName: string;
  accountNo: string;
  ifsc: string;
  emergencyName: string;
  emergencyPhone: string;
  status: 'Available' | 'On Trip' | 'On Leave' | 'Inactive';
  documents: DocumentRef[];
}

export interface RouteMaster {
  id: string;
  code: string;
  from: string;
  to: string;
  via: string;
  distanceKm: number;
  transitDays: number;
  tollEstimate: number;
  dieselLitres: number;
  driverAdvance: number;
  status: 'Active' | 'Inactive';
}

export interface Material {
  id: string;
  code: string;
  name: string;
  hsn: string;
  packing: string;
  handling: string;
  status: 'Active' | 'Inactive';
}

export type RateBasis = 'Per Trip' | 'Per Ton' | 'Per Km';

export interface RateContract {
  id: string;
  contractNo: string;
  customerId: string;
  from: string;
  to: string;
  vehicleType: string;
  basis: RateBasis;
  rate: number;
  minWeightTon: number;
  loadingCharge: number;
  unloadingCharge: number;
  detentionPerDay: number;
  freeDays: number;
  validFrom: string;
  validTo: string;
  status: 'Active' | 'Inactive';
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  type: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  manager: string;
  phone: string;
  status: 'Active' | 'Inactive';
}

/** A role the company created, or its own version of a standard role. `permissions` are the menu routes it may open. */
export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  status: 'Active' | 'Inactive';
}

export interface ErpUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  branchId: string;
  status: 'Active' | 'Inactive';
}

export interface Quotation {
  id: string;
  quoteNo: string;
  date: string;
  validTill: string;
  customerId: string;
  from: string;
  to: string;
  vehicleType: string;
  material: string;
  weightTon: number;
  basis: RateBasis;
  rate: number;
  otherCharges: number;
  status: 'Draft' | 'Sent' | 'Accepted' | 'Rejected' | 'Converted';
  remarks: string;
}

export type FreightTerms = 'To Be Billed' | 'Paid' | 'To Pay';

export type BookingStatus = 'Confirmed' | 'LR Created' | 'Dispatched' | 'Delivered' | 'Cancelled';

export interface Booking {
  id: string;
  bookingNo: string;
  date: string;
  branchId: string;
  customerId: string;
  consignorId: string;
  consigneeId: string;
  from: string;
  to: string;
  pickupAddress: string;
  deliveryAddress: string;
  pickupDate: string;
  deliveryDate: string;
  vehicleType: string;
  material: string;
  packages: number;
  weightTon: number;
  basis: RateBasis;
  rate: number;
  freight: number;
  freightTerms: FreightTerms;
  customerRef: string;
  quotationId: string;
  status: BookingStatus;
  remarks: string;
}

export type LrStatus = 'Booked' | 'Loaded' | 'In Transit' | 'Delivered' | 'POD Received' | 'Billed' | 'Cancelled';

export interface LrItem { description: string; packing: string; packages: number; actualKg: number; chargedKg: number; }

export interface Pod {
  date: string;
  receivedBy: string;
  condition: 'OK' | 'Shortage' | 'Damage';
  shortagePkgs: number;
  claimAmount: number;
  fileName: string;
  remarks: string;
}

export interface LorryReceipt {
  id: string;
  lrNo: string;
  date: string;
  branchId: string;
  bookingId: string;
  customerId: string;
  consignorId: string;
  consigneeId: string;
  from: string;
  to: string;
  pickupAddress: string;
  deliveryAddress: string;
  freightTerms: FreightTerms;
  deliveryType: 'Door Delivery' | 'Godown Delivery';
  riskType: "Owner's Risk" | "Carrier's Risk";
  items: LrItem[];
  invoiceNo: string;
  invoiceDate: string;
  invoiceValue: number;
  ewayBill: string;
  ewayExpiry: string;
  freight: number;
  loading: number;
  unloading: number;
  detention: number;
  docket: number;
  tripId: string;
  billId: string;
  pod: Pod | null;
  status: LrStatus;
  remarks: string;
}

export type TripStatus = 'Planned' | 'In Transit' | 'Reached' | 'Delivered' | 'Settled' | 'Cancelled';

export interface TripAdvance { date: string; amount: number; mode: string; remarks: string; }
export interface TripExpense { date: string; head: string; amount: number; paidBy: 'Driver' | 'Company'; remarks: string; }
export interface TripEvent { at: string; status: string; location: string; note: string; }

export interface Trip {
  id: string;
  tripNo: string;
  date: string;
  branchId: string;
  lrIds: string[];
  vehicleMode: 'Own' | 'Market';
  vehicleId: string;
  vehicleNo: string;
  vendorId: string;
  driverId: string;
  driverName: string;
  driverPhone: string;
  from: string;
  to: string;
  distanceKm: number;
  startKm: number;
  endKm: number;
  etaDate: string;
  hireAmount: number;
  advances: TripAdvance[];
  expenses: TripExpense[];
  events: TripEvent[];
  status: TripStatus;
  remarks: string;
}

export interface FuelLog {
  id: string;
  slipNo: string;
  date: string;
  vehicleId: string;
  driverId: string;
  tripId: string;
  pump: string;
  city: string;
  litres: number;
  rate: number;
  amount: number;
  odometer: number;
  paidBy: 'Fuel Card' | 'Company' | 'Driver Cash';
  billNo: string;
}

export interface MaintenanceJob {
  id: string;
  jobNo: string;
  date: string;
  vehicleId: string;
  jobType: string;
  workshop: string;
  odometer: number;
  description: string;
  partsCost: number;
  labourCost: number;
  billNo: string;
  completedOn: string;
  nextServiceKm: number;
  status: 'Scheduled' | 'In Progress' | 'Completed';
}

export interface Tyre {
  id: string;
  serialNo: string;
  brand: string;
  size: string;
  tyreType: string;
  vehicleId: string;
  position: string;
  fitDate: string;
  fitKm: number;
  expectedLifeKm: number;
  cost: number;
  status: 'In Use' | 'In Stock' | 'Retreading' | 'Scrapped';
}

export interface InvoiceLine { lrId: string; lrNo: string; date: string; from: string; to: string; vehicleNo: string; amount: number; }

export interface FreightInvoice {
  id: string;
  invoiceNo: string;
  date: string;
  dueDate: string;
  customerId: string;
  branchId: string;
  lines: InvoiceLine[];
  taxable: number;
  gstMechanism: GstMechanism;
  gstPct: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  remarks: string;
  cancelled: boolean;
}

export interface ReceiptAllocation { invoiceId: string; amount: number; tds: number; }

export interface Receipt {
  id: string;
  receiptNo: string;
  date: string;
  customerId: string;
  mode: string;
  refNo: string;
  allocations: ReceiptAllocation[];
  remarks: string;
}

export interface VendorPayment {
  id: string;
  paymentNo: string;
  date: string;
  vendorId: string;
  tripId: string;
  amount: number;
  tds: number;
  mode: string;
  refNo: string;
}

export interface Settlement {
  id: string;
  settlementNo: string;
  date: string;
  tripId: string;
  driverId: string;
  advance: number;
  expenses: number;
  /** Advance minus expenses. Positive: driver returns cash. Negative: company pays driver. */
  balance: number;
  mode: string;
  remarks: string;
}

export interface Voucher {
  id: string;
  voucherNo: string;
  date: string;
  type: 'Expense' | 'Income';
  head: string;
  amount: number;
  mode: string;
  party: string;
  vehicleId: string;
  refNo: string;
  remarks: string;
}

export interface CompanyProfile {
  name: string;
  legalName: string;
  businessType: string;
  email: string;
  phone: string;
  website: string;
  gstin: string;
  pan: string;
  cin: string;
  transporterId: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  bankName: string;
  accountName: string;
  accountNo: string;
  ifsc: string;
  bankBranch: string;
  gstMechanism: GstMechanism;
  lrPrefix: string;
  tripPrefix: string;
  invoicePrefix: string;
  alertDays: number;
  lrTerms: string;
  invoiceTerms: string;
}

export interface ErpData {
  company: CompanyProfile;
  customers: Customer[];
  vendors: Vendor[];
  vehicles: Vehicle[];
  drivers: Driver[];
  routes: RouteMaster[];
  materials: Material[];
  rates: RateContract[];
  branches: Branch[];
  roles: Role[];
  users: ErpUser[];
  quotations: Quotation[];
  bookings: Booking[];
  lrs: LorryReceipt[];
  trips: Trip[];
  fuel: FuelLog[];
  maintenance: MaintenanceJob[];
  tyres: Tyre[];
  invoices: FreightInvoice[];
  receipts: Receipt[];
  vendorPayments: VendorPayment[];
  settlements: Settlement[];
  vouchers: Voucher[];
  readAlerts: string[];
}

export type CollectionKey = Exclude<keyof ErpData, 'company' | 'readAlerts'>;
export type RecordOf<K extends CollectionKey> = ErpData[K][number];
