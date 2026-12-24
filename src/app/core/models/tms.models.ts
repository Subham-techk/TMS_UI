export type VehicleStatus = 'Available' | 'On Trip' | 'Maintenance' | 'Out of Service';
export type VehicleType = 'Semi-Truck' | 'Box Truck' | 'Reefer' | 'Flatbed' | 'Cargo Van';
export type FuelType = 'Diesel' | 'Gasoline' | 'Electric' | 'CNG';

export interface Vehicle {
  id: string;
  unitNumber: string;
  vin: string;
  licensePlate: string;
  make: string;
  model: string;
  year: number;
  type: VehicleType;
  fuelType: FuelType;
  capacityKg: number;
  odometerKm: number;
  status: VehicleStatus;
  assignedDriverId?: string;
  currentLocation: string;
  insuranceExpiry: string;
  registrationExpiry: string;
  nextServiceKm: number;
}

export type DriverStatus = 'Available' | 'On Trip' | 'Off Duty' | 'On Leave';

export interface Driver {
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  email: string;
  licenseNumber: string;
  licenseClass: 'Class A' | 'Class B' | 'Class C';
  licenseExpiry: string;
  hireDate: string;
  status: DriverStatus;
  assignedVehicleId?: string;
  homeHub: string;
  safetyScore: number;
  onTimeRate: number;
  totalTrips: number;
}

export type PartyKind = 'Customer' | 'Vendor';
export type PartyStatus = 'Active' | 'On Hold' | 'Inactive';

export interface Party {
  id: string;
  code: string;
  kind: PartyKind;
  companyName: string;
  category: string; // e.g., 'Retail Shipper', 'Cold Chain', 'Fuel Supplier', 'Maintenance Workshop', 'Partner Carrier'
  contactName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  taxId: string;
  paymentTerms: 'Net 15' | 'Net 30' | 'Net 45' | 'Due on Receipt';
  creditLimit: number;
  balanceAmount: number;
  totalOrders: number;
  status: PartyStatus;
}

export type LocationType = 'Hub' | 'Warehouse' | 'Port' | 'Distribution Center' | 'Client Yard';

export interface LocationNode {
  id: string;
  code: string;
  name: string;
  type: LocationType;
  city: string;
  state: string;
  address: string;
  dockCount: number;
  operatingHours: string;
  status: 'Active' | 'Inactive';
}

export interface TransportRoute {
  id: string;
  routeCode: string;
  name: string;
  originId: string;
  originName: string;
  destinationId: string;
  destinationName: string;
  distanceKm: number;
  estimatedHours: number;
  baseRate: number;
  tollEstimate: number;
  waypoints: string[];
  status: 'Active' | 'Seasonal' | 'Inactive';
}

export type TripStatus = 'Pending' | 'Assigned' | 'In Transit' | 'Delivered' | 'Cancelled';
export type TripPriority = 'Standard' | 'Express' | 'Priority';

export interface Trip {
  id: string;
  bookingRef: string;
  customerId: string;
  customerName: string;
  routeId: string;
  origin: string;
  destination: string;
  vehicleId?: string;
  vehicleUnit?: string;
  driverId?: string;
  driverName?: string;
  cargoDescription: string;
  weightKg: number;
  distanceKm: number;
  pickupDate: string;
  etaDate: string;
  freightRate: number;
  priority: TripPriority;
  status: TripStatus;
  progressPct: number;
  notes?: string;
}

export interface FuelLog {
  id: string;
  date: string;
  vehicleId: string;
  vehicleUnit: string;
  driverId: string;
  driverName: string;
  station: string;
  liters: number;
  pricePerLiter: number;
  totalCost: number;
  odometerKm: number;
  fuelCardLast4: string;
}

export type MaintenanceType = 'Preventive' | 'Corrective' | 'Inspection' | 'Tire Service';
export type MaintenanceStatus = 'Scheduled' | 'In Progress' | 'Completed';

export interface MaintenanceRecord {
  id: string;
  workOrderNo: string;
  vehicleId: string;
  vehicleUnit: string;
  vendorId?: string;
  vendorName: string;
  type: MaintenanceType;
  description: string;
  scheduledDate: string;
  odometerKm: number;
  estimatedCost: number;
  status: MaintenanceStatus;
}

export type LedgerEntryType = 'Income' | 'Expense';

export interface LedgerEntry {
  id: string;
  reference: string;
  date: string;
  type: LedgerEntryType;
  category: string;
  partyName: string;
  tripRef?: string;
  description: string;
  amount: number;
  paymentMethod: 'ACH Transfer' | 'Wire' | 'Corporate Card' | 'Fuel Card' | 'Check';
  status: 'Cleared' | 'Pending';
}

export type InvoiceStatus = 'Draft' | 'Sent' | 'Partial' | 'Paid' | 'Overdue';

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  tripRef?: string;
  issueDate: string;
  dueDate: string;
  lineItems: InvoiceLineItem[];
  taxRatePct: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  status: InvoiceStatus;
  notes?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  severity: 'info' | 'warning' | 'success' | 'danger';
  read: boolean;
  route?: string;
}

export interface SystemSettings {
  companyName: string;
  companyCode: string;
  supportEmail: string;
  dispatchPhone: string;
  headquarters: string;
  currency: 'USD' | 'EUR' | 'GBP';
  distanceUnit: 'km' | 'mi';
  fuelUnit: 'L' | 'gal';
  defaultTaxPct: number;
  autoAssignNotifications: boolean;
  complianceAlertDays: number;
  invoicePrefix: string;
}

export type UserRole = 'Admin' | 'Dispatcher' | 'Accountant' | 'Driver';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  title: string;
  avatarInitials: string;
  linkedDriverId?: string;
}

