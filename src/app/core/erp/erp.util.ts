import type { GstMechanism, RateBasis } from './erp.models';

/** GST state codes: the first two digits of a GSTIN. */
export const STATE_CODES: Record<string, string> = {
  'Jammu and Kashmir': '01', 'Himachal Pradesh': '02', Punjab: '03', Chandigarh: '04', Uttarakhand: '05',
  Haryana: '06', Delhi: '07', Rajasthan: '08', 'Uttar Pradesh': '09', Bihar: '10', Sikkim: '11',
  'Arunachal Pradesh': '12', Nagaland: '13', Manipur: '14', Mizoram: '15', Tripura: '16', Meghalaya: '17',
  Assam: '18', 'West Bengal': '19', Jharkhand: '20', Odisha: '21', Chhattisgarh: '22', 'Madhya Pradesh': '23',
  Gujarat: '24', 'Dadra and Nagar Haveli and Daman and Diu': '26', Maharashtra: '27', Karnataka: '29', Goa: '30',
  Lakshadweep: '31', Kerala: '32', 'Tamil Nadu': '33', Puducherry: '34', 'Andaman and Nicobar Islands': '35',
  Telangana: '36', 'Andhra Pradesh': '37', Ladakh: '38'
};
export const STATES = Object.keys(STATE_CODES).sort();

export const PATTERNS = {
  gstin: /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  pan: /^[A-Z]{5}\d{4}[A-Z]$/,
  tan: /^[A-Z]{4}\d{5}[A-Z]$/,
  mobile: /^[6-9]\d{9}$/,
  pincode: /^[1-9]\d{5}$/,
  ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  regNo: /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/,
  eway: /^\d{12}$/,
  last4: /^\d{4}$/
};

/** Returns a message when the GSTIN does not agree with the state or PAN, otherwise null. */
export function gstinMismatch(gstin: string, state: string, pan: string): string | null {
  if (!gstin) return null;
  const code = STATE_CODES[state];
  if (code && gstin.slice(0, 2) !== code) return `GSTIN should start with ${code} for ${state}.`;
  if (pan && gstin.slice(2, 12) !== pan) return 'PAN does not match characters 3 to 12 of the GSTIN.';
  return null;
}

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
export const sum = <T>(list: readonly T[], fn: (x: T) => number): number => list.reduce((s, x) => s + (Number(fn(x)) || 0), 0);

export function inr(n: number | null | undefined): string {
  const v = Number(n) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2
  }).format(v);
}

/** Compact lakh / crore form for KPI tiles and axes. */
export function inrShort(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(2)} L`;
  if (a >= 1e3) return `${sign}₹${(a / 1e3).toFixed(1)}K`;
  return `${sign}₹${Math.round(a)}`;
}

export function num(n: number | null | undefined): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(n) || 0);
}

export function iso(d: Date): string {
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export const today = (): string => iso(new Date());

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return iso(d);
}

/** Whole days from today to the given date; negative when it has passed. */
export function daysTo(date: string): number {
  return Math.round((new Date(`${date}T00:00:00`).getTime() - new Date(`${today()}T00:00:00`).getTime()) / 86400000);
}

export function fmtDate(date: string | null | undefined): string {
  if (!date) return '—';
  const d = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtDateTime(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Indian financial year label (April to March), e.g. `26-27`. */
export function finYear(date: string): string {
  const [y, m] = date.split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
}

export function gstPctOf(m: GstMechanism): number {
  return m === 'Exempt' ? 0 : m === 'Forward 18%' ? 18 : 5;
}

export interface TaxSplit { pct: number; cgst: number; sgst: number; igst: number; tax: number; total: number; interState: boolean; }

/** Under RCM the customer pays the tax directly, so it is shown but not added to the invoice total. */
export function computeGst(taxable: number, mechanism: GstMechanism, companyState: string, customerState: string): TaxSplit {
  const pct = gstPctOf(mechanism);
  const interState = companyState !== customerState;
  const igst = interState ? round2((taxable * pct) / 100) : 0;
  const half = interState ? 0 : round2((taxable * pct) / 200);
  const tax = round2(igst + half * 2);
  const total = mechanism.startsWith('Forward') ? round2(taxable + tax) : round2(taxable);
  return { pct, cgst: half, sgst: half, igst, tax, total, interState };
}

export function computeFreight(basis: RateBasis, rate: number, weightTon: number, distanceKm: number, minWeightTon = 0): number {
  if (basis === 'Per Ton') return round2(rate * Math.max(weightTon, minWeightTon));
  if (basis === 'Per Km') return round2(rate * distanceKm);
  return round2(rate);
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function words(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} Hundred ${words(n % 100)}`.trim();
  if (n < 100000) return `${words(Math.floor(n / 1000))} Thousand ${words(n % 1000)}`.trim();
  if (n < 10000000) return `${words(Math.floor(n / 100000))} Lakh ${words(n % 100000)}`.trim();
  return `${words(Math.floor(n / 10000000))} Crore ${words(n % 10000000)}`.trim();
}
export function amountInWords(n: number): string {
  const paiseTotal = Math.round(n * 100);
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  return `Rupees ${rupees ? words(rupees) : 'Zero'}${paise ? ` and ${words(paise)} Paise` : ''} Only`;
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function exportCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]): void {
  const cell = (c: string | number | null | undefined) => {
    let s = String(c ?? '');
    // Stop spreadsheet apps from running a cell that starts like a formula.
    if (typeof c === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers, ...rows].map((r) => r.map(cell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
