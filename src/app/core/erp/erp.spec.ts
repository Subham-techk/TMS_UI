import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_TEST_PROVIDERS, signInWithSampleData } from './erp.testing';
import { ErpStore } from './erp-store.service';
import { findRate, lrTotal } from './erp.calc';
import { LorryReceipt, Trip } from './erp.models';
import { sampleData } from './erp.seed';
import { roleCan, roleNames, standardScreens } from './roles.util';
import { addDays, amountInWords, computeFreight, computeGst, finYear, gstinMismatch, inr, PATTERNS, today } from './erp.util';

describe('ERP rules', () => {
  it('decides menus from the saved role first, then from the standard roles', () => {
    const own = [{ id: 'R1', name: 'Branch Manager', description: '', permissions: ['/sales/lr'], status: 'Active' as const }, { id: 'R2', name: 'Old Role', description: '', permissions: ['/sales/lr'], status: 'Inactive' as const }];
    expect(roleNames(own)).toEqual(['Admin', 'Dispatcher', 'Accountant', 'Driver', 'Branch Manager']);
    expect(roleCan('Branch Manager', '/sales/lr', own)).toBeTrue();
    expect(roleCan('branch manager', '/accounts/invoices', own)).toBeFalse();
    expect(roleCan('Old Role', '/sales/lr', own)).toBeFalse();
    expect(roleCan('Old Role', '/dashboard', own)).toBeTrue();
    expect(roleCan('Accountant', '/accounts/invoices', own)).toBeTrue();
    expect(roleCan('Accountant', '/masters/vehicles', own)).toBeFalse();
    expect(roleCan('Admin', '/admin/roles', [{ ...own[0], name: 'Admin', permissions: [] }])).toBeTrue();
    expect(standardScreens('Driver')).toEqual(['/dashboard', '/dispatch/trips', '/dispatch/tracking', '/fleet/fuel']);
  });

  it('splits GST by state and keeps RCM tax out of the invoice total', () => {
    expect(computeGst(100000, 'Forward 18%', 'Maharashtra', 'Maharashtra')).toEqual(jasmine.objectContaining({ cgst: 9000, sgst: 9000, igst: 0, total: 118000 }));
    expect(computeGst(100000, 'Forward 18%', 'Maharashtra', 'Gujarat')).toEqual(jasmine.objectContaining({ cgst: 0, igst: 18000, total: 118000 }));
    expect(computeGst(100000, 'RCM 5%', 'Maharashtra', 'Delhi')).toEqual(jasmine.objectContaining({ igst: 5000, total: 100000 }));
    expect(computeGst(100000, 'Exempt', 'Maharashtra', 'Delhi').total).toBe(100000);
  });

  it('computes freight per trip, per ton with minimum weight, and per km', () => {
    expect(computeFreight('Per Trip', 50000, 9, 800)).toBe(50000);
    expect(computeFreight('Per Ton', 3000, 6, 800, 9)).toBe(27000);
    expect(computeFreight('Per Km', 55, 9, 800)).toBe(44000);
  });

  it('validates Indian identifiers', () => {
    expect(PATTERNS.gstin.test('27AABCS1429B1Z5')).toBeTrue();
    expect(PATTERNS.gstin.test('27AABCS1429B1X5')).toBeFalse();
    expect(PATTERNS.regNo.test('MH12QX4471')).toBeTrue();
    expect(gstinMismatch('27AABCS1429B1Z5', 'Gujarat', 'AABCS1429B')).toContain('24');
    expect(gstinMismatch('27AABCS1429B1Z5', 'Maharashtra', 'AABCS9999B')).toContain('PAN');
    expect(gstinMismatch('27AABCS1429B1Z5', 'Maharashtra', 'AABCS1429B')).toBeNull();
  });

  it('formats rupees, words and the April to March financial year', () => {
    expect(inr(1234567)).toBe('₹12,34,567');
    expect(amountInWords(125050.5)).toBe('Rupees One Lakh Twenty Five Thousand Fifty and Fifty Paise Only');
    expect(finYear('2026-03-31')).toBe('25-26');
    expect(finYear('2026-04-01')).toBe('26-27');
  });

  it('builds consistent sample data', () => {
    const d = sampleData();
    const lrIds = new Set(d.lrs.map((l) => l.id));
    expect(d.trips.every((t) => t.lrIds.every((id) => lrIds.has(id)))).toBeTrue();
    expect(d.invoices.every((i) => Math.abs(i.taxable - i.lines.reduce((s, l) => s + l.amount, 0)) < 0.01)).toBeTrue();
    expect(d.lrs.filter((l) => l.status === 'Billed').every((l) => !!l.billId && !!l.pod)).toBeTrue();
    expect(d.customers.every((c) => gstinMismatch(c.gstin, c.state, c.pan) === null && PATTERNS.gstin.test(c.gstin))).toBeTrue();
    expect(d.vehicles.every((v) => PATTERNS.regNo.test(v.regNo))).toBeTrue();
    expect(new Set(d.lrs.map((l) => l.lrNo)).size).toBe(d.lrs.length);
    const busy = d.trips.filter((t) => ['Planned', 'In Transit'].includes(t.status) && t.vehicleId).map((t) => t.vehicleId);
    expect(new Set(busy).size).withContext('a vehicle is on two running trips').toBe(busy.length);
    expect(d.vehicles.filter((v) => v.status === 'On Trip').map((v) => v.id).sort()).toEqual([...busy].sort());
  });
});

describe('ErpStore workflow', () => {
  let store: ErpStore;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [...API_TEST_PROVIDERS, provideRouter([])] });
    store = signInWithSampleData();
  });

  it('takes a consignment from LR to a paid invoice', () => {
    const cust = store.customers().find((c) => c.gstMechanism === 'Forward 18%' && c.state !== store.company().state)!;
    const consignee = store.customers().find((c) => c.partyType === 'Consignee')!;
    const veh = store.vehicles().find((v) => v.status === 'Available')!;
    const drv = store.drivers().find((d) => d.status === 'Available')!;
    const lrNo = store.nextNo('LR', 'lrNo', 'lrs');
    expect(store.lrs().some((l) => l.lrNo === lrNo)).toBeFalse();

    const lr = store.saveLr({
      id: '', lrNo, date: today(), branchId: 'BR1', bookingId: '', customerId: cust.id, consignorId: cust.id, consigneeId: consignee.id, from: 'Ahmedabad', to: 'Bengaluru', pickupAddress: 'a', deliveryAddress: 'b',
      freightTerms: 'To Be Billed', deliveryType: 'Door Delivery', riskType: "Owner's Risk", items: [{ description: 'Polymer Granules', packing: 'Bag', packages: 100, actualKg: 5000, chargedKg: 5000 }],
      invoiceNo: 'X1', invoiceDate: today(), invoiceValue: 400000, ewayBill: '271000000001', ewayExpiry: addDays(today(), 8), freight: 80000, loading: 1000, unloading: 1000, detention: 0, docket: 0, tripId: '', billId: '', pod: null, status: 'Booked', remarks: ''
    } as LorryReceipt);
    expect(lrTotal(lr)).toBe(82000);

    const trip = store.createTrip({ id: '', tripNo: store.nextNo('TRP', 'tripNo', 'trips'), date: today(), branchId: 'BR1', lrIds: [lr.id], vehicleMode: 'Own', vehicleId: veh.id, vehicleNo: veh.regNo, vendorId: '', driverId: drv.id, driverName: drv.name, driverPhone: drv.phone, from: 'Ahmedabad', to: 'Bengaluru', distanceKm: 1500, startKm: veh.odometer, endKm: 0, etaDate: addDays(today(), 4), hireAmount: 0, advances: [{ date: today(), amount: 15000, mode: 'UPI', remarks: '' }], expenses: [], events: [], status: 'Planned', remarks: '' } as Trip);
    expect(store.lr(lr.id)!.status).toBe('Loaded');
    expect(store.vehicle(veh.id)!.status).toBe('On Trip');
    expect(store.driver(drv.id)!.status).toBe('On Trip');

    store.setTripStatus(trip.id, 'In Transit', 'Ahmedabad', '');
    expect(store.lr(lr.id)!.status).toBe('In Transit');
    store.addExpense(trip.id, { date: today(), head: 'Driver Bhatta', amount: 2500, paidBy: 'Driver', remarks: '' });
    store.addExpense(trip.id, { date: today(), head: 'Toll / FASTag', amount: 8000, paidBy: 'Company', remarks: '' });
    store.setTripStatus(trip.id, 'Delivered', 'Bengaluru', '', veh.odometer + 1500);
    expect(store.vehicle(veh.id)!.status).toBe('Available');
    expect(store.vehicle(veh.id)!.odometer).toBe(veh.odometer + 1500);

    const money = store.tripMoney(store.trip(trip.id)!);
    expect(money.profit).toBe(82000 - 10500);
    expect(money.driverBalance).withContext('advance less what the driver paid himself').toBe(12500);

    expect(store.billableLrs(cust.id).some((l) => l.id === lr.id)).withContext('no billing before POD').toBeFalse();
    store.recordPod(lr.id, { date: today(), receivedBy: 'Store keeper', condition: 'OK', shortagePkgs: 0, claimAmount: 0, fileName: '', remarks: '' });
    const inv = store.createInvoice(cust.id, [lr.id], today(), '')!;
    expect(inv.igst).toBe(14760);
    expect(inv.total).toBe(96760);
    expect(store.lr(lr.id)!.status).toBe('Billed');
    expect(store.createInvoice(cust.id, [lr.id], today(), '')).withContext('an LR is billed only once').toBeNull();

    const before = store.outstanding();
    store.saveReceipt({ id: '', receiptNo: '', date: today(), customerId: cust.id, mode: 'NEFT', refNo: 'UTR1', allocations: [{ invoiceId: inv.id, amount: 95120, tds: 1640 }], remarks: '' });
    expect(store.invoiceState(store.invoice(inv.id)!).status).toBe('Paid');
    expect(store.outstanding()).toBeCloseTo(before - 96760, 2);
    expect(store.cancelInvoice(inv.id)).withContext('paid invoice cannot be cancelled').toContain('receipt');

    store.settleTrip({ id: '', settlementNo: '', date: today(), tripId: trip.id, driverId: drv.id, advance: 15000, expenses: 2500, balance: 12500, mode: 'Cash', remarks: '' });
    expect(store.trip(trip.id)!.status).toBe('Settled');
  });

  it('releases LRs when an unpaid invoice is cancelled', () => {
    const lr = store.lrs().find((l) => l.status === 'POD Received')!;
    const inv = store.createInvoice(lr.customerId, [lr.id], today(), '')!;
    expect(store.cancelInvoice(inv.id)).toBeNull();
    expect(store.lr(lr.id)).toEqual(jasmine.objectContaining({ status: 'POD Received', billId: '' }));
    expect(store.invoiceState(store.invoice(inv.id)!).status).toBe('Cancelled');
  });

  it('pays a market vehicle balance and closes the trip', () => {
    const trip = store.trips().find((t) => t.vehicleMode === 'Market' && t.status === 'Delivered')!;
    const due = store.tripMoney(trip).hireBalance;
    expect(due).toBeGreaterThan(0);
    store.saveVendorPayment({ id: '', paymentNo: '', date: today(), vendorId: trip.vendorId, tripId: trip.id, amount: due - 500, tds: 500, mode: 'NEFT', refNo: 'N1' });
    expect(store.tripMoney(store.trip(trip.id)!).hireBalance).toBe(0);
    expect(store.trip(trip.id)!.status).toBe('Settled');
  });

  it('frees vehicle, driver and LRs when a planned trip is cancelled', () => {
    const trip = store.trips().find((t) => t.status === 'Planned' && t.vehicleMode === 'Own')!;
    store.setTripStatus(trip.id, 'Cancelled', trip.from, '');
    expect(store.vehicle(trip.vehicleId)!.status).toBe('Available');
    expect(store.lr(trip.lrIds[0])).toEqual(jasmine.objectContaining({ status: 'Booked', tripId: '' }));
  });

  it('protects masters that are in use and numbers documents per financial year', () => {
    expect(store.usage('customers', store.lrs()[0].customerId)).toContain('Used in');
    expect(store.usage('materials', 'x')).toBeNull();
    expect(store.nextNo('LR', 'lrNo', 'lrs', '2031-05-01')).toBe('LR/31-32/0001');
    expect(findRate(store.rates(), store.rates()[0].customerId, store.rates()[0].from, store.rates()[0].to, store.rates()[0].vehicleType, today())).toBeTruthy();
  });

  it('raises alerts for expired documents and overdue invoices', () => {
    expect(store.alerts().some((a) => a.severity === 'danger' && a.title.includes('expired'))).toBeTrue();
    expect(store.alerts().some((a) => a.title.includes('overdue'))).toBeTrue();
    const n = store.unreadAlerts();
    store.markAlertRead(store.alerts()[0].id);
    expect(store.unreadAlerts()).toBe(n - 1);
  });
});
