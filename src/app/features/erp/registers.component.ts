import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { addDays, exportCsv, fmtDate, inr, inrShort, sum, today } from '../../core/erp/erp.util';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { AppCellDirective, DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-cashbook',
  standalone: true,
  imports: [AppIconComponent, PageHeaderComponent, StatCardComponent, StatusBadgeComponent, DataTableComponent, AppCellDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-stack">
      <app-page-header eyebrow="Billing & Accounts" title="Cash & Bank Book" subtitle="Money in and out, collected from receipts, trip advances, diesel, workshop bills, transporter payments and vouchers.">
        <button type="button" class="btn btn-secondary" (click)="export()"><app-icon name="download" [size]="16" /> Export</button>
      </app-page-header>
      <section class="kpi-grid">
        <app-stat-card label="Money In" [value]="short(totalIn())" icon="trending-up" accent="green" />
        <app-stat-card label="Money Out" [value]="short(totalOut())" icon="trending-down" accent="red" />
        <app-stat-card label="Net Flow" [value]="short(totalIn() - totalOut())" icon="wallet" accent="blue" subtitle="For the dates selected" />
        <app-stat-card label="Entries" [value]="rows().length" icon="clipboard-list" accent="slate" />
      </section>
      <div class="erp-card">
        <div class="toolbar-card"><div class="filter-toolbar">
          <div class="filter-controls">
            <div class="segmented-tabs">
              @for (t of ['All', 'In', 'Out']; track t) { <button type="button" class="segmented-tab" [class.active]="type() === t" (click)="type.set(t)">{{ t === 'All' ? 'All' : 'Money ' + t }}</button> }
            </div>
            <label class="muted" style="font-size:12.5px">From <input type="date" class="filter-select" [value]="from()" (input)="from.set($any($event.target).value)" /></label>
            <label class="muted" style="font-size:12.5px">To <input type="date" class="filter-select" [value]="to()" (input)="to.set($any($event.target).value)" /></label>
          </div>
          <div class="search-input-wrap"><app-icon name="search" [size]="15" /><input type="search" class="form-control" placeholder="Search head, party, reference..." aria-label="Search cash book" [value]="query()" (input)="query.set($any($event.target).value)" /></div>
        </div></div>
        <app-data-table [rows]="rows()" [columns]="columns" [pageSize]="12" emptyTitle="No entries" emptySubtitle="Change the dates or filters.">
          <ng-template appCell="date" let-row><span class="tabular-nums">{{ date(row.date) }}</span></ng-template>
          <ng-template appCell="ref" let-row><div class="cell-stack"><span class="mono-code">{{ row.ref }}</span><span class="cell-sub">{{ row.source }}</span></div></ng-template>
          <ng-template appCell="head" let-row><div class="cell-stack"><span class="cell-title">{{ row.head }}</span><span class="cell-sub">{{ row.party }}</span></div></ng-template>
          <ng-template appCell="type" let-row><app-status-badge [label]="row.type === 'In' ? 'Money In' : 'Money Out'" [tone]="row.type === 'In' ? 'success' : 'danger'" /></ng-template>
          <ng-template appCell="amount" let-row><span class="cell-title tabular-nums">{{ row.type === 'In' ? '+' : '−' }} {{ money(row.amount) }}</span></ng-template>
        </app-data-table>
      </div>
    </div>
  `
})
export class CashbookComponent {
  protected readonly store = inject(ErpStore);
  protected readonly type = signal('All');
  protected readonly query = signal('');
  protected readonly from = signal(addDays(today(), -30));
  protected readonly to = signal(today());
  protected readonly columns: TableColumn[] = [
    { key: 'date', label: 'Date', sortable: true }, { key: 'ref', label: 'Reference' }, { key: 'head', label: 'Head / Party' }, { key: 'mode', label: 'Mode', sortable: true },
    { key: 'type', label: 'Type', sortable: true }, { key: 'amount', label: 'Amount', align: 'right', sortable: true }
  ];
  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.store.cashBook().filter((e) => (this.type() === 'All' || e.type === this.type()) && (!this.from() || e.date >= this.from()) && (!this.to() || e.date <= this.to()) && (!q || `${e.ref} ${e.head} ${e.party} ${e.mode}`.toLowerCase().includes(q)));
  });
  protected readonly totalIn = computed(() => sum(this.rows().filter((e) => e.type === 'In'), (e) => e.amount));
  protected readonly totalOut = computed(() => sum(this.rows().filter((e) => e.type === 'Out'), (e) => e.amount));
  protected money = inr; protected short = inrShort; protected date = fmtDate;
  protected export(): void { exportCsv('cash-book.csv', ['Date', 'Reference', 'Source', 'Head', 'Party', 'Mode', 'Type', 'Amount'], this.rows().map((e) => [e.date, e.ref, e.source, e.head, e.party, e.mode, e.type, e.amount])); }
}

@Component({
  selector: 'app-compliance',
  standalone: true,
  imports: [RouterLink, AppIconComponent, PageHeaderComponent, StatCardComponent, StatusBadgeComponent, DataTableComponent, AppCellDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-stack">
      <app-page-header eyebrow="Fleet" title="Document Expiry" subtitle="Insurance, fitness, permit, PUC, road tax, driving licences and rate contracts, soonest first.">
        <button type="button" class="btn btn-secondary" (click)="export()"><app-icon name="download" [size]="16" /> Export</button>
      </app-page-header>
      <section class="kpi-grid">
        <app-stat-card label="Expired" [value]="count('Expired')" icon="alert-triangle" accent="red" subtitle="Vehicle or driver cannot be dispatched" />
        <app-stat-card label="Due in 7 Days" [value]="week()" icon="clock" accent="amber" />
        <app-stat-card [label]="'Due in ' + limit() + ' Days'" [value]="count('Due Soon')" icon="calendar" accent="blue" />
        <app-stat-card label="Valid" [value]="count('Valid')" icon="shield" accent="green" />
      </section>
      <div class="erp-card">
        <div class="toolbar-card"><div class="filter-toolbar">
          <div class="segmented-tabs">
            @for (t of ['Attention', 'Expired', 'Due Soon', 'Valid', 'All']; track t) { <button type="button" class="segmented-tab" [class.active]="tab() === t" (click)="tab.set(t)">{{ t }}</button> }
          </div>
          <div class="search-input-wrap"><app-icon name="search" [size]="15" /><input type="search" class="form-control" placeholder="Search vehicle, driver, document..." aria-label="Search documents" [value]="query()" (input)="query.set($any($event.target).value)" /></div>
        </div></div>
        <app-data-table [rows]="rows()" [columns]="columns" [pageSize]="12" emptyTitle="Nothing needs attention" emptySubtitle="All documents in this view are in order.">
          <ng-template appCell="owner" let-row><div class="cell-stack"><span class="cell-title">{{ row.owner }}</span><span class="cell-sub">{{ row.ownerType }}</span></div></ng-template>
          <ng-template appCell="expiry" let-row><span class="tabular-nums">{{ date(row.expiry) }}</span></ng-template>
          <ng-template appCell="days" let-row><span class="tabular-nums" [class.text-danger]="row.days < 0">{{ row.days < 0 ? -row.days + ' day(s) ago' : row.days + ' day(s) left' }}</span></ng-template>
          <ng-template appCell="state" let-row><app-status-badge [label]="state(row.days)" [tone]="row.days < 0 ? 'danger' : row.days <= limit() ? 'warning' : 'success'" /></ng-template>
          <ng-template appCell="actions" let-row><a class="btn btn-soft btn-sm" [routerLink]="row.route">Update</a></ng-template>
        </app-data-table>
      </div>
    </div>
  `
})
export class ComplianceComponent {
  protected readonly store = inject(ErpStore);
  protected readonly tab = signal('Attention');
  protected readonly query = signal('');
  protected readonly limit = computed(() => this.store.company().alertDays || 30);
  protected readonly columns: TableColumn[] = [
    { key: 'owner', label: 'Vehicle / Driver / Party' }, { key: 'document', label: 'Document', sortable: true }, { key: 'expiry', label: 'Valid Till', sortable: true },
    { key: 'days', label: 'Time Left', sortable: true }, { key: 'state', label: 'Status' }, { key: 'actions', label: '', align: 'right' }
  ];
  protected state(days: number): string { return days < 0 ? 'Expired' : days <= this.limit() ? 'Due Soon' : 'Valid'; }
  protected count(s: string): number { return this.store.expiries().filter((e) => this.state(e.days) === s).length; }
  protected readonly week = computed(() => this.store.expiries().filter((e) => e.days >= 0 && e.days <= 7).length);
  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const t = this.tab();
    return this.store.expiries().filter((e) => (t === 'All' || (t === 'Attention' ? this.state(e.days) !== 'Valid' : this.state(e.days) === t)) && (!q || `${e.owner} ${e.document} ${e.ownerType}`.toLowerCase().includes(q)));
  });
  protected date = fmtDate;
  protected export(): void { exportCsv('document-expiry.csv', ['Owner', 'Type', 'Document', 'Valid Till', 'Days Left', 'Status'], this.rows().map((e) => [e.owner, e.ownerType, e.document, e.expiry, e.days, this.state(e.days)])); }
}
