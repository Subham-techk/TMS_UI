import type { ErpData, FreightInvoice, FuelLog, LorryReceipt, RateContract, Trip } from './erp.models';
import { round2, sum, today } from './erp.util';

/** Pure business rules shared by the store, the seed data and the reports. */

export const OPENING = 'OPENING';

export const lrTotal = (l: LorryReceipt): number =>
  round2((+l.freight || 0) + (+l.loading || 0) + (+l.unloading || 0) + (+l.detention || 0) + (+l.docket || 0));
export const lrPackages = (l: LorryReceipt): number => sum(l.items, (i) => i.packages);
export const lrChargedKg = (l: LorryReceipt): number => sum(l.items, (i) => i.chargedKg);

export interface TripMoney {
  freight: number;
  advance: number;
  expenses: number;
  fuel: number;
  hire: number;
  cost: number;
  profit: number;
  /** Expenses and fuel the driver paid out of the advance. */
  driverSpent: number;
  /** Advance minus driver spend. Positive means the driver returns cash. */
  driverBalance: number;
  /** Hire still payable to the market vehicle owner. */
  hireBalance: number;
}

export function tripMoney(t: Trip, d: Pick<ErpData, 'lrs' | 'fuel' | 'vendorPayments'>): TripMoney {
  const ids = new Set(t.lrIds);
  const freight = round2(sum(d.lrs.filter((l) => ids.has(l.id)), lrTotal));
  const fuelLogs: FuelLog[] = d.fuel.filter((f) => f.tripId === t.id);
  const advance = round2(sum(t.advances, (a) => a.amount));
  const expenses = round2(sum(t.expenses, (e) => e.amount));
  const fuel = round2(sum(fuelLogs, (f) => f.amount));
  const hire = t.vehicleMode === 'Market' ? +t.hireAmount || 0 : 0;
  const cost = round2(expenses + fuel + hire);
  const driverSpent = round2(
    sum(t.expenses.filter((e) => e.paidBy === 'Driver'), (e) => e.amount) +
      sum(fuelLogs.filter((f) => f.paidBy === 'Driver Cash'), (f) => f.amount)
  );
  const paid = sum(d.vendorPayments.filter((p) => p.tripId === t.id), (p) => p.amount + p.tds);
  return {
    freight, advance, expenses, fuel, hire, cost, driverSpent,
    profit: round2(freight - cost),
    driverBalance: round2(advance - driverSpent),
    hireBalance: t.vehicleMode === 'Market' ? round2(hire - advance - paid) : 0
  };
}

export type InvoiceStatus = 'Paid' | 'Partial' | 'Unpaid' | 'Overdue' | 'Cancelled';
export interface InvoiceState { received: number; balance: number; status: InvoiceStatus; }

export function invoiceState(inv: FreightInvoice, receipts: ErpData['receipts']): InvoiceState {
  const received = round2(sum(receipts.flatMap((r) => r.allocations).filter((a) => a.invoiceId === inv.id), (a) => a.amount + a.tds));
  if (inv.cancelled) return { received, balance: 0, status: 'Cancelled' };
  const balance = round2(inv.total - received);
  if (balance <= 0.5) return { received, balance: 0, status: 'Paid' };
  if (inv.dueDate < today()) return { received, balance, status: 'Overdue' };
  return { received, balance, status: received > 0 ? 'Partial' : 'Unpaid' };
}

/** Picks the contract that covers this lane and vehicle on the given date. */
export function findRate(rates: RateContract[], customerId: string, from: string, to: string, vehicleType: string, date: string): RateContract | undefined {
  return rates.find(
    (r) => r.status === 'Active' && r.customerId === customerId && r.from === from && r.to === to &&
      r.vehicleType === vehicleType && r.validFrom <= date && r.validTo >= date
  );
}

export interface CashEntry { id: string; date: string; ref: string; type: 'In' | 'Out'; head: string; party: string; mode: string; amount: number; source: string; }

/** Every rupee that moved, collected from receipts, trips, fuel, workshop and vouchers. */
export function cashEntries(d: ErpData): CashEntry[] {
  const out: CashEntry[] = [];
  const cust = new Map(d.customers.map((c) => [c.id, c.name]));
  const vend = new Map(d.vendors.map((v) => [v.id, v.name]));
  const veh = new Map(d.vehicles.map((v) => [v.id, v.regNo]));
  const drv = new Map(d.drivers.map((v) => [v.id, v.name]));
  for (const r of d.receipts) {
    out.push({ id: r.id, date: r.date, ref: r.receiptNo, type: 'In', head: 'Freight Receipt', party: cust.get(r.customerId) ?? '—', mode: r.mode, amount: round2(sum(r.allocations, (a) => a.amount)), source: 'Receipt' });
  }
  for (const t of d.trips) {
    const who = t.vehicleMode === 'Market' ? vend.get(t.vendorId) ?? t.vehicleNo : t.driverName;
    t.advances.forEach((a, i) => out.push({ id: `${t.id}-a${i}`, date: a.date, ref: t.tripNo, type: 'Out', head: t.vehicleMode === 'Market' ? 'Lorry Hire Advance' : 'Driver Advance', party: who, mode: a.mode, amount: a.amount, source: 'Trip' }));
    t.expenses.forEach((e, i) => {
      if (e.paidBy === 'Company') out.push({ id: `${t.id}-e${i}`, date: e.date, ref: t.tripNo, type: 'Out', head: e.head, party: who, mode: 'Company', amount: e.amount, source: 'Trip' });
    });
  }
  for (const s of d.settlements) {
    if (s.balance !== 0) out.push({ id: s.id, date: s.date, ref: s.settlementNo, type: s.balance > 0 ? 'In' : 'Out', head: 'Driver Settlement', party: drv.get(s.driverId) ?? '—', mode: s.mode, amount: Math.abs(s.balance), source: 'Settlement' });
  }
  for (const p of d.vendorPayments) out.push({ id: p.id, date: p.date, ref: p.paymentNo, type: 'Out', head: 'Lorry Hire Balance', party: vend.get(p.vendorId) ?? '—', mode: p.mode, amount: p.amount, source: 'Vendor Payment' });
  for (const f of d.fuel) {
    if (f.paidBy !== 'Driver Cash') out.push({ id: f.id, date: f.date, ref: f.slipNo, type: 'Out', head: 'Diesel', party: `${veh.get(f.vehicleId) ?? ''} · ${f.pump}`, mode: f.paidBy, amount: f.amount, source: 'Fuel' });
  }
  for (const m of d.maintenance) {
    if (m.status === 'Completed') out.push({ id: m.id, date: m.completedOn || m.date, ref: m.jobNo, type: 'Out', head: 'Maintenance', party: `${veh.get(m.vehicleId) ?? ''} · ${m.workshop}`, mode: 'Company', amount: round2(+m.partsCost + +m.labourCost), source: 'Workshop' });
  }
  for (const v of d.vouchers) out.push({ id: v.id, date: v.date, ref: v.voucherNo, type: v.type === 'Income' ? 'In' : 'Out', head: v.head, party: v.party || '—', mode: v.mode, amount: v.amount, source: 'Voucher' });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export interface MonthPnl { key: string; label: string; revenue: number; cost: number; trips: number; }

/** Freight booked against all running and office costs, for the last `count` months. */
export function monthlyPnl(d: ErpData, count = 6): MonthPnl[] {
  const now = new Date();
  const months: MonthPnl[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`, label: m.toLocaleDateString('en-IN', { month: 'short' }), revenue: 0, cost: 0, trips: 0 });
  }
  const at = (date: string) => months.find((m) => date.startsWith(m.key));
  const cost = (date: string, amount: number) => { const m = at(date); if (m) m.cost += +amount || 0; };
  for (const l of d.lrs) { const m = at(l.date); if (m && l.status !== 'Cancelled') m.revenue += lrTotal(l); }
  for (const t of d.trips) {
    if (t.status === 'Cancelled') continue;
    const m = at(t.date);
    if (m) m.trips++;
    if (t.vehicleMode === 'Market') cost(t.date, t.hireAmount);
    t.expenses.forEach((e) => cost(e.date, e.amount));
  }
  d.fuel.forEach((f) => cost(f.date, f.amount));
  d.maintenance.forEach((j) => { if (j.status === 'Completed') cost(j.completedOn || j.date, +j.partsCost + +j.labourCost); });
  d.vouchers.forEach((v) => { const m = at(v.date); if (m) { if (v.type === 'Income') m.revenue += v.amount; else m.cost += v.amount; } });
  return months.map((m) => ({ ...m, revenue: Math.round(m.revenue), cost: Math.round(m.cost) }));
}
