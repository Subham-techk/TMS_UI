import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { TripMoney } from '../../core/erp/erp.calc';
import { PAY_MODES } from '../../core/erp/erp.lists';
import { Trip } from '../../core/erp/erp.models';
import { fmtDate, inr, inrShort, round2, sum, today } from '../../core/erp/erp.util';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { AppCellDirective, DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { ModalDrawerComponent } from '../../shared/components/modal-drawer/modal-drawer.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SearchableSelectComponent, SelectOption } from '../../shared/components/searchable-select/searchable-select.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

interface Row { trip: Trip; money: TripMoney; due: number; podIn: boolean; }

/** One screen, two uses: paying the hire balance of market vehicles, and settling own drivers' trip advances. */
@Component({
  selector: 'app-settle',
  standalone: true,
  imports: [AppIconComponent, PageHeaderComponent, StatCardComponent, StatusBadgeComponent, DataTableComponent, AppCellDirective, ModalDrawerComponent, SearchableSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-stack">
      <app-page-header eyebrow="Billing & Accounts" [title]="vendor ? 'Transporter Payments' : 'Driver Settlement'"
        [subtitle]="vendor ? 'Balance lorry hire payable to market vehicle owners after delivery, less TDS.' : 'Compare the advance given to each driver with what was spent on the trip, and close the difference.'" />
      <section class="kpi-grid">
        <app-stat-card [label]="vendor ? 'Trips to Pay' : 'Trips to Settle'" [value]="pending().length" icon="clock" accent="amber" />
        <app-stat-card [label]="vendor ? 'Hire Balance Payable' : 'Payable to Drivers'" [value]="short(payable())" icon="wallet" accent="red" />
        <app-stat-card [label]="vendor ? 'Waiting for POD' : 'Recoverable from Drivers'" [value]="vendor ? '' + noPod() : short(recoverable())" icon="alert-triangle" accent="slate" />
        <app-stat-card label="Closed This Month" [value]="closedThisMonth()" icon="check" accent="green" />
      </section>
      <div class="erp-card">
        <div class="toolbar-card"><div class="filter-toolbar">
          <div class="segmented-tabs">
            <button type="button" class="segmented-tab" [class.active]="tab() === 'pending'" (click)="tab.set('pending')">Pending <span class="tab-count">{{ pending().length }}</span></button>
            <button type="button" class="segmented-tab" [class.active]="tab() === 'done'" (click)="tab.set('done')">Closed <span class="tab-count">{{ done().length }}</span></button>
          </div>
        </div></div>
        <app-data-table [rows]="tab() === 'pending' ? pending() : done()" [columns]="columns" [pageSize]="10" emptyTitle="Nothing pending" emptySubtitle="Trips appear here once they are delivered.">
          <ng-template appCell="tripNo" let-row><div class="cell-stack"><span class="mono-code">{{ row.trip.tripNo }}</span><span class="cell-sub">{{ date(row.trip.date) }}</span></div></ng-template>
          <ng-template appCell="party" let-row><div class="cell-stack"><span class="cell-title">{{ vendor ? store.vendorName(row.trip.vendorId) : row.trip.driverName }}</span><span class="cell-sub">{{ row.trip.vehicleNo }} · {{ row.trip.from }} → {{ row.trip.to }}</span></div></ng-template>
          <ng-template appCell="base" let-row><span class="tabular-nums">{{ money(vendor ? row.money.hire : row.money.advance) }}</span></ng-template>
          <ng-template appCell="less" let-row><span class="tabular-nums">{{ money(vendor ? row.money.advance : row.money.driverSpent) }}</span></ng-template>
          <ng-template appCell="due" let-row>
            <div class="cell-stack tabular-nums" style="align-items:flex-end"><span class="cell-title">{{ money(abs(row.due)) }}</span>
              @if (!vendor && row.due !== 0) { <span class="cell-sub">{{ row.due > 0 ? 'driver returns' : 'pay to driver' }}</span> }</div>
          </ng-template>
          <ng-template appCell="status" let-row>@if (vendor && !row.podIn && row.trip.status !== 'Settled') { <app-status-badge label="POD pending" tone="warning" /> } @else { <app-status-badge [label]="row.trip.status" /> }</ng-template>
          <ng-template appCell="actions" let-row>@if (row.trip.status !== 'Settled') { <button type="button" class="btn btn-soft btn-sm" (click)="open(row)">{{ vendor ? 'Pay' : 'Settle' }}</button> }</ng-template>
        </app-data-table>
      </div>
    </div>

    <app-modal-drawer [open]="!!target()" [title]="(vendor ? 'Pay hire balance · ' : 'Settle trip · ') + (target()?.trip?.tripNo ?? '')" (closed)="target.set(null)">
      @if (target(); as r) {
        @if (vendor && !r.podIn) { <div class="info-note" style="margin-bottom:14px;background:var(--warning-bg);border-color:var(--warning-border);color:var(--warning-text)"><app-icon name="alert-triangle" [size]="15" /> POD is not yet received for this trip. Balance is normally released only against the signed POD.</div> }
        <div class="totals-box" style="margin:0 0 18px;width:100%">
          @if (vendor) {
            <div><span>Lorry hire agreed</span><span class="tabular-nums">{{ money(r.money.hire) }}</span></div>
            <div><span>Advance already paid</span><span class="tabular-nums">− {{ money(r.money.advance) }}</span></div>
            <div><span>Paid earlier</span><span class="tabular-nums">− {{ money(r.money.hire - r.money.advance - r.due) }}</span></div>
            <div class="grand"><span>Balance payable</span><span class="tabular-nums">{{ money(r.due) }}</span></div>
          } @else {
            <div><span>Advance given</span><span class="tabular-nums">{{ money(r.money.advance) }}</span></div>
            <div><span>Spent by driver (bhatta, labour, cash diesel)</span><span class="tabular-nums">− {{ money(r.money.driverSpent) }}</span></div>
            <div class="grand"><span>{{ r.due >= 0 ? 'Driver to return' : 'Pay to driver' }}</span><span class="tabular-nums">{{ money(abs(r.due)) }}</span></div>
          }
        </div>
        <div class="form-grid">
          <div class="form-field"><label class="form-label">Date <span class="form-required">*</span></label><input type="date" class="form-control" [value]="pDate()" (input)="pDate.set($any($event.target).value)" /></div>
          <div class="form-field"><label class="form-label">Mode <span class="form-required">*</span></label><app-select [options]="modes" [value]="mode()" (valueChange)="mode.set($event)" /></div>
          @if (vendor) {
            <div class="form-field"><label class="form-label">TDS (₹)</label><input type="number" class="form-control" min="0" [value]="tds()" (input)="tds.set(+$any($event.target).value || 0)" /><span class="form-hint">{{ store.vendor(r.trip.vendorId)?.tdsPct }}% of hire under 194C. Change if already deducted.</span></div>
            <div class="form-field"><label class="form-label">Amount Paid (₹) <span class="form-required">*</span></label><input type="number" class="form-control" min="0" [value]="amount()" (input)="amount.set(+$any($event.target).value || 0)" /></div>
            <div class="form-field"><label class="form-label">UTR / Cheque No.</label><input class="form-control" [value]="refNo()" (input)="refNo.set($any($event.target).value)" /></div>
          } @else {
            <div class="form-field form-field-full"><label class="form-label">Remarks</label><input class="form-control" [value]="refNo()" (input)="refNo.set($any($event.target).value)" placeholder="e.g. Cash returned at office" /></div>
          }
        </div>
      }
      <div modal-footer>
        @if (error()) { <span class="footer-error" role="alert"><app-icon name="alert-triangle" [size]="14" /> {{ error() }}</span> }
        <button type="button" class="btn btn-secondary" (click)="target.set(null)">Cancel</button>
        <button type="button" class="btn btn-primary" (click)="save()">{{ vendor ? 'Save Payment' : 'Close Settlement' }}</button>
      </div>
    </app-modal-drawer>
  `
})
export class SettleComponent {
  protected readonly store = inject(ErpStore);
  private readonly toast = inject(ToastService);
  protected readonly vendor: boolean = inject(ActivatedRoute).snapshot.data['mode'] === 'vendor';
  protected readonly modes: SelectOption[] = PAY_MODES.map((v) => ({ value: v, label: v }));
  protected readonly tab = signal<'pending' | 'done'>('pending');
  protected readonly target = signal<Row | null>(null);
  protected readonly pDate = signal(today());
  protected readonly mode = signal('NEFT');
  protected readonly amount = signal(0);
  protected readonly tds = signal(0);
  protected readonly refNo = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly columns: TableColumn<Row>[] = [
    { key: 'tripNo', label: 'Trip' }, { key: 'party', label: this.vendor ? 'Transporter' : 'Driver' }, { key: 'base', label: this.vendor ? 'Hire' : 'Advance', align: 'right' },
    { key: 'less', label: this.vendor ? 'Advance Paid' : 'Spent', align: 'right' }, { key: 'due', label: 'Balance', align: 'right' }, { key: 'status', label: 'Status' }, { key: 'actions', label: '', align: 'right' }
  ];
  private readonly all = computed<Row[]>(() => this.store.trips().filter((t) => (t.vehicleMode === 'Market') === this.vendor && (t.status === 'Delivered' || t.status === 'Settled')).map((trip) => {
    const money = this.store.tripMoney(trip);
    return { trip, money, due: this.vendor ? money.hireBalance : money.driverBalance, podIn: this.store.lrs().filter((l) => trip.lrIds.includes(l.id)).every((l) => !!l.pod || l.status === 'Billed') };
  }));
  protected readonly pending = computed(() => this.all().filter((r) => r.trip.status === 'Delivered'));
  protected readonly done = computed(() => this.all().filter((r) => r.trip.status === 'Settled'));
  protected readonly payable = computed(() => sum(this.pending(), (r) => (this.vendor ? Math.max(0, r.due) : Math.max(0, -r.due))));
  protected readonly recoverable = computed(() => sum(this.pending(), (r) => Math.max(0, r.due)));
  protected readonly noPod = computed(() => this.pending().filter((r) => !r.podIn).length);
  protected readonly closedThisMonth = computed(() => {
    const m = today().slice(0, 7);
    return this.vendor ? this.store.data().vendorPayments.filter((p) => p.date.startsWith(m)).length : this.store.data().settlements.filter((s) => s.date.startsWith(m)).length;
  });
  protected money = inr; protected short = inrShort; protected date = fmtDate; protected abs = Math.abs;

  protected open(r: Row): void {
    this.error.set(null); this.pDate.set(today()); this.mode.set(this.vendor ? 'NEFT' : 'Cash'); this.refNo.set('');
    const pct = this.store.vendor(r.trip.vendorId)?.tdsPct ?? 0;
    const alreadyPaid = this.store.data().vendorPayments.some((p) => p.tripId === r.trip.id);
    const tds = this.vendor && !alreadyPaid ? Math.min(Math.max(0, r.due), round2((r.money.hire * pct) / 100)) : 0;
    this.tds.set(tds); this.amount.set(round2(Math.max(0, r.due) - tds));
    this.target.set(r);
  }

  protected save(): void {
    const r = this.target();
    if (!r) return;
    this.error.set(null);
    if (this.pDate() > today()) { this.error.set('Date cannot be in the future.'); return; }
    if (this.vendor) {
      if (this.amount() <= 0 && this.tds() <= 0) { this.error.set('Enter the amount paid.'); return; }
      if (this.amount() + this.tds() > r.due + 0.5) { this.error.set(`Amount plus TDS is more than the balance of ${inr(r.due)}.`); return; }
      if (this.mode() !== 'Cash' && !this.refNo().trim()) { this.error.set('Enter the UTR or cheque number.'); return; }
      const p = this.store.saveVendorPayment({ id: '', paymentNo: '', date: this.pDate(), vendorId: r.trip.vendorId, tripId: r.trip.id, amount: this.amount(), tds: this.tds(), mode: this.mode(), refNo: this.refNo().trim() });
      this.toast.success('Payment saved', `${p.paymentNo} · ${inr(p.amount)}`);
    } else {
      const s = this.store.settleTrip({ id: '', settlementNo: '', date: this.pDate(), tripId: r.trip.id, driverId: r.trip.driverId, advance: r.money.advance, expenses: r.money.driverSpent, balance: r.due, mode: this.mode(), remarks: this.refNo().trim() });
      this.toast.success('Trip settled', s.settlementNo);
    }
    this.target.set(null);
  }
}
