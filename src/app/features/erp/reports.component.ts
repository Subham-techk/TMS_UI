import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { ErpStore } from '../../core/erp/erp-store.service';
import { lrChargedKg, lrPackages, lrTotal } from '../../core/erp/erp.calc';
import { addDays, daysTo, exportCsv, fmtDate, inr, inrShort, num, round2, sum, today } from '../../core/erp/erp.util';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { BarChartComponent, BarDatum } from '../../shared/components/charts/bar-chart.component';
import { AppCellDirective, DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SearchableSelectComponent, SelectOption } from '../../shared/components/searchable-select/searchable-select.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';

type Cell = string | number;
interface Col { key: string; label: string; kind?: 'money' | 'date' | 'num' | 'code'; }
interface Report { title: string; subtitle: string; cols: Col[]; rows: Record<string, Cell>[]; stats: { label: string; value: string; icon: 'wallet' | 'trending-up' | 'truck' | 'file-text' | 'clock' | 'alert-triangle'; accent: 'blue' | 'green' | 'amber' | 'red' | 'slate' }[]; chart?: { title: string; data: BarDatum[]; label: string }; dated: boolean; total?: string[]; }

const BUCKETS = ['Not due', '0-30 days', '31-60 days', '61-90 days', 'Over 90 days'];

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [AppIconComponent, PageHeaderComponent, StatCardComponent, DataTableComponent, AppCellDirective, SearchableSelectComponent, BarChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (report(); as r) {
      <div class="page-stack">
        <app-page-header eyebrow="Reports" [title]="r.title" [subtitle]="r.subtitle">
          <button type="button" class="btn btn-secondary" (click)="export(r)" [disabled]="!r.rows.length"><app-icon name="download" [size]="16" /> Export CSV</button>
        </app-page-header>
        <section class="kpi-grid">
          @for (s of r.stats; track s.label) { <app-stat-card [label]="s.label" [value]="s.value" [icon]="s.icon" [accent]="s.accent" /> }
        </section>
        @if (r.chart; as c) {
          <div class="erp-card"><div class="erp-card-header"><div class="erp-card-title">{{ c.title }}</div></div><div class="erp-card-body"><app-bar-chart [data]="c.data" [primaryLabel]="c.label" prefix="₹" /></div></div>
        }
        <div class="erp-card">
          <div class="toolbar-card"><div class="filter-toolbar"><div class="filter-controls">
            @if (r.dated) {
              <label class="muted" style="font-size:12.5px">From <input type="date" class="filter-select" [value]="from()" (input)="from.set($any($event.target).value)" /></label>
              <label class="muted" style="font-size:12.5px">To <input type="date" class="filter-select" [value]="to()" (input)="to.set($any($event.target).value)" /></label>
            }
            @if (tab() === 'customer-ledger') {
              <div style="min-width:280px"><app-select [options]="customerOptions()" [value]="customerId()" (valueChange)="customerId.set($event)" placeholder="Select customer" /></div>
            }
            <span class="muted tabular-nums" style="font-size:12.5px">{{ r.rows.length }} row(s)</span>
          </div></div></div>
          <app-data-table [rows]="r.rows" [columns]="tableCols(r)" [pageSize]="12" emptyTitle="No data for this selection" emptySubtitle="Change the dates or filter.">
            @for (c of r.cols; track c.key) {
              <ng-template [appCell]="c.key" let-row>
                @switch (c.kind) {
                  @case ('money') { <span class="tabular-nums" [class.text-danger]="+row[c.key] < 0">{{ row[c.key] === '' ? '' : money(+row[c.key]) }}</span> }
                  @case ('date') { <span class="tabular-nums">{{ date('' + row[c.key]) }}</span> }
                  @case ('num') { <span class="tabular-nums">{{ num(+row[c.key]) }}</span> }
                  @case ('code') { <span class="mono-code">{{ row[c.key] }}</span> }
                  @default { <span>{{ row[c.key] }}</span> }
                }
              </ng-template>
            }
          </app-data-table>
          @if (r.total) { <div class="report-total tabular-nums">@for (t of r.total; track t) { <span>{{ t }}</span> }</div> }
        </div>
      </div>
    }
  `,
  styles: [`.report-total { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 24px; padding: 14px 18px; border-top: 1px solid var(--border-color); background: var(--bg-app); font-size: 13px; font-weight: 600; border-radius: 0 0 var(--radius-lg) var(--radius-lg); }`]
})
export class ReportsComponent {
  protected readonly store = inject(ErpStore);
  protected readonly tab = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('tab') ?? 'trip-profit')), { initialValue: 'trip-profit' });
  protected readonly from = signal(addDays(today(), -90));
  protected readonly to = signal(today());
  protected readonly customerId = signal('');
  protected readonly customerOptions = computed<SelectOption[]>(() => this.store.customers().map((c) => ({ value: c.id, label: c.name, sublabel: c.city })));
  protected money = inr; protected date = fmtDate; protected num = num;
  private inRange = (d: string) => d >= this.from() && d <= this.to();

  protected readonly report = computed<Report>(() => {
    const s = this.store;
    switch (this.tab()) {
      case 'outstanding': {
        const open = s.openInvoices();
        const bucket = (due: string) => { const n = -daysTo(due); return n <= 0 ? 0 : n <= 30 ? 1 : n <= 60 ? 2 : n <= 90 ? 3 : 4; };
        const rows = s.customers().map((c) => {
          const mine = open.filter((x) => x.invoice.customerId === c.id);
          const b = [0, 0, 0, 0, 0];
          mine.forEach((x) => (b[bucket(x.invoice.dueDate)] += x.balance));
          return { customer: c.name, invoices: mine.length, b0: round2(b[0]), b1: round2(b[1]), b2: round2(b[2]), b3: round2(b[3]), b4: round2(b[4]), total: round2(sum(mine, (x) => x.balance)), limit: c.creditLimit };
        }).filter((r) => r.total > 0).sort((a, b) => b.total - a.total);
        const totals = [0, 1, 2, 3, 4].map((i) => sum(rows, (r) => r[`b${i}` as 'b0']));
        return {
          title: 'Outstanding & Ageing', subtitle: 'Unpaid invoice balances by customer, grouped by how long they are past the due date.', dated: false,
          cols: [{ key: 'customer', label: 'Customer' }, { key: 'invoices', label: 'Open Invoices', kind: 'num' }, ...BUCKETS.map((l, i) => ({ key: `b${i}`, label: l, kind: 'money' as const })), { key: 'total', label: 'Total Due', kind: 'money' }, { key: 'limit', label: 'Credit Limit', kind: 'money' }],
          rows, stats: [
            { label: 'Total Outstanding', value: inrShort(s.outstanding()), icon: 'wallet', accent: 'blue' }, { label: 'Not Yet Due', value: inrShort(totals[0]), icon: 'clock', accent: 'green' },
            { label: 'Overdue', value: inrShort(s.overdue()), icon: 'alert-triangle', accent: 'red' }, { label: 'Over 60 Days', value: inrShort(totals[3] + totals[4]), icon: 'alert-triangle', accent: 'amber' }
          ],
          chart: { title: 'Outstanding by age', label: 'Amount due', data: BUCKETS.map((label, i) => ({ label, value: Math.round(totals[i]) })) },
          total: [`Total due ${inr(sum(rows, (r) => r.total))}`]
        };
      }
      case 'customer-ledger': {
        const id = this.customerId() || s.customers()[0]?.id || '';
        const c = s.customer(id);
        const entries: { date: string; ref: string; particulars: string; debit: number; credit: number }[] = [];
        if (c?.openingBalance) entries.push({ date: '', ref: 'Opening', particulars: 'Opening balance', debit: c.openingBalance, credit: 0 });
        s.invoices().filter((i) => i.customerId === id && !i.cancelled).forEach((i) => entries.push({ date: i.date, ref: i.invoiceNo, particulars: `Freight invoice · ${i.lines.length} LR`, debit: i.total, credit: 0 }));
        s.receipts().filter((r) => r.customerId === id).forEach((r) => {
          const amt = sum(r.allocations, (a) => a.amount), tds = sum(r.allocations, (a) => a.tds);
          entries.push({ date: r.date, ref: r.receiptNo, particulars: `Receipt · ${r.mode} ${r.refNo}`, debit: 0, credit: amt });
          if (tds) entries.push({ date: r.date, ref: r.receiptNo, particulars: 'TDS deducted', debit: 0, credit: tds });
        });
        entries.sort((a, b) => a.date.localeCompare(b.date));
        let bal = 0;
        const rows = entries.map((e) => { bal = round2(bal + e.debit - e.credit); return { ...e, debit: e.debit || '', credit: e.credit || '', balance: bal }; });
        return {
          title: 'Customer Ledger', subtitle: c ? `${c.name} · ${c.city} · GSTIN ${c.gstin || 'Unregistered'}` : 'Select a customer.', dated: false,
          cols: [{ key: 'date', label: 'Date', kind: 'date' }, { key: 'ref', label: 'Reference', kind: 'code' }, { key: 'particulars', label: 'Particulars' }, { key: 'debit', label: 'Debit (Billed)', kind: 'money' }, { key: 'credit', label: 'Credit (Received)', kind: 'money' }, { key: 'balance', label: 'Balance', kind: 'money' }],
          rows, stats: [
            { label: 'Total Billed', value: inrShort(sum(entries, (e) => e.debit)), icon: 'file-text', accent: 'blue' }, { label: 'Total Received', value: inrShort(sum(entries, (e) => e.credit)), icon: 'trending-up', accent: 'green' },
            { label: 'Balance Due', value: inrShort(bal), icon: 'wallet', accent: 'amber' }, { label: 'Credit Limit', value: inrShort(c?.creditLimit ?? 0), icon: 'alert-triangle', accent: 'slate' }
          ],
          total: [`Closing balance ${inr(bal)}`]
        };
      }
      case 'vehicle': {
        const trips = s.trips().filter((t) => t.vehicleMode === 'Own' && t.status !== 'Cancelled' && this.inRange(t.date));
        const fuel = s.data().fuel.filter((f) => this.inRange(f.date));
        const jobs = s.data().maintenance.filter((j) => j.status === 'Completed' && this.inRange(j.completedOn || j.date));
        const rows = s.vehicles().filter((v) => v.ownership !== 'Attached' || trips.some((t) => t.vehicleId === v.id)).map((v) => {
          const mine = trips.filter((t) => t.vehicleId === v.id);
          const m = mine.map((t) => s.tripMoney(t));
          const km = sum(mine, (t) => (t.endKm > t.startKm ? t.endKm - t.startKm : 0));
          const litres = sum(fuel.filter((f) => f.vehicleId === v.id), (f) => f.litres);
          const diesel = sum(fuel.filter((f) => f.vehicleId === v.id), (f) => f.amount);
          const repair = sum(jobs.filter((j) => j.vehicleId === v.id), (j) => +j.partsCost + +j.labourCost);
          const freight = sum(m, (x) => x.freight), tripExp = sum(m, (x) => x.expenses);
          return { vehicle: v.regNo, type: v.type, trips: mine.length, km, freight: round2(freight), diesel: round2(diesel), other: round2(tripExp), repair: round2(repair), profit: round2(freight - diesel - tripExp - repair), kmpl: km && litres ? round2(km / litres) : 0, perKm: km ? round2(freight / km) : 0 };
        }).sort((a, b) => b.profit - a.profit);
        return {
          title: 'Vehicle Performance', subtitle: 'What each own vehicle earned and cost in the period. Kilometres come from completed trips.', dated: true,
          cols: [{ key: 'vehicle', label: 'Vehicle', kind: 'code' }, { key: 'type', label: 'Type' }, { key: 'trips', label: 'Trips', kind: 'num' }, { key: 'km', label: 'Km Run', kind: 'num' }, { key: 'freight', label: 'Freight', kind: 'money' }, { key: 'diesel', label: 'Diesel', kind: 'money' }, { key: 'other', label: 'Trip Expenses', kind: 'money' }, { key: 'repair', label: 'Maintenance', kind: 'money' }, { key: 'profit', label: 'Contribution', kind: 'money' }, { key: 'kmpl', label: 'Km / Litre', kind: 'num' }, { key: 'perKm', label: 'Earning / Km', kind: 'money' }],
          rows, stats: [
            { label: 'Freight Earned', value: inrShort(sum(rows, (r) => r.freight)), icon: 'trending-up', accent: 'green' }, { label: 'Diesel Cost', value: inrShort(sum(rows, (r) => r.diesel)), icon: 'wallet', accent: 'amber' },
            { label: 'Maintenance', value: inrShort(sum(rows, (r) => r.repair)), icon: 'alert-triangle', accent: 'red' }, { label: 'Km Run', value: num(sum(rows, (r) => r.km)), icon: 'truck', accent: 'blue' }
          ],
          chart: { title: 'Contribution by vehicle', label: 'Contribution', data: rows.slice(0, 10).map((r) => ({ label: r.vehicle.slice(-4), value: Math.max(0, Math.round(r.profit)) })) }
        };
      }
      case 'lr-register': {
        const rows = s.lrs().filter((l) => this.inRange(l.date)).map((l) => ({ lrNo: l.lrNo, date: l.date, consignor: s.customerName(l.consignorId), consignee: s.customerName(l.consigneeId), lane: `${l.from} → ${l.to}`, vehicle: s.trip(l.tripId)?.vehicleNo ?? '—', pkgs: lrPackages(l), kg: lrChargedKg(l), eway: l.ewayBill || '—', amount: lrTotal(l), invoice: s.invoice(l.billId)?.invoiceNo ?? '—', status: l.status }));
        const live = rows.filter((r) => r.status !== 'Cancelled');
        return {
          title: 'LR Register', subtitle: 'Every lorry receipt in the period with its vehicle, e-way bill and invoice.', dated: true,
          cols: [{ key: 'lrNo', label: 'LR No.', kind: 'code' }, { key: 'date', label: 'Date', kind: 'date' }, { key: 'consignor', label: 'Consignor' }, { key: 'consignee', label: 'Consignee' }, { key: 'lane', label: 'Lane' }, { key: 'vehicle', label: 'Vehicle' }, { key: 'pkgs', label: 'Pkgs', kind: 'num' }, { key: 'kg', label: 'Charged Kg', kind: 'num' }, { key: 'eway', label: 'E-way Bill' }, { key: 'amount', label: 'Freight', kind: 'money' }, { key: 'invoice', label: 'Invoice' }, { key: 'status', label: 'Status' }],
          rows, stats: [
            { label: 'LRs', value: String(live.length), icon: 'file-text', accent: 'blue' }, { label: 'Freight Booked', value: inrShort(sum(live, (r) => r.amount)), icon: 'trending-up', accent: 'green' },
            { label: 'Weight Carried', value: `${num(Math.round(sum(live, (r) => r.kg) / 1000))} T`, icon: 'truck', accent: 'slate' }, { label: 'Not Yet Billed', value: String(live.filter((r) => r.invoice === '—').length), icon: 'clock', accent: 'amber' }
          ],
          total: [`Freight ${inr(sum(live, (r) => r.amount))}`]
        };
      }
      case 'gst': {
        const rows = s.invoices().filter((i) => !i.cancelled && this.inRange(i.date)).map((i) => { const c = s.customer(i.customerId); return { invoiceNo: i.invoiceNo, date: i.date, customer: c?.name ?? '—', gstin: c?.gstin || 'Unregistered', state: c?.state ?? '', mechanism: i.gstMechanism, taxable: i.taxable, cgst: i.cgst, sgst: i.sgst, igst: i.igst, total: i.total }; });
        const fwd = rows.filter((r) => r.mechanism.startsWith('Forward'));
        const rcm = rows.filter((r) => r.mechanism.startsWith('RCM'));
        const taxOf = (list: typeof rows) => sum(list, (r) => r.cgst + r.sgst + r.igst);
        return {
          title: 'GST Register', subtitle: 'Invoice-wise taxable value and tax. Forward-charge tax is your liability; RCM tax is paid by the customer.', dated: true,
          cols: [{ key: 'invoiceNo', label: 'Invoice', kind: 'code' }, { key: 'date', label: 'Date', kind: 'date' }, { key: 'customer', label: 'Customer' }, { key: 'gstin', label: 'GSTIN' }, { key: 'state', label: 'State' }, { key: 'mechanism', label: 'GST Type' }, { key: 'taxable', label: 'Taxable', kind: 'money' }, { key: 'cgst', label: 'CGST', kind: 'money' }, { key: 'sgst', label: 'SGST', kind: 'money' }, { key: 'igst', label: 'IGST', kind: 'money' }, { key: 'total', label: 'Invoice Value', kind: 'money' }],
          rows, stats: [
            { label: 'Taxable Value', value: inrShort(sum(rows, (r) => r.taxable)), icon: 'file-text', accent: 'blue' }, { label: 'GST You Collect (Forward)', value: inrShort(taxOf(fwd)), icon: 'wallet', accent: 'amber' },
            { label: 'GST Paid by Customer (RCM)', value: inrShort(taxOf(rcm)), icon: 'trending-up', accent: 'slate' }, { label: 'Invoices', value: String(rows.length), icon: 'file-text', accent: 'green' }
          ],
          total: [`Taxable ${inr(sum(rows, (r) => r.taxable))}`, `Forward-charge GST ${inr(taxOf(fwd))}`, `RCM GST ${inr(taxOf(rcm))}`]
        };
      }
      default: {
        const rows = s.trips().filter((t) => t.status !== 'Cancelled' && this.inRange(t.date)).map((t) => { const m = s.tripMoney(t); return { tripNo: t.tripNo, date: t.date, vehicle: t.vehicleNo, mode: t.vehicleMode, lane: `${t.from} → ${t.to}`, freight: m.freight, hire: m.hire, diesel: m.fuel, other: m.expenses, profit: m.profit, margin: m.freight ? round2((m.profit / m.freight) * 100) : 0, status: t.status }; });
        const freight = sum(rows, (r) => r.freight), profit = sum(rows, (r) => r.profit);
        const byLane = new Map<string, number>();
        rows.forEach((r) => byLane.set(r.lane, (byLane.get(r.lane) ?? 0) + r.profit));
        return {
          title: 'Trip Profit & Loss', subtitle: 'Freight earned on each trip against lorry hire, diesel and road expenses.', dated: true,
          cols: [{ key: 'tripNo', label: 'Trip', kind: 'code' }, { key: 'date', label: 'Date', kind: 'date' }, { key: 'vehicle', label: 'Vehicle' }, { key: 'mode', label: 'Own / Market' }, { key: 'lane', label: 'Lane' }, { key: 'freight', label: 'Freight', kind: 'money' }, { key: 'hire', label: 'Lorry Hire', kind: 'money' }, { key: 'diesel', label: 'Diesel', kind: 'money' }, { key: 'other', label: 'Other', kind: 'money' }, { key: 'profit', label: 'Profit', kind: 'money' }, { key: 'margin', label: 'Margin %', kind: 'num' }, { key: 'status', label: 'Status' }],
          rows, stats: [
            { label: 'Trips', value: String(rows.length), icon: 'truck', accent: 'blue' }, { label: 'Freight', value: inrShort(freight), icon: 'trending-up', accent: 'green' },
            { label: 'Trip Profit', value: inrShort(profit), icon: 'wallet', accent: 'amber' }, { label: 'Loss-making Trips', value: String(rows.filter((r) => r.profit < 0).length), icon: 'alert-triangle', accent: 'red' }
          ],
          chart: { title: 'Profit by lane', label: 'Profit', data: [...byLane.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label: label.replace(' → ', '-').replace(/([A-Za-z]{3})[a-z]*/g, '$1'), value: Math.max(0, Math.round(value)) })) },
          total: [`Freight ${inr(freight)}`, `Profit ${inr(profit)}`, `Margin ${freight ? ((profit / freight) * 100).toFixed(1) : 0}%`]
        };
      }
    }
  });

  protected tableCols(r: Report): TableColumn[] { return r.cols.map((c) => ({ key: c.key, label: c.label, sortable: true, align: c.kind === 'money' || c.kind === 'num' ? ('right' as const) : undefined })); }
  protected export(r: Report): void { exportCsv(`${this.tab()}.csv`, r.cols.map((c) => c.label), r.rows.map((row) => r.cols.map((c) => row[c.key]))); }
}
