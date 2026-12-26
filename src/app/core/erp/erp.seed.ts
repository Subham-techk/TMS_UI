import { computeGst, addDays, daysTo, finYear, round2, STATE_CODES, today } from './erp.util';
import { lrTotal, tripMoney } from './erp.calc';
import type {
  Booking, Branch, CompanyProfile, Contact, Customer, Driver, ErpData, FreightInvoice, LorryReceipt, LrStatus, Material,
  RateContract, RouteMaster, Trip, TripStatus, Vehicle, Vendor
} from './erp.models';

const gst = (state: string, pan: string): string => `${STATE_CODES[state]}${pan}1Z5`;

export const DEFAULT_LR_TERMS =
  'Goods are carried subject to the terms agreed with the consignor. Claims for shortage or damage must be noted on this receipt at delivery. The carrier is not responsible for leakage or breakage of goods packed improperly.';
export const DEFAULT_INVOICE_TERMS =
  'Payment is due within the agreed credit period by NEFT / RTGS. Please quote the invoice number with every payment. Report any discrepancy within 7 days of receipt.';

export const DEMO_COMPANY: CompanyProfile = {
  name: 'Meridian Logistics', legalName: 'Meridian Logistics Private Limited', businessType: 'Goods Transport Agency (GTA)',
  email: 'accounts@meridiantms.io', phone: '9800000010', website: 'www.meridiantms.io',
  gstin: gst('Maharashtra', 'AAMCM4821K'), pan: 'AAMCM4821K', cin: '', transporterId: gst('Maharashtra', 'AAMCM4821K'),
  address: 'Plot 14, Transport Nagar, Nigdi', city: 'Pune', state: 'Maharashtra', pincode: '411044',
  bankName: 'Demo Bank', accountName: 'Meridian Logistics Private Limited', accountNo: '00000012345678', ifsc: 'DEMO0001234', bankBranch: 'Nigdi, Pune',
  gstMechanism: 'RCM 5%', lrPrefix: 'LR', tripPrefix: 'TRP', invoicePrefix: 'INV', alertDays: 30,
  lrTerms: DEFAULT_LR_TERMS, invoiceTerms: DEFAULT_INVOICE_TERMS
};

/** Placeholder shown only until the company profile arrives from the API. */
export const BLANK_COMPANY: CompanyProfile = {
  name: '', legalName: '', businessType: '', email: '', phone: '', website: '', gstin: '', pan: '', cin: '', transporterId: '',
  address: '', city: '', state: '', pincode: '', bankName: '', accountName: '', accountNo: '', ifsc: '', bankBranch: '',
  gstMechanism: 'RCM 5%', lrPrefix: 'LR', tripPrefix: 'TRP', invoicePrefix: 'INV', alertDays: 30, lrTerms: DEFAULT_LR_TERMS, invoiceTerms: DEFAULT_INVOICE_TERMS
};

export function emptyData(company: CompanyProfile): ErpData {
  return {
    company, customers: [], vendors: [], vehicles: [], drivers: [], routes: [], materials: [], rates: [], branches: [], roles: [], users: [],
    quotations: [], bookings: [], lrs: [], trips: [], fuel: [], maintenance: [], tyres: [], invoices: [], receipts: [],
    vendorPayments: [], settlements: [], vouchers: [], readAlerts: []
  };
}

/** Small deterministic generator so the sample data is the same on every reset. */
function rng(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

type CustSeed = [name: string, partyType: string, category: string, pan: string, state: string, city: string, pin: string, address: string, contact: string, limit: number, days: number, mech: Customer['gstMechanism']];

const CUSTOMERS: CustSeed[] = [
  ['Sahyadri Auto Components Ltd', 'Consignor & Billing Party', 'Automotive', 'AABCS1429B', 'Maharashtra', 'Pune', '410501', 'Gat 212, Chakan MIDC Phase II', 'Rohit Deshmukh', 1500000, 30, 'RCM 5%'],
  ['Narmada Polymers Pvt Ltd', 'Consignor & Billing Party', 'Chemicals & Plastics', 'AACCN7315D', 'Gujarat', 'Ahmedabad', '382445', 'Plot 88, Vatva GIDC', 'Hetal Shah', 1200000, 45, 'Forward 18%'],
  ['Deccan FreshFoods LLP', 'Consignor & Billing Party', 'FMCG & Food', 'AAKFD5512H', 'Telangana', 'Hyderabad', '500032', 'Survey 41, Patancheru Industrial Area', 'Srinivas Rao', 800000, 21, 'RCM 5%'],
  ['Kaveri Textiles India Ltd', 'Consignor & Billing Party', 'Textiles', 'AABCK9034M', 'Tamil Nadu', 'Coimbatore', '641021', '7 SIDCO Estate, Kurichi', 'Meena Subramaniam', 1000000, 30, 'RCM 5%'],
  ['Aravalli Steel & Tubes', 'Consignor & Billing Party', 'Steel & Metals', 'AAEFA6620L', 'Haryana', 'Faridabad', '121004', 'Sector 25, Industrial Area', 'Vikas Malhotra', 2000000, 45, 'RCM 5%'],
  ['Konkan Home Appliances Ltd', 'Consignor & Billing Party', 'Consumer Durables', 'AADCK2287R', 'Maharashtra', 'Mumbai', '421302', 'Warehouse 9, Bhiwandi Logistics Park', 'Farah Khan', 1800000, 30, 'Forward 18%'],
  ['Yamuna Retail Distribution', 'Consignee', 'Retail', 'AAFFY3341C', 'Delhi', 'Delhi', '110037', 'Khasra 120, Mahipalpur', 'Ankit Bansal', 300000, 15, 'RCM 5%'],
  ['Southern Mart Warehousing', 'Consignee', 'Warehousing', 'AAGCS8876P', 'Karnataka', 'Bengaluru', '562123', 'NH-48, Nelamangala', 'Prakash Gowda', 300000, 15, 'RCM 5%'],
  ['Eastern Trade Links', 'Consignee', 'Trading', 'AAHFE4410N', 'West Bengal', 'Kolkata', '711302', 'Dhulagarh Truck Terminal', 'Subrata Pal', 250000, 15, 'RCM 5%']
];

const LANES: [from: string, to: string, via: string, km: number, days: number][] = [
  ['Pune', 'Delhi', 'Ahmedabad, Jaipur', 1450, 4], ['Ahmedabad', 'Bengaluru', 'Mumbai, Pune', 1500, 4],
  ['Hyderabad', 'Mumbai', 'Solapur', 710, 2], ['Coimbatore', 'Delhi', 'Bengaluru, Nagpur', 2470, 6],
  ['Faridabad', 'Kolkata', 'Kanpur, Varanasi', 1480, 4], ['Mumbai', 'Bengaluru', 'Pune, Hubballi', 985, 3],
  ['Pune', 'Bengaluru', 'Kolhapur, Hubballi', 840, 2], ['Mumbai', 'Delhi', 'Surat, Udaipur', 1420, 4]
];
/** Lane, vehicle, trip rate and consignee for each billing customer. */
const JOBS: [cust: number, lane: number, vehicle: string, rate: number, consignee: number, material: number, ton: number][] = [
  [0, 0, '32 ft MXL', 92000, 6, 0, 14], [1, 1, '32 ft SXL', 88000, 7, 1, 7], [2, 2, '20 ft Container', 42000, 5, 2, 7],
  [3, 3, '32 ft MXL', 148000, 6, 3, 13], [4, 4, 'Taurus 21T', 96000, 8, 4, 20], [5, 5, '32 ft SXL', 61000, 7, 5, 6],
  [0, 6, '32 ft MXL', 56000, 7, 0, 15], [5, 7, '32 ft SXL', 84000, 6, 5, 6.5]
];

export function sampleData(company: CompanyProfile = DEMO_COMPANY): ErpData {
  const T = today();
  const d = (off: number) => addDays(T, off);
  const rand = rng(20260);
  const data = emptyData(company);
  const counters = new Map<string, number>();
  const no = (prefix: string, date: string): string => {
    const k = `${prefix}/${finYear(date)}`;
    const n = (counters.get(k) ?? 0) + 1;
    counters.set(k, n);
    return `${k}/${String(n).padStart(4, '0')}`;
  };

  const branch = (id: string, code: string, name: string, type: string, city: string, state: string, pincode: string, address: string, manager: string, phone: string): Branch =>
    ({ id, code, name, type, address, city, state, pincode, gstin: '', manager, phone, status: 'Active' });
  data.branches = [
    { ...branch('BR1', 'HO', 'Head Office', 'Head Office', company.city, company.state, company.pincode, company.address, 'Alex Rivera', '9800000011'), gstin: company.gstin },
    branch('BR2', 'BHW', 'Bhiwandi Hub', 'Transit Hub', 'Mumbai', 'Maharashtra', '421302', 'Godown 6, Mankoli Naka', 'Imran Shaikh', '9800000012'),
    branch('BR3', 'DEL', 'Delhi Branch', 'Booking Office', 'Delhi', 'Delhi', '110042', 'Sanjay Gandhi Transport Nagar', 'Gurpreet Singh', '9800000013'),
    branch('BR4', 'BLR', 'Bengaluru Branch', 'Booking Office', 'Bengaluru', 'Karnataka', '562123', 'Nelamangala Truck Terminal', 'Lakshmi Nair', '9800000014')
  ];
  data.users = [
    { id: 'USR-ADMIN', name: 'Alex Rivera', email: 'admin@meridiantms.io', phone: '9800000011', role: 'Admin', branchId: 'BR1', status: 'Active' },
    { id: 'USR-DISP', name: 'Maya Lin', email: 'dispatch@meridiantms.io', phone: '9800000021', role: 'Dispatcher', branchId: 'BR1', status: 'Active' },
    { id: 'USR-ACCT', name: 'Jordan Blake', email: 'finance@meridiantms.io', phone: '9800000022', role: 'Accountant', branchId: 'BR1', status: 'Active' },
    { id: 'USR-DRV', name: 'Marcus Vance', email: 'm.vance@meridiantms.io', phone: '9811100001', role: 'Driver', branchId: 'BR1', status: 'Active' }
  ];

  data.customers = CUSTOMERS.map(([name, partyType, category, pan, state, city, pincode, address, contact, limit, days, mech], i): Customer => {
    const slug = name.split(' ')[0].toLowerCase();
    const contacts: Contact[] = [
      { name: contact, role: 'Logistics', phone: `98220${String(10110 + i * 37)}`, email: `logistics@${slug}.example` },
      { name: 'Accounts Desk', role: 'Accounts', phone: `98220${String(20110 + i * 41)}`, email: `accounts@${slug}.example` }
    ];
    const g = gst(state, pan);
    return {
      id: `CUS${i + 1}`, code: `CUST-${String(i + 1).padStart(3, '0')}`, name, partyType, category, status: 'Active',
      gstType: 'Regular', gstin: g, pan, tan: '', cin: '', msme: '', address, city, state, pincode, contacts,
      sites: [{ label: 'Main dock', type: 'Pickup & Delivery', address, city, state, pincode, gstin: g }],
      creditLimit: limit, creditDays: days, openingBalance: i === 4 ? 45000 : 0, gstMechanism: mech, tdsPct: 2,
      billingCycle: 'Monthly', freightTerms: 'To Be Billed', podRequired: 'Yes',
      documents: [{ type: 'GST Certificate', number: g, expiry: '', fileName: '' }, { type: 'Rate Agreement', number: `AGR-${i + 1}`, expiry: d(150 - i * 9), fileName: '' }],
      remarks: ''
    };
  });

  const vendor = (i: number, name: string, vendorType: string, pan: string, state: string, city: string, pincode: string, contactName: string): Vendor => ({
    id: `VEN${i}`, code: `VEND-${String(i).padStart(3, '0')}`, name, vendorType, status: 'Active', contactName, phone: `97650${String(30200 + i * 53)}`,
    email: `office@vendor${i}.example`, gstin: gst(state, pan), pan, address: 'Transport Nagar', city, state, pincode,
    tdsPct: vendorType === 'Market Transporter' ? 1 : 0, creditDays: 7, openingBalance: 0,
    bankName: 'Demo Bank', accountNo: `0000009876${i}0`, ifsc: 'DEMO0004321', documents: []
  });
  data.vendors = [
    vendor(1, 'Shree Balaji Roadlines', 'Market Transporter', 'ABCPB1290Q', 'Maharashtra', 'Pune', '411044', 'Balaji Pawar'),
    vendor(2, 'Punjab Haryana Carriers', 'Market Transporter', 'AAGFP5561T', 'Delhi', 'Delhi', '110042', 'Harjeet Gill'),
    vendor(3, 'Sri Murugan Transports', 'Market Transporter', 'ABKPM7743E', 'Tamil Nadu', 'Coimbatore', '641021', 'Murugan K'),
    vendor(4, 'Highway Fuel Point', 'Fuel Pump', 'AAQFH2218G', 'Maharashtra', 'Pune', '412105', 'Nitin Kale'),
    vendor(5, 'Om Sai Truck Works', 'Workshop', 'ABZPO8812J', 'Maharashtra', 'Pune', '411019', 'Sunil Jadhav')
  ];

  const driverNames: [string, string, string][] = [
    ['Marcus Vance', 'Pune', 'Maharashtra'], ['Ramesh Yadav', 'Satara', 'Maharashtra'], ['Balwinder Singh', 'Ludhiana', 'Punjab'], ['Suresh Patil', 'Kolhapur', 'Maharashtra'],
    ['Mohammed Irfan', 'Hyderabad', 'Telangana'], ['Selvam Raja', 'Salem', 'Tamil Nadu'], ['Dinesh Chauhan', 'Jaipur', 'Rajasthan'], ['Ganesh Shinde', 'Nashik', 'Maharashtra'],
    ['Vijay Kumar', 'Kanpur', 'Uttar Pradesh'], ['Anil More', 'Pune', 'Maharashtra'], ['Raju Naik', 'Hubballi', 'Karnataka']
  ];
  data.drivers = driverNames.map(([name, city, state], i): Driver => ({
    id: i === 0 ? 'DRV-201' : `DRV-${201 + i}`, code: `DRV-${String(i + 1).padStart(3, '0')}`, name, phone: `98111000${String(i + 1).padStart(2, '0')}`, altPhone: '',
    address: 'Main Road', city, state, licenceNo: `${['MH', 'PB', 'TS', 'TN', 'RJ'][i % 5]}12201${String(10000000 + i * 91377).slice(0, 8)}`.slice(0, 15), licenceType: 'HMV',
    licenceExpiry: d([410, 18, 620, 300, 95, 820, -4, 540, 230, 700, 380][i]), aadhaarLast4: String(4100 + i * 77), joinDate: d(-900 + i * 55),
    salary: 18000 + (i % 3) * 1500, bhattaPerDay: 500, bankName: 'Demo Bank', accountNo: `0000005500${i}`, ifsc: 'DEMO0001234',
    emergencyName: 'Family contact', emergencyPhone: `98111900${String(i + 1).padStart(2, '0')}`, status: i === 10 ? 'On Leave' : 'Available', documents: []
  }));

  const fleet: [reg: string, type: string, make: string, model: string, ton: number, kmpl: number][] = [
    ['MH12QX4471', '32 ft MXL', 'Tata', 'Signa 2823', 15, 4.2], ['MH12RT8820', '32 ft SXL', 'Ashok Leyland', 'Ecomet 1615', 7, 5.4], ['MH14GH2093', '20 ft Container', 'Eicher', 'Pro 3015', 8, 6.1],
    ['MH12SA6614', '32 ft MXL', 'BharatBenz', '2823R', 15, 4.3], ['HR38AB7702', 'Taurus 21T', 'Tata', 'LPT 3118', 21, 3.9], ['MH04KL5530', '32 ft SXL', 'Tata', 'LPT 1618', 7, 5.2],
    ['MH12TZ1187', '32 ft MXL', 'Ashok Leyland', '2820 Haulage', 15, 4.1], ['MH43CE9045', '32 ft SXL', 'Eicher', 'Pro 6016', 7, 5.3], ['KA01AH3356', '20 ft Container', 'Tata', 'Ultra T.12', 7, 6.4],
    ['MH12VB7268', 'LCV 14 ft', 'Tata', '407 Gold', 2.5, 9.5], ['MH14JK4102', 'Trailer 40 ft', 'Volvo', 'FM 420', 28, 3.2]
  ];
  data.vehicles = fleet.map(([regNo, type, make, model, capacityTon, kmpl], i): Vehicle => ({
    id: `VEH${i + 1}`, regNo, type, make, model, year: 2019 + (i % 6), ownership: i === 8 ? 'Attached' : 'Own', capacityTon, fuelType: 'Diesel', kmpl,
    odometer: 90000 + i * 13250, chassisNo: `MAT${448200 + i * 173}KDE0${1200 + i}`, engineNo: `ISBE${59210 + i * 311}`, gpsId: `GPS-${5501 + i}`, fastagId: `3416${1000000 + i * 7919}`,
    driverId: data.drivers[i]?.id ?? '', status: i === 10 ? 'Maintenance' : 'Available',
    insuranceNo: `POL-${70120 + i * 13}`, insuranceExpiry: d([210, 12, 330, 95, 24, 160, 280, -3, 140, 300, 75][i]), fitnessExpiry: d([400, 250, 21, 520, 310, 60, 190, 230, 88, 450, 130][i]),
    permitType: 'National Permit', permitExpiry: d([700, 420, 510, 28, 330, 640, 95, 380, 270, 180, 560][i]), pucExpiry: d([80, 150, 45, 110, 9, 170, 66, 130, 101, 35, 140][i]), roadTaxExpiry: d(200 + i * 21),
    nextServiceKm: 0, documents: []
  }));

  data.routes = LANES.map(([from, to, via, distanceKm, transitDays], i): RouteMaster => ({
    id: `RT${i + 1}`, code: `${from.slice(0, 3)}-${to.slice(0, 3)}`.toUpperCase(), from, to, via, distanceKm, transitDays,
    tollEstimate: Math.round((distanceKm * 5.8) / 100) * 100, dieselLitres: Math.round(distanceKm / 4.4), driverAdvance: Math.round((distanceKm * 11) / 1000) * 1000, status: 'Active'
  }));
  const mats: [string, string, string, string][] = [
    ['Auto Components', '8708', 'Pallet', 'Handle with care'], ['Polymer Granules', '3901', 'Bag', 'Keep dry'], ['Packaged Foods', '2106', 'Carton', 'Keep dry'],
    ['Textile Rolls', '5208', 'Roll', 'Keep dry'], ['Steel Tubes', '7306', 'Bundle', 'Heavy lift'], ['Home Appliances', '8450', 'Box', 'Fragile']
  ];
  data.materials = mats.map(([name, hsn, packing, handling], i): Material => ({ id: `MAT${i + 1}`, code: `MAT-${String(i + 1).padStart(3, '0')}`, name, hsn, packing, handling, status: 'Active' }));

  data.rates = JOBS.map(([c, lane, vehicleType, rate], i): RateContract => ({
    id: `RC${i + 1}`, contractNo: `RC-${String(i + 1).padStart(3, '0')}`, customerId: data.customers[c].id, from: LANES[lane][0], to: LANES[lane][1], vehicleType,
    basis: 'Per Trip', rate, minWeightTon: 0, loadingCharge: 1200, unloadingCharge: 1500, detentionPerDay: 2500, freeDays: 1, validFrom: d(-240), validTo: d(125 + i * 6), status: 'Active'
  }));

  // One shipment roughly every day and a half for the last six months, each taken as far as its age allows.
  const COUNT = 120;
  const SPAN = 176;
  const km = new Map(data.vehicles.map((v) => [v.id, v.odometer - 24000]));
  const ownPool = data.vehicles.slice(0, 9);
  const monthEnd = (date: string): string => { const [y, m] = date.split('-').map(Number); return addDays(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`, -1); };

  for (let i = 0; i < COUNT; i++) {
    // The last few shipments are a day apart so some are always loading or on the road.
    const recent = COUNT - 1 - i;
    const age = recent < 6 ? [0, 0, 1, 1, 1, 2][recent] : Math.round(3 + ((recent - 6) * (SPAN - 3)) / (COUNT - 7));
    const date = d(-age);
    const [c, lane, vehicleType, rate, consignee, mat, ton] = JOBS[i % JOBS.length];
    const [from, to, , dist, transit] = LANES[lane];
    const cust = data.customers[c];
    const cons = data.customers[consignee];
    const material = data.materials[mat];
    const packages = 40 + Math.floor(rand() * 260);
    const weight = round2(ton * (0.86 + rand() * 0.13));
    const booking: Booking = {
      id: `BK${i + 1}`, bookingNo: no('BKG', date), date, branchId: 'BR1', customerId: cust.id, consignorId: cust.id, consigneeId: cons.id, from, to,
      pickupAddress: cust.address, deliveryAddress: cons.address, pickupDate: addDays(date, 1), deliveryDate: addDays(date, transit + 1), vehicleType, material: material.name,
      packages, weightTon: weight, basis: 'Per Trip', rate, freight: rate, freightTerms: 'To Be Billed', customerRef: `PO-${4400 + i}`, quotationId: '', status: 'Confirmed', remarks: ''
    };
    data.bookings.push(booking);
    if (i >= COUNT - 2) continue; // Newest bookings still wait for an LR.

    const tripId = `TR${i + 1}`;
    const lr: LorryReceipt = {
      id: `LR${i + 1}`, lrNo: no(company.lrPrefix, date), date, branchId: 'BR1', bookingId: booking.id, customerId: cust.id, consignorId: cust.id, consigneeId: cons.id, from, to,
      pickupAddress: cust.address, deliveryAddress: cons.address, freightTerms: 'To Be Billed', deliveryType: 'Door Delivery', riskType: "Owner's Risk",
      items: [{ description: material.name, packing: material.packing, packages, actualKg: Math.round(weight * 1000), chargedKg: Math.round(weight * 1000) }],
      invoiceNo: `SI-${8100 + i}`, invoiceDate: date, invoiceValue: Math.round(300000 + rand() * 1500000), ewayBill: String(271000000000 + i * 7340117), ewayExpiry: addDays(date, Math.ceil(dist / 200)),
      freight: rate, loading: 1200, unloading: 1500, detention: i % 11 === 5 ? 2500 : 0, docket: 100, tripId: '', billId: '', pod: null, status: 'Booked', remarks: ''
    };
    data.lrs.push(lr);
    booking.status = 'LR Created';
    if (i >= COUNT - 4) continue; // LR ready, vehicle not placed yet.

    const market = i % 4 === 3;
    const vehicle = ownPool[(i - Math.floor((i + 1) / 4)) % ownPool.length];
    const driver = data.drivers.find((x) => x.id === vehicle.driverId)!;
    const vend = data.vendors[i % 3];
    const doneAge = transit + 2;
    const status: TripStatus = i >= COUNT - 6 ? 'Planned' : age > doneAge + 8 ? 'Settled' : age > doneAge ? 'Delivered' : 'In Transit';
    const startKm = market ? 0 : km.get(vehicle.id)!;
    const finished = status === 'Settled' || status === 'Delivered';
    if (!market && status !== 'Planned') km.set(vehicle.id, startKm + (finished ? dist : Math.round(dist * 0.5)) + 60);
    const startDate = addDays(date, 1);
    const hire = Math.round((rate * 0.87) / 500) * 500;
    const trip: Trip = {
      id: tripId, tripNo: no(company.tripPrefix, date), date: startDate <= T ? startDate : T, branchId: 'BR1', lrIds: [lr.id], vehicleMode: market ? 'Market' : 'Own', vehicleId: market ? '' : vehicle.id,
      vehicleNo: market ? `RJ14G${'ABC'[i % 3]}${3000 + i * 17}` : vehicle.regNo, vendorId: market ? vend.id : '', driverId: market ? '' : driver.id, driverName: market ? 'Market driver' : driver.name,
      driverPhone: market ? vend.phone : driver.phone, from, to, distanceKm: dist, startKm, endKm: !market && finished ? startKm + dist : 0, etaDate: addDays(startDate, transit),
      hireAmount: market ? hire : 0, advances: [], expenses: [], events: [{ at: `${date}T17:30`, status: 'Planned', location: from, note: 'Vehicle placed for loading' }], status, remarks: ''
    };
    lr.tripId = tripId;
    lr.status = 'Loaded';
    data.trips.push(trip);
    if (status === 'Planned') { if (!market) { vehicle.status = 'On Trip'; driver.status = 'On Trip'; } continue; }

    booking.status = 'Dispatched';
    trip.advances.push({ date: trip.date, amount: market ? Math.round((hire * 0.7) / 500) * 500 : Math.round((dist * 11) / 1000) * 1000, mode: market ? 'NEFT' : 'UPI', remarks: 'Trip start advance' });
    trip.events.push({ at: `${trip.date}T07:15`, status: 'In Transit', location: from, note: 'Departed after loading' });
    if (!market) {
      const litres = Math.round(dist / vehicle.kmpl);
      data.fuel.push({ id: `FL${i + 1}`, slipNo: no('FUEL', trip.date), date: trip.date, vehicleId: vehicle.id, driverId: driver.id, tripId, pump: 'Highway Fuel Point', city: from, litres, rate: 91.4, amount: round2(litres * 91.4), odometer: startKm, paidBy: 'Fuel Card', billNo: `F-${2200 + i}` });
      trip.expenses.push({ date: trip.date, head: 'Toll / FASTag', amount: Math.round((dist * 5.6) / 10) * 10, paidBy: 'Company', remarks: 'FASTag' });
    }
    if (status === 'In Transit') {
      lr.status = 'In Transit';
      const stop = LANES[lane][2].split(', ')[0];
      if (age >= 3) trip.events.push({ at: `${d(-1)}T21:40`, status: 'In Transit', location: stop, note: 'Running on schedule' });
      if (!market) { vehicle.status = 'On Trip'; driver.status = 'On Trip'; }
      continue;
    }

    const reach = addDays(trip.date, transit);
    trip.events.push({ at: `${reach}T09:10`, status: 'Reached', location: to, note: 'Reached unloading point' }, { at: `${reach}T15:45`, status: 'Delivered', location: to, note: 'Unloaded' });
    booking.status = 'Delivered';
    let lrStatus: LrStatus = 'Delivered';
    if (!market) {
      trip.expenses.push({ date: reach, head: 'Driver Bhatta', amount: (transit + 1) * 500, paidBy: 'Driver', remarks: '' }, { date: reach, head: 'Unloading Labour', amount: 1400, paidBy: 'Driver', remarks: '' }, { date: reach, head: 'Parking', amount: 300 + Math.floor(rand() * 5) * 100, paidBy: 'Driver', remarks: '' });
    }
    if (age > doneAge + 4) {
      lrStatus = 'POD Received';
      const short = i % 23 === 7;
      lr.pod = { date: addDays(reach, 2) <= T ? addDays(reach, 2) : T, receivedBy: cons.contacts[0].name, condition: short ? 'Shortage' : 'OK', shortagePkgs: short ? 2 : 0, claimAmount: short ? 1800 : 0, fileName: `POD-LR${i + 1}.pdf`, remarks: '' };
    }
    lr.status = lrStatus;
    if (status === 'Settled') {
      const m = tripMoney(trip, data);
      const on = addDays(reach, 3) <= T ? addDays(reach, 3) : T;
      if (market) {
        const tds = Math.round(hire * 0.01);
        data.vendorPayments.push({ id: `VP${i + 1}`, paymentNo: no('PAY', on), date: on, vendorId: vend.id, tripId, amount: round2(m.hireBalance - tds), tds, mode: 'NEFT', refNo: `N${550100 + i}` });
      } else {
        data.settlements.push({ id: `ST${i + 1}`, settlementNo: no('SET', on), date: on, tripId, driverId: driver.id, advance: m.advance, expenses: m.driverSpent, balance: m.driverBalance, mode: 'Cash', remarks: '' });
      }
    }
  }
  for (const v of data.vehicles) { if (km.has(v.id) && ownPool.includes(v)) v.odometer = km.get(v.id)!; v.nextServiceKm = Math.ceil((v.odometer + 1200) / 10000) * 10000; }

  // Monthly freight bills: every customer is invoiced once a month has closed.
  const groups = new Map<string, LorryReceipt[]>();
  for (const l of data.lrs) {
    if (l.status !== 'POD Received' || monthEnd(l.date) >= d(-1)) continue;
    const k = `${monthEnd(l.date)}|${l.customerId}`;
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([k, list], gi) => {
    const [end, customerId] = k.split('|');
    const c = data.customers.find((x) => x.id === customerId)!;
    const date = addDays(end, 1);
    const taxable = round2(list.reduce((s, l) => s + lrTotal(l), 0));
    const g = computeGst(taxable, c.gstMechanism, company.state, c.state);
    const inv: FreightInvoice = {
      id: `INV${gi + 1}`, invoiceNo: no(company.invoicePrefix, date), date, dueDate: addDays(date, c.creditDays), customerId, branchId: 'BR1',
      lines: list.map((l) => ({ lrId: l.id, lrNo: l.lrNo, date: l.date, from: l.from, to: l.to, vehicleNo: data.trips.find((t) => t.id === l.tripId)?.vehicleNo ?? '', amount: lrTotal(l) })),
      taxable, gstMechanism: c.gstMechanism, gstPct: g.pct, cgst: g.cgst, sgst: g.sgst, igst: g.igst, total: g.total, remarks: '', cancelled: false
    };
    list.forEach((l) => { l.billId = inv.id; l.status = 'Billed'; });
    data.invoices.push(inv);
    const overdue = -daysTo(inv.dueDate);
    const share = overdue > 40 ? 1 : overdue > 5 ? (gi % 4 === 1 ? 0.5 : gi % 4 === 3 ? 0 : 1) : gi % 5 === 0 ? 0.4 : 0;
    if (share > 0) {
      const tds = round2((taxable * 2 * share) / 100);
      const paidOn = addDays(inv.dueDate, 3) < T ? addDays(inv.dueDate, 3) : d(-1);
      data.receipts.push({ id: `RCP${gi + 1}`, receiptNo: no('RCP', paidOn), date: paidOn, customerId, mode: 'NEFT', refNo: `UTR${880100 + gi}`, allocations: [{ invoiceId: inv.id, amount: round2(inv.total * share - tds), tds }], remarks: '' });
    }
  });

  // Office overheads for the last six months.
  for (let m = 5; m >= 0; m--) {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth() - m, 5);
    const date = addDays(`${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-05`, 0);
    if (date > T) continue;
    const rows: [string, number, string][] = [['Office Rent', 42000, 'Landlord'], ['Staff Salary', 138000, 'Office staff'], ['Driver Salary', 176000, 'Drivers'], ['Vehicle EMI', 118000, 'Demo Bank'], ['Telephone & Internet', 4200, 'Telecom']];
    rows.forEach(([head, amount, party], j) => data.vouchers.push({ id: `VC${m}${j}`, voucherNo: no('VCH', date), date, type: 'Expense', head, amount, mode: 'NEFT', party, vehicleId: '', refNo: '', remarks: '' }));
  }

  const job = (i: number, off: number, veh: number, jobType: string, description: string, partsCost: number, labourCost: number, status: 'Scheduled' | 'In Progress' | 'Completed') => {
    const v = data.vehicles[veh];
    data.maintenance.push({ id: `MJ${i}`, jobNo: no('JOB', d(off)), date: d(off), vehicleId: v.id, jobType, workshop: 'Om Sai Truck Works', odometer: v.odometer, description, partsCost, labourCost, billNo: status === 'Completed' ? `B-${610 + i}` : '', completedOn: status === 'Completed' ? d(off + 1) : '', nextServiceKm: v.nextServiceKm, status });
  };
  job(1, -140, 0, 'Preventive Service', 'Engine oil, filters and greasing', 14500, 2500, 'Completed');
  job(2, -95, 3, 'Brake Work', 'Brake liners replaced on both axles', 18600, 3500, 'Completed');
  job(3, -52, 4, 'Preventive Service', 'Engine oil and coolant change', 13200, 2200, 'Completed');
  job(4, -20, 6, 'Electrical', 'Alternator repair and wiring check', 7400, 1800, 'Completed');
  job(5, -2, 10, 'Clutch / Transmission', 'Clutch plate and pressure plate replacement', 46500, 6000, 'In Progress');
  job(6, 5, 7, 'Preventive Service', 'Scheduled 10,000 km service', 12800, 2200, 'Scheduled');

  const positions = ['Front Left', 'Front Right', 'Rear Left Outer', 'Rear Right Outer'];
  for (let i = 0; i < 10; i++) {
    const v = data.vehicles[Math.floor(i / 4)];
    const inUse = i < 9;
    data.tyres.push({ id: `TY${i + 1}`, serialNo: `TY${882100 + i * 37}`, brand: ['MRF', 'Apollo', 'JK Tyre', 'CEAT'][i % 4], size: '295/80 R22.5', tyreType: 'Radial', vehicleId: inUse ? v.id : '', position: inUse ? positions[i % 4] : '', fitDate: inUse ? d(-210 + i * 8) : '', fitKm: inUse ? Math.max(0, v.odometer - 72000 + i * 7000) : 0, expectedLifeKm: 80000, cost: 24500, status: inUse ? 'In Use' : 'In Stock' });
  }

  const quote = (i: number, off: number, cust: number, from: string, to: string, vehicleType: string, material: string, weightTon: number, rate: number, status: 'Draft' | 'Sent' | 'Accepted' | 'Rejected') =>
    data.quotations.push({ id: `QT${i}`, quoteNo: no('QTN', d(off)), date: d(off), validTill: d(off + 15), customerId: data.customers[cust].id, from, to, vehicleType, material, weightTon, basis: 'Per Trip', rate, otherCharges: 2700, status, remarks: '' });
  quote(1, -12, 2, 'Hyderabad', 'Kolkata', '32 ft SXL', 'Packaged Foods', 7, 98000, 'Rejected');
  quote(2, -6, 0, 'Pune', 'Chennai', '32 ft MXL', 'Auto Components', 14, 78000, 'Accepted');
  quote(3, -3, 5, 'Mumbai', 'Hyderabad', '32 ft SXL', 'Home Appliances', 6, 46000, 'Sent');
  quote(4, -1, 3, 'Coimbatore', 'Mumbai', '32 ft MXL', 'Textile Rolls', 13, 82000, 'Draft');

  // Newest first, the order every list opens in.
  data.bookings.reverse(); data.lrs.reverse(); data.trips.reverse(); data.fuel.reverse(); data.invoices.reverse(); data.receipts.reverse();
  data.settlements.reverse(); data.vendorPayments.reverse(); data.vouchers.reverse(); data.maintenance.reverse(); data.quotations.reverse();
  return data;
}
