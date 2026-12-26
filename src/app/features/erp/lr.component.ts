import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { findRate, lrChargedKg, lrPackages, lrTotal } from '../../core/erp/erp.calc';
import { FREIGHT_TERMS, PACKING } from '../../core/erp/erp.lists';
import { Booking, LorryReceipt, LrItem } from '../../core/erp/erp.models';
import { PATTERNS, addDays, amountInWords, exportCsv, fmtDate, inr, num, today } from '../../core/erp/erp.util';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { AppCellDirective, DataTableComponent, TableColumn } from '../../shared/components/data-table/data-table.component';
import { ModalDrawerComponent } from '../../shared/components/modal-drawer/modal-drawer.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SearchableSelectComponent, SelectOption } from '../../shared/components/searchable-select/searchable-select.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

const opts = (list: readonly string[]): SelectOption[] => list.map((v) => ({ value: v, label: v }));
const STATUSES = ['Booked', 'Loaded', 'In Transit', 'Delivered', 'POD Received', 'Billed', 'Cancelled'];

@Component({
  selector: 'app-lr',
  standalone: true,
  imports: [ReactiveFormsModule, AppIconComponent, PageHeaderComponent, StatCardComponent, StatusBadgeComponent, DataTableComponent, AppCellDirective, ModalDrawerComponent, ConfirmDialogComponent, SearchableSelectComponent],
  templateUrl: './lr.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LrComponent {
  protected readonly store = inject(ErpStore);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly statuses = STATUSES;
  protected readonly status = signal('All');
  protected readonly query = signal('');
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<LorryReceipt | null>(null);
  protected readonly printing = signal<LorryReceipt | null>(null);
  protected readonly cancelTarget = signal<LorryReceipt | null>(null);
  protected readonly formError = signal<string | null>(null);
  private readonly tick = signal(0);

  protected readonly termOptions = opts(FREIGHT_TERMS);
  protected readonly packingOptions = opts(PACKING);
  protected readonly deliveryOptions = opts(['Door Delivery', 'Godown Delivery']);
  protected readonly riskOptions = opts(["Owner's Risk", "Carrier's Risk"]);
  protected readonly customerOptions = computed<SelectOption[]>(() => this.store.customers().filter((c) => c.status !== 'Inactive').map((c) => ({ value: c.id, label: c.name, sublabel: `${c.city} · ${c.gstin || 'Unregistered'}` })));
  protected readonly cityOptions = computed(() => opts(this.store.cities()));
  protected readonly branchOptions = computed<SelectOption[]>(() => this.store.branches().map((b) => ({ value: b.id, label: b.name })));
  protected readonly bookingOptions = computed<SelectOption[]>(() => {
    const current = this.editing()?.bookingId;
    return this.store.bookings().filter((b) => b.status === 'Confirmed' || b.id === current).map((b) => ({ value: b.id, label: b.bookingNo, sublabel: `${this.store.customerName(b.customerId)} · ${b.from} → ${b.to}` }));
  });
  protected readonly materialOptions = computed<SelectOption[]>(() => this.store.materials().map((m) => ({ value: m.name, label: m.name })));

  protected readonly columns: TableColumn<LorryReceipt>[] = [
    { key: 'lrNo', label: 'LR No.', sortable: true }, { key: 'date', label: 'Date', sortable: true },
    { key: 'parties', label: 'Consignor → Consignee' }, { key: 'lane', label: 'Lane' }, { key: 'load', label: 'Load' },
    { key: 'eway', label: 'E-way Bill' }, { key: 'amount', label: 'Freight', align: 'right', sortable: true, valueFn: (l) => lrTotal(l) },
    { key: 'status', label: 'Status', sortable: true }, { key: 'actions', label: 'Actions', align: 'right' }
  ];

  protected readonly rows = computed(() => {
    const s = this.status();
    const q = this.query().trim().toLowerCase();
    return this.store.lrs().filter((l) => (s === 'All' || l.status === s) && (!q || `${l.lrNo} ${this.store.customerName(l.consignorId)} ${this.store.customerName(l.consigneeId)} ${l.from} ${l.to} ${l.ewayBill} ${l.invoiceNo}`.toLowerCase().includes(q)));
  });
  protected count(s: string): number { return s === 'All' ? this.store.lrs().length : this.store.lrs().filter((l) => l.status === s).length; }
  protected readonly waitingVehicle = computed(() => this.store.lrs().filter((l) => l.status === 'Booked').length);
  protected readonly monthCount = computed(() => this.store.lrs().filter((l) => l.date.slice(0, 7) === today().slice(0, 7) && l.status !== 'Cancelled').length);

  protected readonly form = this.fb.nonNullable.group({
    lrNo: ['', Validators.required], date: [today(), Validators.required], branchId: ['', Validators.required], bookingId: [''],
    customerId: ['', Validators.required], consignorId: ['', Validators.required], consigneeId: ['', Validators.required],
    from: ['', Validators.required], to: ['', Validators.required], pickupAddress: ['', Validators.required], deliveryAddress: ['', Validators.required],
    freightTerms: ['To Be Billed' as LorryReceipt['freightTerms'], Validators.required], deliveryType: ['Door Delivery' as LorryReceipt['deliveryType']], riskType: ["Owner's Risk" as LorryReceipt['riskType']],
    items: this.fb.array([this.itemGroup()]),
    invoiceNo: ['', Validators.required], invoiceDate: [today(), Validators.required], invoiceValue: [0, [Validators.required, Validators.min(1)]],
    ewayBill: ['', Validators.pattern(PATTERNS.eway)], ewayExpiry: [''],
    freight: [0, [Validators.required, Validators.min(1)]], loading: [0, Validators.min(0)], unloading: [0, Validators.min(0)], detention: [0, Validators.min(0)], docket: [0, Validators.min(0)], remarks: ['']
  });

  protected readonly total = computed(() => { this.tick(); const v = this.form.getRawValue(); return lrTotal(v as unknown as LorryReceipt); });
  protected get items(): FormArray { return this.form.controls.items; }

  protected money = inr; protected date = fmtDate; protected num = num; protected words = amountInWords;
  protected lrTotal = lrTotal; protected pkgs = lrPackages; protected kg = lrChargedKg;

  constructor() {
    this.form.valueChanges.subscribe(() => this.tick.update((n) => n + 1));
    const bookingId = inject(ActivatedRoute).snapshot.queryParamMap.get('booking');
    const booking = bookingId ? this.store.booking(bookingId) : undefined;
    if (booking) { this.openCreate(); this.applyBooking(booking); }
  }

  private itemGroup(i?: LrItem) {
    return this.fb.nonNullable.group({
      description: [i?.description ?? '', Validators.required], packing: [i?.packing ?? 'Box', Validators.required],
      packages: [i?.packages ?? 0, [Validators.required, Validators.min(1)]], actualKg: [i?.actualKg ?? 0, [Validators.required, Validators.min(1)]], chargedKg: [i?.chargedKg ?? 0, [Validators.required, Validators.min(1)]]
    });
  }
  protected addItem(): void { this.items.push(this.itemGroup()); }
  protected removeItem(i: number): void { if (this.items.length > 1) this.items.removeAt(i); }
  private setItems(list: LrItem[]): void { this.items.clear(); (list.length ? list : [undefined]).forEach((i) => this.items.push(this.itemGroup(i))); }

  protected openCreate(): void {
    this.editing.set(null);
    this.formError.set(null);
    this.form.reset({ lrNo: this.store.nextNo(this.store.company().lrPrefix || 'LR', 'lrNo', 'lrs'), date: today(), branchId: this.store.branches()[0]?.id ?? '', invoiceDate: today(), freightTerms: 'To Be Billed', deliveryType: 'Door Delivery', riskType: "Owner's Risk" });
    this.setItems([]);
    this.drawerOpen.set(true);
  }

  protected openEdit(l: LorryReceipt): void {
    if (l.status === 'Billed' || l.status === 'Cancelled') { this.toast.warning(`LR is ${l.status.toLowerCase()}`, l.status === 'Billed' ? 'Cancel the freight invoice first to change this LR.' : 'A cancelled LR cannot be changed.'); return; }
    this.editing.set(l);
    this.formError.set(null);
    this.form.reset({ ...l });
    this.setItems(l.items);
    this.drawerOpen.set(true);
  }

  protected onBooking(id: string): void { const b = this.store.booking(id); if (b) this.applyBooking(b); }

  private applyBooking(b: Booking): void {
    const rate = findRate(this.store.rates(), b.customerId, b.from, b.to, b.vehicleType, b.date);
    const kg = Math.round(b.weightTon * 1000);
    this.form.patchValue({ bookingId: b.id, branchId: b.branchId, customerId: b.customerId, consignorId: b.consignorId, consigneeId: b.consigneeId, from: b.from, to: b.to, pickupAddress: b.pickupAddress, deliveryAddress: b.deliveryAddress, freightTerms: b.freightTerms, freight: b.freight, loading: rate?.loadingCharge ?? 0, unloading: rate?.unloadingCharge ?? 0 });
    this.setItems([{ description: b.material, packing: this.store.materials().find((m) => m.name === b.material)?.packing ?? 'Box', packages: b.packages, actualKg: kg, chargedKg: kg }]);
  }

  protected onParty(kind: 'consignorId' | 'consigneeId', id: string): void {
    const c = this.store.customer(id);
    if (c) this.form.patchValue(kind === 'consignorId' ? { pickupAddress: `${c.address}, ${c.city} - ${c.pincode}` } : { deliveryAddress: `${c.address}, ${c.city} - ${c.pincode}` });
  }

  /** E-way bill validity is one day for every 200 km. */
  protected suggestEwayExpiry(): void {
    const v = this.form.getRawValue();
    const km = this.store.route(v.from, v.to)?.distanceKm;
    if (v.ewayBill && !v.ewayExpiry && km) this.form.patchValue({ ewayExpiry: addDays(v.date, Math.ceil(km / 200)) });
  }

  protected bad(name: string): boolean { const c = this.form.get(name); return !!c && c.touched && c.invalid; }

  protected submit(): void {
    this.formError.set(null);
    const v = this.form.getRawValue();
    if (this.form.invalid) { this.form.markAllAsTouched(); this.formError.set('Please fill the highlighted fields. Each goods line needs packages and weight.'); return; }
    if (v.from === v.to) { this.formError.set('From and To cannot be the same place.'); return; }
    if (v.consignorId === v.consigneeId) { this.formError.set('Consignor and consignee cannot be the same party.'); return; }
    if (v.date > today()) { this.formError.set('LR date cannot be in the future.'); return; }
    if (v.invoiceValue > 50000 && !v.ewayBill) { this.formError.set('E-way bill number is required when the goods value is above ₹50,000.'); return; }
    if (v.ewayBill && !v.ewayExpiry) { this.formError.set('Enter the e-way bill validity date.'); return; }
    if (v.ewayExpiry && v.ewayExpiry < v.date) { this.formError.set('E-way bill validity cannot be before the LR date.'); return; }
    if (v.items.some((i) => i.chargedKg < i.actualKg)) { this.formError.set('Charged weight cannot be less than actual weight.'); return; }
    if (this.store.lrs().some((l) => l.lrNo === v.lrNo && l.id !== this.editing()?.id)) { this.formError.set(`LR number ${v.lrNo} is already used.`); return; }
    const base = this.editing() ?? { id: '', tripId: '', billId: '', pod: null, status: 'Booked' as const };
    const saved = this.store.saveLr({ ...base, ...v } as LorryReceipt);
    this.drawerOpen.set(false);
    if (this.editing()) this.toast.success('LR updated', saved.lrNo);
    else { this.toast.success('LR created', `${saved.lrNo} is ready. Place a vehicle from Trips & Dispatch.`); this.printing.set(saved); }
    this.router.navigate([], { queryParams: {} });
  }

  protected confirmCancel(): void {
    const l = this.cancelTarget();
    if (l) { this.store.cancelLr(l.id); this.toast.info('LR cancelled', l.lrNo); }
    this.cancelTarget.set(null);
  }

  protected print(): void { window.print(); }
  protected gstPayer(l: LorryReceipt): string { const m = this.store.customer(l.customerId)?.gstMechanism ?? 'RCM 5%'; return m.startsWith('RCM') ? 'Consignor / Consignee (Reverse Charge)' : m === 'Exempt' ? 'Exempt' : 'Transporter (Forward Charge)'; }
  protected export(): void {
    exportCsv('lr-register.csv', ['LR No', 'Date', 'Consignor', 'Consignee', 'From', 'To', 'Packages', 'Charged Kg', 'E-way Bill', 'Freight', 'Status'],
      this.rows().map((l) => [l.lrNo, l.date, this.store.customerName(l.consignorId), this.store.customerName(l.consigneeId), l.from, l.to, lrPackages(l), lrChargedKg(l), l.ewayBill, lrTotal(l), l.status]));
  }
}
