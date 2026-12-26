import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ErpStore } from '../../core/erp/erp-store.service';
import { lrTotal } from '../../core/erp/erp.calc';
import { FreightInvoice } from '../../core/erp/erp.models';
import { amountInWords, computeGst, exportCsv, fmtDate, inr, inrShort, round2, sum, today } from '../../core/erp/erp.util';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { AppCellDirective, DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { ModalDrawerComponent } from '../../shared/components/modal-drawer/modal-drawer.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SearchableSelectComponent, SelectOption } from '../../shared/components/searchable-select/searchable-select.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-invoices',
  standalone: true,
  imports: [AppIconComponent, PageHeaderComponent, StatCardComponent, StatusBadgeComponent, DataTableComponent, AppCellDirective, ModalDrawerComponent, SearchableSelectComponent, ConfirmDialogComponent],
  templateUrl: './invoices.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvoicesComponent {
  protected readonly store = inject(ErpStore);
  private readonly toast = inject(ToastService);

  protected readonly statuses = ['Unpaid', 'Partial', 'Overdue', 'Paid', 'Cancelled'];
  protected readonly status = signal('All');
  protected readonly query = signal('');
  protected readonly createOpen = signal(false);
  protected readonly customerId = signal('');
  protected readonly picked = signal<string[]>([]);
  protected readonly invDate = signal(today());
  protected readonly remarks = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly printing = signal<FreightInvoice | null>(null);
  protected readonly cancelTarget = signal<FreightInvoice | null>(null);

  protected readonly all = computed(() => this.store.invoices().map((i) => ({ ...i, state: this.store.invoiceState(i) })));
  protected readonly rows = computed(() => {
    const s = this.status();
    const q = this.query().trim().toLowerCase();
    return this.all().filter((i) => (s === 'All' || i.state.status === s) && (!q || `${i.invoiceNo} ${this.store.customerName(i.customerId)}`.toLowerCase().includes(q)));
  });
  protected count(s: string): number { return s === 'All' ? this.all().length : this.all().filter((i) => i.state.status === s).length; }
  protected readonly billedThisMonth = computed(() => sum(this.store.invoices().filter((i) => !i.cancelled && i.date.slice(0, 7) === today().slice(0, 7)), (i) => i.total));
  protected readonly unbilledValue = computed(() => sum(this.store.unbilledLrs(), lrTotal));

  protected readonly columns: TableColumn[] = [
    { key: 'invoiceNo', label: 'Invoice No.', sortable: true }, { key: 'date', label: 'Date', sortable: true }, { key: 'customer', label: 'Customer' }, { key: 'lrs', label: 'LRs' },
    { key: 'total', label: 'Invoice Value', align: 'right', sortable: true }, { key: 'balance', label: 'Balance', align: 'right' }, { key: 'status', label: 'Status' }, { key: 'actions', label: '', align: 'right' }
  ];

  /** Customers that have at least one LR ready to bill. */
  protected readonly customerOptions = computed<SelectOption[]>(() =>
    this.store.customers().map((c) => ({ c, n: this.store.billableLrs(c.id).length })).filter((x) => x.n > 0).map((x) => ({ value: x.c.id, label: x.c.name, sublabel: `${x.n} LR ready · ${x.c.gstMechanism}` }))
  );
  protected readonly billable = computed(() => (this.customerId() ? this.store.billableLrs(this.customerId()) : []));
  protected readonly customer = computed(() => this.store.customer(this.customerId()));
  protected readonly taxable = computed(() => round2(sum(this.billable().filter((l) => this.picked().includes(l.id)), lrTotal)));
  protected readonly tax = computed(() => computeGst(this.taxable(), this.customer()?.gstMechanism ?? 'RCM 5%', this.store.company().state, this.customer()?.state ?? this.store.company().state));

  protected money = inr; protected short = inrShort; protected date = fmtDate; protected lrTotal = lrTotal; protected words = amountInWords;

  protected openCreate(): void { this.error.set(null); this.customerId.set(''); this.picked.set([]); this.invDate.set(today()); this.remarks.set(''); this.createOpen.set(true); }
  protected chooseCustomer(id: string): void { this.customerId.set(id); this.picked.set(this.store.billableLrs(id).map((l) => l.id)); }
  protected toggle(id: string): void { this.picked.update((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])); }
  protected toggleAll(on: boolean): void { this.picked.set(on ? this.billable().map((l) => l.id) : []); }

  protected save(): void {
    this.error.set(null);
    const c = this.customer();
    if (!c) { this.error.set('Select the customer to bill.'); return; }
    if (!this.picked().length) { this.error.set('Tick at least one LR to include in the invoice.'); return; }
    if (this.invDate() > today()) { this.error.set('Invoice date cannot be in the future.'); return; }
    const latest = this.billable().filter((l) => this.picked().includes(l.id)).map((l) => l.date).sort().pop()!;
    if (this.invDate() < latest) { this.error.set(`Invoice date cannot be before the LR date (${fmtDate(latest)}).`); return; }
    if (c.gstType !== 'Unregistered' && !c.gstin) { this.error.set(`${c.name} has no GSTIN. Add it in the customer master first.`); return; }
    const inv = this.store.createInvoice(c.id, this.picked(), this.invDate(), this.remarks());
    if (!inv) { this.error.set('These LRs were already billed.'); return; }
    this.createOpen.set(false);
    this.toast.success('Invoice created', `${inv.invoiceNo} for ${inr(inv.total)}`);
    this.printing.set(inv);
  }

  protected confirmCancel(): void {
    const inv = this.cancelTarget();
    this.cancelTarget.set(null);
    if (!inv) return;
    const problem = this.store.cancelInvoice(inv.id);
    if (problem) this.toast.warning('Cannot cancel invoice', problem);
    else this.toast.info('Invoice cancelled', `${inv.invoiceNo}. Its LRs can be billed again.`);
  }

  protected rcm(i: FreightInvoice): boolean { return i.gstMechanism.startsWith('RCM'); }
  protected taxOf(i: FreightInvoice): number { return round2(i.cgst + i.sgst + i.igst); }
  protected print(): void { window.print(); }
  protected export(): void {
    exportCsv('freight-invoices.csv', ['Invoice No', 'Date', 'Due Date', 'Customer', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Received', 'Balance', 'Status'],
      this.rows().map((i) => [i.invoiceNo, i.date, i.dueDate, this.store.customerName(i.customerId), this.store.customer(i.customerId)?.gstin, i.taxable, i.cgst, i.sgst, i.igst, i.total, i.state.received, i.state.balance, i.state.status]));
  }
}
