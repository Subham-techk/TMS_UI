import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService, apiError } from '../api/api.service';
import { COLLECTIONS, RESOURCE } from '../config/api.config';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { InvoiceState, TripMoney, cashEntries, invoiceState, lrTotal, monthlyPnl, tripMoney } from './erp.calc';
import {
  Booking, CollectionKey, CompanyProfile, ErpData, FreightInvoice, LorryReceipt, Pod, Quotation, Receipt, RecordOf, Settlement,
  Trip, TripAdvance, TripEvent, TripExpense, TripStatus, VendorPayment
} from './erp.models';
import { BLANK_COMPANY, emptyData } from './erp.seed';
import { computeGst, daysTo, finYear, fmtDate, round2, sum, today, uid } from './erp.util';

/** One write waiting to be sent to the API. */
interface WriteOp { method: 'POST' | 'PUT' | 'DELETE'; path: string; body?: unknown; }
export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface Alert { id: string; severity: 'danger' | 'warning' | 'info'; title: string; message: string; route: string; days: number; read: boolean; }
export interface DocExpiry { id: string; owner: string; ownerType: 'Vehicle' | 'Driver' | 'Customer' | 'Contract'; document: string; expiry: string; days: number; route: string; }

/**
 * Single source of truth for the signed-in company's ERP data.
 *
 * Nothing is stored in the browser. After sign-in every collection is read from the API into memory,
 * and each change made on a screen is sent back to the API as POST (new), PUT (changed) or DELETE (removed)
 * on the matching resource. If the server refuses a write, the data is read again so the screen shows what
 * the server really holds. The API contract is described in docs/API.md.
 */
@Injectable({ providedIn: 'root' })
export class ErpStore {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly data = signal<ErpData>(emptyData(BLANK_COMPANY));
  /** Where the first read of the company's data stands. Screens render only when it is `ready`. */
  readonly status = signal<LoadStatus>('idle');
  readonly loadError = signal<string | null>(null);
  /** Number of writes not yet confirmed by the server. */
  readonly pendingWrites = signal(0);

  private loading: Promise<boolean> | null = null;
  private base: ErpData | null = null;
  private queue: WriteOp[] = [];
  private draining = false;
  private epoch = 0;
  private userId = this.auth.currentUser()?.id ?? null;

  readonly company = computed(() => this.data().company);
  readonly customers = computed(() => this.data().customers);
  readonly vendors = computed(() => this.data().vendors);
  readonly vehicles = computed(() => this.data().vehicles);
  readonly drivers = computed(() => this.data().drivers);
  readonly routes = computed(() => this.data().routes);
  readonly materials = computed(() => this.data().materials);
  readonly rates = computed(() => this.data().rates);
  readonly branches = computed(() => this.data().branches);
  readonly bookings = computed(() => this.data().bookings);
  readonly lrs = computed(() => this.data().lrs);
  readonly trips = computed(() => this.data().trips);
  readonly invoices = computed(() => this.data().invoices);
  readonly receipts = computed(() => this.data().receipts);

  readonly cities = computed(() => [...new Set(this.routes().flatMap((r) => [r.from, r.to]))].sort());
  readonly transporters = computed(() => this.vendors().filter((v) => v.vendorType === 'Market Transporter'));

  private readonly maps = computed(() => {
    const d = this.data();
    const by = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
    return { customers: by(d.customers), vendors: by(d.vendors), vehicles: by(d.vehicles), drivers: by(d.drivers), branches: by(d.branches), lrs: by(d.lrs), trips: by(d.trips), invoices: by(d.invoices), bookings: by(d.bookings) };
  });

  constructor() {
    // A different user (or sign-out) must never see the previous company's data.
    effect(() => {
      const id = this.auth.currentUser()?.id ?? null;
      untracked(() => {
        if (id === this.userId) return;
        this.userId = id;
        this.reset();
      });
    });
  }

  // ---------- Server sync ----------
  /** Reads the company's data once per sign-in. Resolves to false when the server could not be read. */
  ensureLoaded(): Promise<boolean> {
    if (this.status() === 'ready') return Promise.resolve(true);
    return (this.loading ??= this.load());
  }

  /** Reads everything again from the server, e.g. from the Retry button. */
  reload(): Promise<boolean> {
    this.loading = null;
    this.status.set('idle');
    return this.ensureLoaded();
  }

  /** Puts a ready-made data set in memory without calling the API. Used by tests. */
  hydrate(data: ErpData): void {
    this.epoch++;
    this.queue = [];
    this.base = null;
    this.setData(data);
    this.status.set('ready');
  }

  private setData(d: ErpData): void {
    this.data.set(d);
    this.auth.roles.set(d.roles);
  }

  private reset(): void {
    this.epoch++;
    this.queue = [];
    this.base = null;
    this.loading = null;
    this.pendingWrites.set(0);
    this.setData(emptyData(BLANK_COMPANY));
    this.status.set('idle');
    this.loadError.set(null);
  }

  private async load(): Promise<boolean> {
    const epoch = this.epoch;
    this.status.set('loading');
    this.loadError.set(null);
    // A role that may not read a resource gets 403 for it; that list simply stays empty for this user.
    const list = <T>(path: string) => this.api.get<T[]>(path).then((rows) => (Array.isArray(rows) ? rows : []), (e: unknown) => {
      if (e instanceof HttpErrorResponse && e.status === 403) return [] as T[];
      throw e;
    });
    try {
      const [company, readAlerts, ...lists] = await Promise.all([
        this.api.get<CompanyProfile>('company'),
        list<string>('alerts/read'),
        ...COLLECTIONS.map((k) => list<unknown>(RESOURCE[k]))
      ]);
      if (epoch !== this.epoch) return false;
      const next: ErpData = { ...emptyData({ ...BLANK_COMPANY, ...company }), readAlerts };
      COLLECTIONS.forEach((k, i) => ((next as unknown as Record<string, unknown>)[k] = lists[i]));
      this.base = null;
      this.setData(next);
      this.status.set('ready');
      return true;
    } catch (e) {
      if (epoch !== this.epoch) return false;
      this.loadError.set(apiError(e));
      this.status.set('error');
      this.loading = null;
      return false;
    }
  }

  /**
   * Applies a change in memory and schedules it for the server. All changes made by one user action
   * (one click) are compared with the data before the action and sent together, in order.
   */
  private mutate(change: (d: ErpData) => ErpData): void {
    const before = this.data();
    const after = change(before);
    if (after === before) return;
    if (!this.base) {
      this.base = before;
      const epoch = this.epoch;
      queueMicrotask(() => { if (epoch === this.epoch) this.flush(); });
    }
    this.setData(after);
  }

  private flush(): void {
    const before = this.base;
    this.base = null;
    if (!before) return;
    const ops = this.diff(before, this.data());
    if (!ops.length) return;
    this.queue.push(...ops);
    this.pendingWrites.set(this.queue.length);
    void this.drain();
  }

  /** Works out which rows were added, changed or removed between two snapshots. */
  private diff(before: ErpData, after: ErpData): WriteOp[] {
    const creates: WriteOp[] = [], updates: WriteOp[] = [], deletes: WriteOp[] = [];
    if (after.company !== before.company) updates.push({ method: 'PUT', path: 'company', body: after.company });
    for (const key of COLLECTIONS) {
      const was = before[key] as { id: string }[], now = after[key] as { id: string }[];
      if (was === now) continue;
      const old = new Map(was.map((r) => [r.id, r]));
      const path = RESOURCE[key];
      for (const row of now) {
        const prev = old.get(row.id);
        if (!prev) creates.push({ method: 'POST', path, body: row });
        else if (prev !== row) updates.push({ method: 'PUT', path: `${path}/${encodeURIComponent(row.id)}`, body: row });
        old.delete(row.id);
      }
      // Children are removed before the masters they point to.
      for (const id of old.keys()) deletes.unshift({ method: 'DELETE', path: `${path}/${encodeURIComponent(id)}` });
    }
    if (after.readAlerts !== before.readAlerts) updates.push({ method: 'PUT', path: 'alerts/read', body: after.readAlerts });
    return [...creates, ...updates, ...deletes];
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    const epoch = this.epoch;
    try {
      while (this.queue.length && epoch === this.epoch) {
        const op = this.queue[0];
        if (op.method === 'POST') await this.api.post(op.path, op.body);
        else if (op.method === 'PUT') await this.api.put(op.path, op.body);
        else await this.api.delete(op.path);
        if (epoch !== this.epoch) break;
        this.queue.shift();
        this.pendingWrites.set(this.queue.length);
      }
    } catch (e) {
      if (epoch === this.epoch) {
        // The server did not accept the change: drop what is still waiting and show the server's data again.
        this.queue = [];
        this.pendingWrites.set(0);
        this.toast.error('Could not save to the server', `${apiError(e)} The screen has been refreshed from the server.`);
        if (this.auth.isAuthenticated()) void this.reload();
      }
    } finally {
      this.draining = false;
    }
  }

  // ---------- Lookups ----------
  customer(id: string) { return this.maps().customers.get(id); }
  vendor(id: string) { return this.maps().vendors.get(id); }
  vehicle(id: string) { return this.maps().vehicles.get(id); }
  driver(id: string) { return this.maps().drivers.get(id); }
  lr(id: string) { return this.maps().lrs.get(id); }
  trip(id: string) { return this.maps().trips.get(id); }
  invoice(id: string) { return this.maps().invoices.get(id); }
  booking(id: string) { return this.maps().bookings.get(id); }
  customerName(id: string): string { return this.customer(id)?.name ?? '—'; }
  vendorName(id: string): string { return this.vendor(id)?.name ?? '—'; }
  vehicleNo(id: string): string { return this.vehicle(id)?.regNo ?? '—'; }
  driverName(id: string): string { return this.driver(id)?.name ?? '—'; }
  branchName(id: string): string { return this.maps().branches.get(id)?.name ?? '—'; }
  route(from: string, to: string) { return this.routes().find((r) => r.from === from && r.to === to); }

  tripMoney(t: Trip): TripMoney { return tripMoney(t, this.data()); }
  invoiceState(i: FreightInvoice): InvoiceState { return invoiceState(i, this.receipts()); }
  lrTotal = lrTotal;

  // ---------- Generic collection writes ----------
  save<K extends CollectionKey>(key: K, record: RecordOf<K>): RecordOf<K> {
    const row = { ...record, id: record.id || uid(key.slice(0, 3).toUpperCase()) };
    this.mutate((d) => {
      const list = d[key] as RecordOf<K>[];
      const exists = list.some((x) => x.id === row.id);
      return { ...d, [key]: exists ? list.map((x) => (x.id === row.id ? row : x)) : [row, ...list] };
    });
    return row;
  }

  remove(key: CollectionKey, id: string): void {
    this.mutate((d) => ({ ...d, [key]: (d[key] as { id: string }[]).filter((x) => x.id !== id) }));
  }

  private patch<K extends CollectionKey>(key: K, id: string, change: Partial<RecordOf<K>>): void {
    this.mutate((d) => ({ ...d, [key]: (d[key] as RecordOf<K>[]).map((x) => (x.id === id ? { ...x, ...change } : x)) }));
  }

  /** Next running number for a series in the financial year of `date`, e.g. `LR/26-27/0042`. */
  nextNo(prefix: string, field: string, key: CollectionKey, date = today()): string {
    const head = `${prefix}/${finYear(date)}/`;
    const max = (this.data()[key] as unknown as Record<string, unknown>[]).reduce((m, row) => {
      const v = String(row[field] ?? '');
      return v.startsWith(head) ? Math.max(m, parseInt(v.slice(head.length), 10) || 0) : m;
    }, 0);
    return head + String(max + 1).padStart(4, '0');
  }

  /** Next simple code such as `CUST-010`. */
  nextCode(prefix: string, field: string, key: CollectionKey): string {
    const max = (this.data()[key] as unknown as Record<string, unknown>[]).reduce((m, row) => Math.max(m, parseInt(String(row[field] ?? '').replace(/\D/g, ''), 10) || 0), 0);
    return `${prefix}-${String(max + 1).padStart(3, '0')}`;
  }

  /** Reason a master record cannot be deleted, or null when it is unused. */
  usage(key: CollectionKey, id: string): string | null {
    const d = this.data();
    const say = (n: number, what: string) => (n ? `Used in ${n} ${what}. Mark it Inactive instead.` : null);
    switch (key) {
      case 'customers':
        return say(d.bookings.filter((b) => [b.customerId, b.consignorId, b.consigneeId].includes(id)).length + d.lrs.filter((l) => [l.customerId, l.consignorId, l.consigneeId].includes(id)).length + d.invoices.filter((i) => i.customerId === id).length, 'bookings, LRs or invoices');
      case 'vendors': return say(d.trips.filter((t) => t.vendorId === id).length, 'trips');
      case 'vehicles': return say(d.trips.filter((t) => t.vehicleId === id).length + d.fuel.filter((f) => f.vehicleId === id).length, 'trips or fuel entries');
      case 'drivers': return say(d.trips.filter((t) => t.driverId === id).length, 'trips');
      case 'branches': return say(d.bookings.filter((b) => b.branchId === id).length + d.users.filter((u) => u.branchId === id).length, 'bookings or users');
      case 'bookings': return d.lrs.some((l) => l.bookingId === id) ? 'An LR is already made against this booking. Cancel the booking instead.' : null;
      case 'roles': {
        const role = d.roles.find((r) => r.id === id);
        const n = role ? d.users.filter((u) => u.role === role.name).length : 0;
        return n ? `${n} user(s) have this role. Give them another role first.` : null;
      }
      case 'quotations': return d.bookings.some((b) => b.quotationId === id) ? 'This quotation is already converted to a booking.' : null;
      default: return null;
    }
  }

  // ---------- Company ----------
  saveCompany(company: CompanyProfile): void { this.mutate((d) => ({ ...d, company })); }

  // ---------- Sales ----------
  convertQuotation(q: Quotation): Booking {
    const route = this.route(q.from, q.to);
    const c = this.customer(q.customerId);
    const freight = q.basis === 'Per Ton' ? round2(q.rate * q.weightTon) : q.basis === 'Per Km' ? round2(q.rate * (route?.distanceKm ?? 0)) : q.rate;
    const booking = this.save('bookings', {
      id: '', bookingNo: this.nextNo('BKG', 'bookingNo', 'bookings'), date: today(), branchId: this.branches()[0]?.id ?? '', customerId: q.customerId, consignorId: q.customerId, consigneeId: '',
      from: q.from, to: q.to, pickupAddress: c?.address ?? '', deliveryAddress: '', pickupDate: today(), deliveryDate: '', vehicleType: q.vehicleType, material: q.material, packages: 0,
      weightTon: q.weightTon, basis: q.basis, rate: q.rate, freight, freightTerms: c?.freightTerms ?? 'To Be Billed', customerRef: q.quoteNo, quotationId: q.id, status: 'Confirmed', remarks: q.remarks
    });
    this.patch('quotations', q.id, { status: 'Converted' });
    return booking;
  }

  saveLr(lr: LorryReceipt): LorryReceipt {
    const saved = this.save('lrs', lr);
    if (saved.bookingId && this.booking(saved.bookingId)?.status === 'Confirmed') this.patch('bookings', saved.bookingId, { status: 'LR Created' });
    return saved;
  }

  cancelLr(id: string): void {
    const lr = this.lr(id);
    if (!lr) return;
    this.patch('lrs', id, { status: 'Cancelled' });
    if (lr.bookingId && !this.lrs().some((l) => l.bookingId === lr.bookingId && l.status !== 'Cancelled')) this.patch('bookings', lr.bookingId, { status: 'Confirmed' });
  }

  // ---------- Dispatch ----------
  private event(status: string, location: string, note: string): TripEvent {
    return { at: new Date().toISOString().slice(0, 16), status, location, note };
  }

  createTrip(trip: Trip): Trip {
    const saved = this.save('trips', { ...trip, events: [this.event('Planned', trip.from, 'Vehicle placed for loading')], status: 'Planned' as TripStatus });
    this.mutate((d) => ({
      ...d,
      lrs: d.lrs.map((l) => (saved.lrIds.includes(l.id) ? { ...l, tripId: saved.id, status: 'Loaded' as const } : l)),
      vehicles: d.vehicles.map((v) => (v.id === saved.vehicleId ? { ...v, status: 'On Trip' as const, driverId: saved.driverId || v.driverId } : v)),
      drivers: d.drivers.map((x) => (x.id === saved.driverId ? { ...x, status: 'On Trip' as const } : x))
    }));
    return saved;
  }

  /** Moves a trip forward and keeps its LRs, bookings, vehicle and driver in step. */
  setTripStatus(id: string, status: TripStatus, location: string, note: string, endKm = 0): void {
    const trip = this.trip(id);
    if (!trip) return;
    const done = status === 'Delivered' || status === 'Cancelled';
    const lrStatus = status === 'In Transit' || status === 'Reached' ? 'In Transit' : status === 'Delivered' ? 'Delivered' : status === 'Cancelled' ? 'Booked' : null;
    const bookingStatus = status === 'Delivered' ? 'Delivered' : status === 'Cancelled' ? 'LR Created' : 'Dispatched';
    this.mutate((d) => {
      const bookingIds = new Set(d.lrs.filter((l) => trip.lrIds.includes(l.id)).map((l) => l.bookingId));
      return {
        ...d,
        trips: d.trips.map((t) => (t.id === id ? { ...t, status, endKm: endKm || t.endKm, events: [...t.events, this.event(status, location, note)] } : t)),
        lrs: lrStatus ? d.lrs.map((l) => (trip.lrIds.includes(l.id) ? { ...l, status: lrStatus, tripId: status === 'Cancelled' ? '' : l.tripId } : l)) : d.lrs,
        bookings: d.bookings.map((b) => (bookingIds.has(b.id) && b.status !== 'Cancelled' ? { ...b, status: bookingStatus } : b)),
        vehicles: d.vehicles.map((v) => (v.id === trip.vehicleId ? { ...v, status: done ? ('Available' as const) : ('On Trip' as const), odometer: endKm > v.odometer ? endKm : v.odometer } : v)),
        drivers: d.drivers.map((x) => (x.id === trip.driverId ? { ...x, status: done ? ('Available' as const) : ('On Trip' as const) } : x))
      };
    });
  }

  addTripNote(id: string, location: string, note: string): void {
    const t = this.trip(id);
    if (t) this.patch('trips', id, { events: [...t.events, this.event(t.status, location, note)] });
  }
  addAdvance(id: string, a: TripAdvance): void { const t = this.trip(id); if (t) this.patch('trips', id, { advances: [...t.advances, a] }); }
  addExpense(id: string, e: TripExpense): void { const t = this.trip(id); if (t) this.patch('trips', id, { expenses: [...t.expenses, e] }); }
  removeExpense(id: string, index: number): void { const t = this.trip(id); if (t) this.patch('trips', id, { expenses: t.expenses.filter((_, i) => i !== index) }); }

  recordPod(lrId: string, pod: Pod): void { this.patch('lrs', lrId, { pod, status: 'POD Received' }); }

  // ---------- Billing ----------
  /** LRs of a customer that are delivered with POD and not yet billed. */
  billableLrs(customerId: string): LorryReceipt[] {
    return this.lrs().filter((l) => l.customerId === customerId && !l.billId && (l.status === 'POD Received' || (l.status === 'Delivered' && this.customer(customerId)?.podRequired === 'No')));
  }

  createInvoice(customerId: string, lrIds: string[], date: string, remarks: string): FreightInvoice | null {
    const c = this.customer(customerId);
    const list = this.lrs().filter((l) => lrIds.includes(l.id) && !l.billId);
    if (!c || !list.length) return null;
    const taxable = round2(sum(list, lrTotal));
    const g = computeGst(taxable, c.gstMechanism, this.company().state, c.state);
    const due = new Date(`${date}T00:00:00`);
    due.setDate(due.getDate() + (c.creditDays || 0));
    const inv = this.save('invoices', {
      id: '', invoiceNo: this.nextNo(this.company().invoicePrefix || 'INV', 'invoiceNo', 'invoices', date), date,
      dueDate: `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`, customerId, branchId: list[0].branchId,
      lines: list.map((l) => ({ lrId: l.id, lrNo: l.lrNo, date: l.date, from: l.from, to: l.to, vehicleNo: this.trip(l.tripId)?.vehicleNo ?? '', amount: lrTotal(l) })),
      taxable, gstMechanism: c.gstMechanism, gstPct: g.pct, cgst: g.cgst, sgst: g.sgst, igst: g.igst, total: g.total, remarks, cancelled: false
    });
    this.mutate((d) => ({ ...d, lrs: d.lrs.map((l) => (lrIds.includes(l.id) ? { ...l, billId: inv.id, status: 'Billed' as const } : l)) }));
    return inv;
  }

  /** Cancels an unpaid invoice and releases its LRs for billing again. */
  cancelInvoice(id: string): string | null {
    const inv = this.invoice(id);
    if (!inv) return 'Invoice not found.';
    if (this.invoiceState(inv).received > 0) return 'A receipt is already entered against this invoice. Delete the receipt first.';
    this.mutate((d) => ({
      ...d,
      invoices: d.invoices.map((i) => (i.id === id ? { ...i, cancelled: true } : i)),
      lrs: d.lrs.map((l) => (l.billId === id ? { ...l, billId: '', status: (l.pod ? 'POD Received' : 'Delivered') as LorryReceipt['status'] } : l))
    }));
    return null;
  }

  saveReceipt(r: Receipt): Receipt { return this.save('receipts', { ...r, receiptNo: r.receiptNo || this.nextNo('RCP', 'receiptNo', 'receipts', r.date) }); }
  saveVendorPayment(p: VendorPayment): VendorPayment {
    const saved = this.save('vendorPayments', { ...p, paymentNo: p.paymentNo || this.nextNo('PAY', 'paymentNo', 'vendorPayments', p.date) });
    const t = this.trip(p.tripId);
    if (t && t.status === 'Delivered' && this.tripMoney(t).hireBalance <= 0.5) this.patch('trips', t.id, { status: 'Settled' });
    return saved;
  }
  settleTrip(s: Settlement): Settlement {
    const saved = this.save('settlements', { ...s, settlementNo: s.settlementNo || this.nextNo('SET', 'settlementNo', 'settlements', s.date) });
    this.patch('trips', s.tripId, { status: 'Settled' });
    return saved;
  }

  // ---------- Derived views ----------
  readonly openInvoices = computed(() => this.invoices().map((i) => ({ invoice: i, ...this.invoiceState(i) })).filter((x) => x.balance > 0));
  readonly outstanding = computed(() => round2(sum(this.openInvoices(), (x) => x.balance)));
  readonly overdue = computed(() => round2(sum(this.openInvoices().filter((x) => x.status === 'Overdue'), (x) => x.balance)));
  readonly unbilledLrs = computed(() => this.lrs().filter((l) => !l.billId && (l.status === 'POD Received' || l.status === 'Delivered')));
  readonly podPending = computed(() => this.lrs().filter((l) => l.status === 'Delivered'));
  readonly activeTrips = computed(() => this.trips().filter((t) => t.status === 'Planned' || t.status === 'In Transit' || t.status === 'Reached'));
  readonly unsettledTrips = computed(() => this.trips().filter((t) => t.status === 'Delivered'));
  readonly cashBook = computed(() => cashEntries(this.data()));
  readonly monthly = computed(() => monthlyPnl(this.data()));

  customerOutstanding(id: string): number {
    return round2(sum(this.openInvoices().filter((x) => x.invoice.customerId === id), (x) => x.balance) + (this.customer(id)?.openingBalance ?? 0));
  }

  /** Every dated document, soonest first. */
  readonly expiries = computed<DocExpiry[]>(() => {
    const out: DocExpiry[] = [];
    const push = (id: string, owner: string, ownerType: DocExpiry['ownerType'], document: string, expiry: string, route: string) => {
      if (expiry) out.push({ id, owner, ownerType, document, expiry, days: daysTo(expiry), route });
    };
    for (const v of this.vehicles()) {
      if (v.status === 'Inactive') continue;
      push(`${v.id}-ins`, v.regNo, 'Vehicle', 'Insurance', v.insuranceExpiry, '/masters/vehicles');
      push(`${v.id}-fit`, v.regNo, 'Vehicle', 'Fitness Certificate', v.fitnessExpiry, '/masters/vehicles');
      push(`${v.id}-per`, v.regNo, 'Vehicle', v.permitType || 'Permit', v.permitExpiry, '/masters/vehicles');
      push(`${v.id}-puc`, v.regNo, 'Vehicle', 'PUC', v.pucExpiry, '/masters/vehicles');
      push(`${v.id}-tax`, v.regNo, 'Vehicle', 'Road Tax', v.roadTaxExpiry, '/masters/vehicles');
    }
    for (const x of this.drivers()) if (x.status !== 'Inactive') push(`${x.id}-dl`, x.name, 'Driver', 'Driving Licence', x.licenceExpiry, '/masters/drivers');
    for (const r of this.rates()) if (r.status === 'Active') push(`${r.id}-rc`, `${this.customerName(r.customerId)} · ${r.from} → ${r.to}`, 'Contract', 'Rate Contract', r.validTo, '/masters/rates');
    for (const c of this.customers()) c.documents.forEach((doc, i) => push(`${c.id}-d${i}`, c.name, 'Customer', doc.type, doc.expiry, '/masters/customers'));
    return out.sort((a, b) => a.days - b.days);
  });

  readonly alerts = computed<Alert[]>(() => {
    const read = new Set(this.data().readAlerts);
    const limit = this.company().alertDays || 30;
    const list: Omit<Alert, 'read'>[] = [];
    for (const e of this.expiries()) {
      if (e.days > limit) break;
      list.push({ id: `exp-${e.id}-${e.expiry}`, severity: e.days < 0 ? 'danger' : e.days <= 7 ? 'warning' : 'info', title: `${e.document} ${e.days < 0 ? 'expired' : 'expiring'} · ${e.owner}`, message: e.days < 0 ? `Expired ${-e.days} day(s) ago on ${fmtDate(e.expiry)}.` : `Valid till ${fmtDate(e.expiry)} (${e.days} day(s) left).`, route: e.route, days: e.days });
    }
    for (const x of this.openInvoices()) {
      if (x.status !== 'Overdue') continue;
      const late = -daysTo(x.invoice.dueDate);
      list.push({ id: `inv-${x.invoice.id}`, severity: late > 30 ? 'danger' : 'warning', title: `Invoice ${x.invoice.invoiceNo} overdue`, message: `${this.customerName(x.invoice.customerId)} · balance due ${late} day(s) ago.`, route: '/accounts/receipts', days: -late });
    }
    for (const l of this.lrs()) {
      if ((l.status === 'Loaded' || l.status === 'In Transit') && l.ewayExpiry && daysTo(l.ewayExpiry) <= 1) {
        const n = daysTo(l.ewayExpiry);
        list.push({ id: `eway-${l.id}`, severity: n < 0 ? 'danger' : 'warning', title: `E-way bill ${n < 0 ? 'expired' : 'expiring'} · ${l.lrNo}`, message: `${l.from} → ${l.to}. Valid till ${fmtDate(l.ewayExpiry)}. Extend it before the vehicle moves further.`, route: '/dispatch/tracking', days: n });
      }
    }
    for (const t of this.trips()) {
      if (t.status === 'In Transit' && daysTo(t.etaDate) < 0) list.push({ id: `late-${t.id}`, severity: 'warning', title: `Trip ${t.tripNo} running late`, message: `${t.vehicleNo} · ${t.from} → ${t.to}. Expected on ${fmtDate(t.etaDate)}.`, route: '/dispatch/tracking', days: daysTo(t.etaDate) });
    }
    const rank = { danger: 0, warning: 1, info: 2 };
    return list.map((a) => ({ ...a, read: read.has(a.id) })).sort((a, b) => rank[a.severity] - rank[b.severity] || a.days - b.days);
  });
  readonly unreadAlerts = computed(() => this.alerts().filter((a) => !a.read).length);
  markAlertRead(id: string): void { this.mutate((d) => (d.readAlerts.includes(id) ? d : { ...d, readAlerts: [...d.readAlerts, id] })); }
  markAllAlertsRead(): void { this.mutate((d) => ({ ...d, readAlerts: this.alerts().map((a) => a.id) })); }

}
