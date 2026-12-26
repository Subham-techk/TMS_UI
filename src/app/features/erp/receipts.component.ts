import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ErpStore } from '../../core/erp/erp-store.service';
import { PAY_MODES } from '../../core/erp/erp.lists';
import { Receipt } from '../../core/erp/erp.models';
import { exportCsv, fmtDate, inr, inrShort, round2, sum, today } from '../../core/erp/erp.util';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { AppCellDirective, DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { ModalDrawerComponent } from '../../shared/components/modal-drawer/modal-drawer.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SearchableSelectComponent, SelectOption } from '../../shared/components/searchable-select/searchable-select.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';

interface Line { invoiceId: string; invoiceNo: string; date: string; dueDate: string; balance: number; taxable: number; amount: number; tds: number; }

@Component({
  selector: 'app-receipts',
  standalone: true,
  imports: [AppIconComponent, PageHeaderComponent, StatCardComponent, DataTableComponent, AppCellDirective, ModalDrawerComponent, SearchableSelectComponent, ConfirmDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-stack">
      <app-page-header eyebrow="Billing & Accounts" title="Customer Receipts" subtitle="Record payments received and adjust them against open invoices, with the TDS the customer deducted.">
        <button type="button" class="btn btn-secondary" (click)="export()"><app-icon name="download" [size]="16" /> Export</button>
        <button type="button" class="btn btn-primary" (click)="openCreate()"><app-icon name="plus" [size]="16" /> New Receipt</button>
      </app-page-header>
      <section class="kpi-grid">
        <app-stat-card label="Received This Month" [value]="short(monthIn())" icon="trending-up" accent="green" />
        <app-stat-card label="Outstanding" [value]="short(store.outstanding())" icon="wallet" accent="blue" [subtitle]="store.openInvoices().length + ' open invoice(s)'" />
        <app-stat-card label="Overdue" [value]="short(store.overdue())" icon="alert-triangle" accent="red" />
        <app-stat-card label="TDS Deducted (All)" [value]="short(tdsTotal())" icon="shield" accent="slate" subtitle="Claim against Form 26AS" />
      </section>
      <div class="erp-card">
        <div class="toolbar-card"><div class="filter-toolbar">
          <span class="muted tabular-nums">{{ rows().length }} receipt(s)</span>
          <div class="search-input-wrap"><app-icon name="search" [size]="15" /><input type="search" class="form-control" placeholder="Search receipt, customer, UTR..." aria-label="Search receipts" [value]="query()" (input)="query.set($any($event.target).value)" /></div>
        </div></div>
        <app-data-table [rows]="rows()" [columns]="columns" [pageSize]="10" emptyTitle="No receipt found" emptySubtitle="Record a payment when the customer pays an invoice.">
          <ng-template appCell="receiptNo" let-row><span class="mono-code">{{ row.receiptNo }}</span></ng-template>
          <ng-template appCell="date" let-row><span class="tabular-nums">{{ date(row.date) }}</span></ng-template>
          <ng-template appCell="customer" let-row><div class="cell-stack"><span class="cell-title">{{ store.customerName(row.customerId) }}</span><span class="cell-sub">{{ invoiceNos(row) }}</span></div></ng-template>
          <ng-template appCell="mode" let-row><div class="cell-stack"><span>{{ row.mode }}</span><span class="cell-sub">{{ row.refNo }}</span></div></ng-template>
          <ng-template appCell="tds" let-row><span class="tabular-nums">{{ money(tdsOf(row)) }}</span></ng-template>
          <ng-template appCell="amount" let-row><span class="cell-title tabular-nums">{{ money(amountOf(row)) }}</span></ng-template>
          <ng-template appCell="actions" let-row><button type="button" class="btn btn-ghost btn-icon" (click)="deleteTarget.set(row)" title="Delete receipt" aria-label="Delete receipt"><app-icon name="trash" [size]="15" /></button></ng-template>
        </app-data-table>
      </div>
    </div>

    <app-modal-drawer [open]="open()" title="New Receipt" subtitle="Enter the amount that reached the bank and the TDS shown in the customer's payment advice." maxWidth="860px" (closed)="open.set(false)">
      <div class="form-grid-3">
        <div class="form-field form-field-full"><label class="form-label">Customer <span class="form-required">*</span></label><app-select [options]="customerOptions()" [value]="customerId()" (valueChange)="chooseCustomer($event)" placeholder="Customers with open invoices" /></div>
        <div class="form-field"><label class="form-label">Receipt Date <span class="form-required">*</span></label><input type="date" class="form-control" [value]="rDate()" (input)="rDate.set($any($event.target).value)" /></div>
        <div class="form-field"><label class="form-label">Mode <span class="form-required">*</span></label><app-select [options]="modes" [value]="mode()" (valueChange)="mode.set($event)" /></div>
        <div class="form-field"><label class="form-label">UTR / Cheque No.</label><input class="form-control" [value]="refNo()" (input)="refNo.set($any($event.target).value)" /></div>
      </div>
      @if (lines().length) {
        <section class="form-section">
          <h3 class="form-section-title">Adjust against invoices</h3>
          <table class="mini-table">
            <thead><tr><th>Invoice</th><th>Due</th><th class="num">Balance</th><th class="num">Received (₹)</th><th class="num">TDS (₹)</th><th></th></tr></thead>
            <tbody>
              @for (l of lines(); track l.invoiceId; let i = $index) {
                <tr>
                  <td><span class="mono-code">{{ l.invoiceNo }}</span></td><td>{{ date(l.dueDate) }}</td><td class="num">{{ money(l.balance) }}</td>
                  <td style="width:140px"><input type="number" class="form-control num" min="0" [value]="l.amount" (input)="setLine(i, 'amount', $any($event.target).value)" [attr.aria-label]="'Amount received for ' + l.invoiceNo" /></td>
                  <td style="width:120px"><input type="number" class="form-control num" min="0" [value]="l.tds" (input)="setLine(i, 'tds', $any($event.target).value)" [attr.aria-label]="'TDS for ' + l.invoiceNo" /></td>
                  <td><button type="button" class="btn btn-soft btn-sm" (click)="payFull(i)">Full</button></td>
                </tr>
              }
            </tbody>
          </table>
          <div class="totals-box" style="margin-top:14px">
            <div><span>Amount received in bank</span><span class="tabular-nums">{{ money(totalAmount()) }}</span></div>
            <div><span>TDS deducted by customer</span><span class="tabular-nums">{{ money(totalTds()) }}</span></div>
            <div class="grand"><span>Adjusted against invoices</span><span class="tabular-nums">{{ money(totalAmount() + totalTds()) }}</span></div>
          </div>
        </section>
      } @else if (customerId()) {
        <div class="info-note" style="margin-top:16px">This customer has no open invoice.</div>
      }
      <div modal-footer>
        @if (error()) { <span class="footer-error" role="alert"><app-icon name="alert-triangle" [size]="14" /> {{ error() }}</span> }
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Cancel</button>
        <button type="button" class="btn btn-primary" (click)="save()">Save Receipt</button>
      </div>
    </app-modal-drawer>

    <app-confirm-dialog [open]="!!deleteTarget()" title="Delete receipt" [message]="'Receipt ' + (deleteTarget()?.receiptNo ?? '') + ' will be removed and its invoices will show as unpaid again.'" (cancelled)="deleteTarget.set(null)" (confirmed)="confirmDelete()" />
  `
})
export class ReceiptsComponent {
  protected readonly store = inject(ErpStore);
  private readonly toast = inject(ToastService);
  protected readonly modes: SelectOption[] = PAY_MODES.map((v) => ({ value: v, label: v }));
  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly customerId = signal('');
  protected readonly rDate = signal(today());
  protected readonly mode = signal('NEFT');
  protected readonly refNo = signal('');
  protected readonly lines = signal<Line[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly deleteTarget = signal<Receipt | null>(null);
  protected readonly columns: TableColumn<Receipt>[] = [
    { key: 'receiptNo', label: 'Receipt No.', sortable: true }, { key: 'date', label: 'Date', sortable: true }, { key: 'customer', label: 'Customer / Invoices' }, { key: 'mode', label: 'Mode' },
    { key: 'tds', label: 'TDS', align: 'right' }, { key: 'amount', label: 'Received', align: 'right' }, { key: 'actions', label: '', align: 'right' }
  ];
  protected readonly rows = computed(() => { const q = this.query().trim().toLowerCase(); return this.store.receipts().filter((r) => !q || `${r.receiptNo} ${this.store.customerName(r.customerId)} ${r.refNo}`.toLowerCase().includes(q)); });
  protected readonly monthIn = computed(() => sum(this.store.receipts().filter((r) => r.date.slice(0, 7) === today().slice(0, 7)), (r) => this.amountOf(r)));
  protected readonly tdsTotal = computed(() => sum(this.store.receipts(), (r) => this.tdsOf(r)));
  protected readonly customerOptions = computed<SelectOption[]>(() => {
    const open = this.store.openInvoices();
    return this.store.customers().map((c) => ({ c, due: sum(open.filter((x) => x.invoice.customerId === c.id), (x) => x.balance) })).filter((x) => x.due > 0).map((x) => ({ value: x.c.id, label: x.c.name, sublabel: `Outstanding ${inr(x.due)}` }));
  });
  protected readonly totalAmount = computed(() => round2(sum(this.lines(), (l) => l.amount)));
  protected readonly totalTds = computed(() => round2(sum(this.lines(), (l) => l.tds)));
  protected money = inr; protected short = inrShort; protected date = fmtDate;
  protected amountOf(r: Receipt): number { return round2(sum(r.allocations, (a) => a.amount)); }
  protected tdsOf(r: Receipt): number { return round2(sum(r.allocations, (a) => a.tds)); }
  protected invoiceNos(r: Receipt): string { return r.allocations.map((a) => this.store.invoice(a.invoiceId)?.invoiceNo ?? '').join(', '); }

  protected openCreate(): void { this.error.set(null); this.customerId.set(''); this.lines.set([]); this.rDate.set(today()); this.mode.set('NEFT'); this.refNo.set(''); this.open.set(true); }
  protected chooseCustomer(id: string): void {
    this.customerId.set(id);
    this.lines.set(this.store.openInvoices().filter((x) => x.invoice.customerId === id).sort((a, b) => a.invoice.dueDate.localeCompare(b.invoice.dueDate))
      .map((x) => ({ invoiceId: x.invoice.id, invoiceNo: x.invoice.invoiceNo, date: x.invoice.date, dueDate: x.invoice.dueDate, balance: x.balance, taxable: x.invoice.taxable, amount: 0, tds: 0 })));
  }
  protected setLine(i: number, key: 'amount' | 'tds', value: string): void { this.lines.update((l) => l.map((x, j) => (j === i ? { ...x, [key]: Math.max(0, +value || 0) } : x))); }
  /** Fills the line as a full payment, with TDS at the customer's rate on the taxable value. */
  protected payFull(i: number): void {
    const pct = this.store.customer(this.customerId())?.tdsPct ?? 0;
    this.lines.update((l) => l.map((x, j) => { if (j !== i) return x; const tds = Math.min(x.balance, round2((x.taxable * pct) / 100)); return { ...x, tds, amount: round2(x.balance - tds) }; }));
  }
  protected save(): void {
    this.error.set(null);
    const used = this.lines().filter((l) => l.amount > 0 || l.tds > 0);
    if (!this.customerId()) { this.error.set('Select the customer.'); return; }
    if (!used.length) { this.error.set('Enter the amount received against at least one invoice.'); return; }
    if (this.rDate() > today()) { this.error.set('Receipt date cannot be in the future.'); return; }
    const over = used.find((l) => l.amount + l.tds > l.balance + 0.5);
    if (over) { this.error.set(`Amount plus TDS for ${over.invoiceNo} is more than its balance of ${inr(over.balance)}.`); return; }
    const early = used.find((l) => this.rDate() < l.date);
    if (early) { this.error.set(`Receipt date is before the date of invoice ${early.invoiceNo}.`); return; }
    if (this.mode() !== 'Cash' && !this.refNo().trim()) { this.error.set('Enter the UTR or cheque number.'); return; }
    const r = this.store.saveReceipt({ id: '', receiptNo: '', date: this.rDate(), customerId: this.customerId(), mode: this.mode(), refNo: this.refNo().trim(), allocations: used.map((l) => ({ invoiceId: l.invoiceId, amount: l.amount, tds: l.tds })), remarks: '' });
    this.open.set(false);
    this.toast.success('Receipt saved', `${r.receiptNo} · ${inr(this.amountOf(r))}`);
  }
  protected confirmDelete(): void { const r = this.deleteTarget(); if (r) { this.store.remove('receipts', r.id); this.toast.info('Receipt deleted', r.receiptNo); } this.deleteTarget.set(null); }
  protected export(): void {
    exportCsv('receipts.csv', ['Receipt No', 'Date', 'Customer', 'Invoices', 'Mode', 'Reference', 'TDS', 'Received'], this.rows().map((r) => [r.receiptNo, r.date, this.store.customerName(r.customerId), this.invoiceNos(r), r.mode, r.refNo, this.tdsOf(r), this.amountOf(r)]));
  }
}
