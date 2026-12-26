import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { addDays, today } from '../../core/erp/erp.util';
import { API_TEST_PROVIDERS, signInWithSampleData } from '../../core/erp/erp.testing';
import { CrudPageComponent } from '../../shared/components/crud-page/crud-page.component';
import { BOOKINGS, CUSTOMERS, VEHICLES } from './crud.configs';
import { InvoicesComponent } from './invoices.component';
import { LrComponent } from './lr.component';
import { TripsComponent } from './trips.component';

/* eslint-disable @typescript-eslint/no-explicit-any */
describe('ERP screens', () => {
  let store: ErpStore;
  const route = { snapshot: { data: {} as Record<string, unknown>, queryParamMap: new Map<string, string>() } };

  function crud(config: unknown) {
    route.snapshot.data = { config };
    const f = TestBed.createComponent(CrudPageComponent);
    f.detectChanges();
    return { f, c: f.componentInstance as any };
  }

  beforeEach(() => {
    sessionStorage.clear();
    route.snapshot = { data: {}, queryParamMap: new Map() };
    TestBed.configureTestingModule({ providers: [...API_TEST_PROVIDERS, provideRouter([]), { provide: ActivatedRoute, useValue: route }] });
    store = signInWithSampleData();
  });

  it('customer form rejects a GSTIN that does not match the state and saves a correct one', () => {
    const { f, c } = crud(CUSTOMERS);
    const count = store.customers().length;
    c.openCreate();
    f.detectChanges();
    c.form.patchValue({ name: 'Test Traders', address: '12 Market Road', city: 'Surat', state: 'Gujarat', pincode: '395003', gstin: '27AAECT1234F1Z5', pan: 'AAECT1234F' });
    c.arr('contacts').at(0).patchValue({ name: 'Ravi', phone: '9812345678' });
    c.submit();
    expect(c.formError()).toContain('24');
    expect(store.customers().length).toBe(count);
    c.form.patchValue({ gstin: '24AAECT1234F1Z5' });
    c.submit();
    expect(c.formError()).toBeNull();
    expect(store.customers().length).toBe(count + 1);
    expect(store.customers()[0].contacts[0].name).toBe('Ravi');
  });

  it('customer form shows which fields are wrong', () => {
    const { f, c } = crud(CUSTOMERS);
    c.openCreate();
    c.form.patchValue({ pincode: '12' });
    c.submit();
    f.detectChanges();
    expect(c.formError()).toContain('highlighted');
    expect(document.body.textContent).toContain('Company Name is required.');
  });

  it('booking picks the contract rate and blocks a customer on hold', async () => {
    const { c } = crud(BOOKINGS);
    const rate = store.rates()[0];
    const consignee = store.customers().find((x) => x.partyType === 'Consignee')!;
    c.openCreate();
    c.form.patchValue({ customerId: rate.customerId, consigneeId: consignee.id, from: rate.from, to: rate.to, vehicleType: rate.vehicleType, material: 'Auto Components', weightTon: 12 });
    await Promise.resolve();
    await Promise.resolve();
    expect(c.form.value.rate).toBe(rate.rate);
    expect(c.form.value.freight).toBe(rate.rate);
    expect(c.form.value.consignorId).toBe(rate.customerId);
    expect(c.form.value.deliveryAddress).toContain(consignee.city);
    store.save('customers', { ...store.customer(rate.customerId)!, status: 'On Hold' });
    c.submit();
    expect(c.formError()).toContain('on hold');
  });

  it('vehicle master refuses a duplicate registration number and a delete of a used vehicle', () => {
    const { c } = crud(VEHICLES);
    const used = store.trips().find((t) => t.vehicleId)!.vehicleId;
    c.openCreate();
    c.form.patchValue({ regNo: store.vehicle(used)!.regNo, make: 'Tata', capacityTon: 9, insuranceExpiry: addDays(today(), 90), fitnessExpiry: addDays(today(), 90), permitExpiry: addDays(today(), 90) });
    c.submit();
    expect(c.formError()).toContain('already registered');
    c.askDelete(store.vehicle(used));
    expect(c.deleteTarget()).toBeNull();
  });

  it('LR needs an e-way bill above Rs 50,000 and is created from a booking', () => {
    const booking = store.bookings().find((b) => b.status === 'Confirmed')!;
    route.snapshot.queryParamMap = new Map([['booking', booking.id]]);
    const f = TestBed.createComponent(LrComponent);
    const c = f.componentInstance as any;
    f.detectChanges();
    expect(c.drawerOpen()).toBeTrue();
    expect(c.form.value.consigneeId).toBe(booking.consigneeId);
    c.form.patchValue({ invoiceNo: 'SI-1', invoiceValue: 250000 });
    c.submit();
    expect(c.formError()).toContain('E-way bill');
    c.form.patchValue({ ewayBill: '271234567890', ewayExpiry: addDays(today(), 5) });
    c.submit();
    expect(c.formError()).toBeNull();
    expect(store.booking(booking.id)!.status).toBe('LR Created');
    expect(c.printing().lrNo).toContain('LR/');
  });

  it('dispatch blocks an overloaded vehicle and one with expired insurance', () => {
    const f = TestBed.createComponent(TripsComponent);
    const c = f.componentInstance as any;
    f.detectChanges();
    const lr = store.lrs().find((l) => l.status === 'Booked')!;
    const drv = store.drivers().find((d) => d.status === 'Available' && d.licenceExpiry > today())!;
    c.openCreate();
    c.toggleLr(lr.id);
    const small = store.vehicles().find((v) => v.status === 'Available' && v.capacityTon < 3)!;
    store.save('vehicles', { ...small, insuranceExpiry: addDays(today(), 60), fitnessExpiry: addDays(today(), 60), permitExpiry: addDays(today(), 60) });
    c.form.patchValue({ vehicleId: small.id, driverId: drv.id });
    c.submit();
    expect(c.formError()).toContain('carries only');
    const expired = store.vehicles().find((v) => v.status === 'Available' && v.insuranceExpiry < today())!;
    c.form.patchValue({ vehicleId: expired.id });
    c.submit();
    expect(c.formError()).toContain('Insurance expired');
    expect(store.lr(lr.id)!.status).toBe('Booked');
  });

  it('invoice screen totals the ticked LRs with the right tax', () => {
    const f = TestBed.createComponent(InvoicesComponent);
    const c = f.componentInstance as any;
    f.detectChanges();
    c.openCreate();
    const option = c.customerOptions()[0];
    c.chooseCustomer(option.value);
    f.detectChanges();
    expect(c.picked().length).toBe(c.billable().length);
    const cust = store.customer(option.value)!;
    const expected = cust.gstMechanism.startsWith('Forward') ? c.taxable() * 1.18 : c.taxable();
    expect(c.tax().total).toBeCloseTo(expected, 1);
    c.toggleAll(false);
    c.save();
    expect(c.error()).toContain('at least one LR');
  });
});
