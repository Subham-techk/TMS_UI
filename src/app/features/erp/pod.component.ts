import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ErpStore } from '../../core/erp/erp-store.service';
import { lrPackages, lrTotal } from '../../core/erp/erp.calc';
import { LorryReceipt, Pod } from '../../core/erp/erp.models';
import { daysTo, fmtDate, inr, today } from '../../core/erp/erp.util';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { AppCellDirective, DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { ModalDrawerComponent } from '../../shared/components/modal-drawer/modal-drawer.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SearchableSelectComponent, SelectOption } from '../../shared/components/searchable-select/searchable-select.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-pod',
  standalone: true,
  imports: [ReactiveFormsModule, AppIconComponent, PageHeaderComponent, StatCardComponent, StatusBadgeComponent, DataTableComponent, AppCellDirective, ModalDrawerComponent, SearchableSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-stack">
      <app-page-header eyebrow="Dispatch" title="Proof of Delivery" subtitle="Enter the signed LR copy that comes back from the consignee. An LR can be billed only after its POD is in." />
      <section class="kpi-grid">
        <app-stat-card label="POD Pending" [value]="pending().length" icon="clock" accent="amber" />
        <app-stat-card label="Pending Over 7 Days" [value]="old()" icon="alert-triangle" accent="red" subtitle="Billing is held up" />
        <app-stat-card label="Received, Not Billed" [value]="ready()" icon="wallet" accent="green" />
        <app-stat-card label="Shortage / Damage" [value]="claims()" icon="shield" accent="slate" />
      </section>
      <div class="erp-card">
        <div class="toolbar-card"><div class="filter-toolbar">
          <div class="segmented-tabs">
            <button type="button" class="segmented-tab" [class.active]="tab() === 'pending'" (click)="tab.set('pending')">Pending <span class="tab-count">{{ pending().length }}</span></button>
            <button type="button" class="segmented-tab" [class.active]="tab() === 'received'" (click)="tab.set('received')">Received <span class="tab-count">{{ received().length }}</span></button>
          </div>
          <div class="search-input-wrap"><app-icon name="search" [size]="15" /><input type="search" class="form-control" placeholder="Search LR, consignee, city..." aria-label="Search PODs" [value]="query()" (input)="query.set($any($event.target).value)" /></div>
        </div></div>
        <app-data-table [rows]="rows()" [columns]="columns" [pageSize]="10" emptyTitle="Nothing here" [emptySubtitle]="tab() === 'pending' ? 'Every delivered LR has its POD.' : 'No POD has been entered yet.'">
          <ng-template appCell="lrNo" let-row><span class="mono-code">{{ row.lrNo }}</span></ng-template>
          <ng-template appCell="consignee" let-row><div class="cell-stack"><span class="cell-title">{{ store.customerName(row.consigneeId) }}</span><span class="cell-sub">{{ row.from }} → {{ row.to }}</span></div></ng-template>
          <ng-template appCell="vehicle" let-row>{{ store.trip(row.tripId)?.vehicleNo ?? '—' }}</ng-template>
          <ng-template appCell="delivered" let-row><div class="cell-stack tabular-nums"><span>{{ date(deliveredOn(row)) }}</span>@if (!row.pod) { <span class="cell-sub" [class.text-danger]="waiting(row) > 7">{{ waiting(row) }} day(s) waiting</span> }</div></ng-template>
          <ng-template appCell="pod" let-row>@if (row.pod) { <div class="cell-stack"><app-status-badge [label]="row.pod.condition" /><span class="cell-sub">{{ date(row.pod.date) }} · {{ row.pod.receivedBy }}</span></div> } @else { <span class="muted">Not received</span> }</ng-template>
          <ng-template appCell="amount" let-row><span class="tabular-nums">{{ money(total(row)) }}</span></ng-template>
          <ng-template appCell="actions" let-row>
            @if (row.status !== 'Billed') { <button type="button" class="btn btn-soft btn-sm" (click)="open(row)">{{ row.pod ? 'Edit POD' : 'Enter POD' }}</button> } @else { <app-status-badge label="Billed" /> }
          </ng-template>
        </app-data-table>
      </div>
    </div>

    <app-modal-drawer [open]="!!target()" [title]="'POD for ' + (target()?.lrNo ?? '')" [subtitle]="target() ? store.customerName(target()!.consigneeId) + ' · ' + pkgs(target()!) + ' packages sent' : ''" (closed)="target.set(null)">
      <form [formGroup]="form" (ngSubmit)="save()" id="podForm" class="form-grid" novalidate>
        <div class="form-field"><label class="form-label">POD Received On <span class="form-required">*</span></label><input type="date" class="form-control" formControlName="date" /></div>
        <div class="form-field"><label class="form-label">Received By <span class="form-required">*</span></label><input class="form-control" formControlName="receivedBy" placeholder="Name on the signed copy" />@if (form.controls.receivedBy.touched && form.controls.receivedBy.invalid) { <span class="form-error">Enter who signed for the goods.</span> }</div>
        <div class="form-field"><label class="form-label">Goods Condition <span class="form-required">*</span></label><app-select formControlName="condition" [options]="conditions" /></div>
        <div class="form-field"><label class="form-label">Short / Damaged Packages</label><input type="number" class="form-control" formControlName="shortagePkgs" /></div>
        <div class="form-field"><label class="form-label">Claim Amount (₹)</label><input type="number" class="form-control" formControlName="claimAmount" /><span class="form-hint">Deduction the customer may make from the bill.</span></div>
        <div class="form-field"><label class="form-label">Signed Copy</label>
          <div class="file-row"><label class="btn btn-secondary btn-sm file-btn"><app-icon name="plus" [size]="14" /> Choose file<input type="file" accept="image/*,.pdf" (change)="onFile($event)" /></label><span class="file-name">{{ form.controls.fileName.value || 'No file chosen' }}</span></div>
          <span class="form-hint">Only the file name is kept until file storage is connected.</span>
        </div>
        <div class="form-field form-field-full"><label class="form-label">Remarks</label><textarea class="form-control" rows="2" formControlName="remarks"></textarea></div>
      </form>
      <div modal-footer>
        @if (error()) { <span class="footer-error" role="alert"><app-icon name="alert-triangle" [size]="14" /> {{ error() }}</span> }
        <button type="button" class="btn btn-secondary" (click)="target.set(null)">Cancel</button>
        <button type="submit" form="podForm" class="btn btn-primary">Save POD</button>
      </div>
    </app-modal-drawer>
  `
})
export class PodComponent {
  protected readonly store = inject(ErpStore);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  protected readonly tab = signal<'pending' | 'received'>('pending');
  protected readonly query = signal('');
  protected readonly target = signal<LorryReceipt | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly conditions: SelectOption[] = ['OK', 'Shortage', 'Damage'].map((v) => ({ value: v, label: v }));
  protected readonly columns: TableColumn<LorryReceipt>[] = [
    { key: 'lrNo', label: 'LR No.', sortable: true }, { key: 'consignee', label: 'Consignee' }, { key: 'vehicle', label: 'Vehicle' }, { key: 'delivered', label: 'Delivered' },
    { key: 'pod', label: 'POD' }, { key: 'amount', label: 'Freight', align: 'right' }, { key: 'actions', label: '', align: 'right' }
  ];
  protected readonly pending = this.store.podPending;
  protected readonly received = computed(() => this.store.lrs().filter((l) => !!l.pod));
  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    return (this.tab() === 'pending' ? this.pending() : this.received()).filter((l) => !q || `${l.lrNo} ${this.store.customerName(l.consigneeId)} ${l.from} ${l.to}`.toLowerCase().includes(q));
  });
  protected readonly old = computed(() => this.pending().filter((l) => this.waiting(l) > 7).length);
  protected readonly ready = computed(() => this.store.lrs().filter((l) => l.status === 'POD Received').length);
  protected readonly claims = computed(() => this.received().filter((l) => l.pod!.condition !== 'OK').length);
  protected readonly form = this.fb.nonNullable.group({ date: [today(), Validators.required], receivedBy: ['', Validators.required], condition: ['OK' as Pod['condition'], Validators.required], shortagePkgs: [0, Validators.min(0)], claimAmount: [0, Validators.min(0)], fileName: [''], remarks: [''] });
  protected money = inr; protected date = fmtDate; protected total = lrTotal; protected pkgs = lrPackages;

  protected deliveredOn(l: LorryReceipt): string { return this.store.trip(l.tripId)?.events.filter((e) => e.status === 'Delivered').pop()?.at.slice(0, 10) ?? l.date; }
  protected waiting(l: LorryReceipt): number { return Math.max(0, -daysTo(this.deliveredOn(l))); }
  protected open(l: LorryReceipt): void { this.error.set(null); this.form.reset(l.pod ?? { date: today(), receivedBy: '', condition: 'OK', shortagePkgs: 0, claimAmount: 0, fileName: '', remarks: '' }); this.target.set(l); }
  protected onFile(e: Event): void { const f = (e.target as HTMLInputElement).files?.[0]; if (f) this.form.patchValue({ fileName: f.name }); }
  protected save(): void {
    const l = this.target();
    if (!l) return;
    const v = this.form.getRawValue();
    this.error.set(null);
    if (this.form.invalid) { this.form.markAllAsTouched(); this.error.set('Please fill the highlighted fields.'); return; }
    if (v.date < this.deliveredOn(l)) { this.error.set(`POD date cannot be before the delivery date (${fmtDate(this.deliveredOn(l))}).`); return; }
    if (v.date > today()) { this.error.set('POD date cannot be in the future.'); return; }
    if (v.condition !== 'OK' && v.shortagePkgs <= 0) { this.error.set('Enter how many packages were short or damaged.'); return; }
    if (v.shortagePkgs > lrPackages(l)) { this.error.set(`Only ${lrPackages(l)} packages were sent on this LR.`); return; }
    if (v.condition === 'OK' && (v.shortagePkgs > 0 || v.claimAmount > 0)) { this.error.set('Condition is OK, so shortage and claim must be zero.'); return; }
    this.store.recordPod(l.id, v);
    this.target.set(null);
    this.toast.success('POD saved', `${l.lrNo} can now be billed.`);
  }
}
