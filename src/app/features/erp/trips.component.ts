import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { lrChargedKg, lrTotal } from '../../core/erp/erp.calc';
import { PAY_MODES, TRIP_EXPENSE_HEADS } from '../../core/erp/erp.lists';
import { Trip, TripStatus } from '../../core/erp/erp.models';
import { PATTERNS, addDays, daysTo, fmtDate, fmtDateTime, inr, num, sum, today } from '../../core/erp/erp.util';
import { AuthService } from '../../core/services/auth.service';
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
const STATUSES: TripStatus[] = ['Planned', 'In Transit', 'Reached', 'Delivered', 'Settled', 'Cancelled'];

@Component({
  selector: 'app-trips',
  standalone: true,
  imports: [ReactiveFormsModule, AppIconComponent, PageHeaderComponent, StatCardComponent, StatusBadgeComponent, DataTableComponent, AppCellDirective, ModalDrawerComponent, ConfirmDialogComponent, SearchableSelectComponent],
  templateUrl: './trips.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TripsComponent {
  protected readonly store = inject(ErpStore);
  protected readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  protected readonly statuses = STATUSES;
  protected readonly status = signal('All');
  protected readonly query = signal('');
  protected readonly createOpen = signal(false);
  protected readonly selectedLrs = signal<string[]>([]);
  protected readonly formError = signal<string | null>(null);
  protected readonly detailId = signal<string | null>(null);
  protected readonly cancelAsk = signal(false);
  private readonly tick = signal(0);

  protected readonly isDriver = computed(() => this.auth.role() === 'Driver');
  protected readonly canSeeMoney = computed(() => !this.isDriver());
  protected readonly modeOptions = opts(PAY_MODES);
  protected readonly headOptions = opts(TRIP_EXPENSE_HEADS);
  protected readonly paidByOptions = opts(['Driver', 'Company']);
  protected readonly vehicleModeOptions: SelectOption[] = [{ value: 'Own', label: 'Own vehicle' }, { value: 'Market', label: 'Market (hired) vehicle' }];

  protected readonly mine = computed(() => {
    const id = this.auth.currentUser()?.linkedDriverId;
    return this.isDriver() ? this.store.trips().filter((t) => t.driverId === id) : this.store.trips();
  });
  protected readonly rows = computed(() => {
    const s = this.status();
    const q = this.query().trim().toLowerCase();
    return this.mine().filter((t) => (s === 'All' || t.status === s) && (!q || `${t.tripNo} ${t.vehicleNo} ${t.driverName} ${t.from} ${t.to} ${this.store.vendorName(t.vendorId)}`.toLowerCase().includes(q)));
  });
  protected count(s: string): number { return s === 'All' ? this.mine().length : this.mine().filter((t) => t.status === s).length; }

  protected readonly columns = computed<TableColumn<Trip>[]>(() => [
    { key: 'tripNo', label: 'Trip No.', sortable: true }, { key: 'date', label: 'Start', sortable: true }, { key: 'vehicle', label: 'Vehicle' }, { key: 'driver', label: 'Driver' }, { key: 'lane', label: 'Lane' },
    ...(this.canSeeMoney() ? [{ key: 'freight', label: 'Freight', align: 'right' as const }, { key: 'profit', label: 'Profit', align: 'right' as const }] : []),
    { key: 'status', label: 'Status', sortable: true }, { key: 'actions', label: '', align: 'right' as const }
  ]);

  /** LRs that are booked and not yet on any trip. */
  protected readonly pendingLrs = computed(() => this.store.lrs().filter((l) => l.status === 'Booked'));
  protected readonly chosen = computed(() => this.pendingLrs().filter((l) => this.selectedLrs().includes(l.id)));
  protected readonly loadTon = computed(() => sum(this.chosen(), lrChargedKg) / 1000);
  protected readonly loadFreight = computed(() => sum(this.chosen(), lrTotal));

  protected readonly vehicleOptions = computed<SelectOption[]>(() => this.store.vehicles().filter((v) => v.status === 'Available').map((v) => ({ value: v.id, label: v.regNo, sublabel: `${v.type} · ${v.capacityTon} T` })));
  protected readonly driverOptions = computed<SelectOption[]>(() => this.store.drivers().filter((d) => d.status === 'Available').map((d) => ({ value: d.id, label: d.name, sublabel: d.phone })));
  protected readonly vendorOptions = computed<SelectOption[]>(() => this.store.transporters().filter((v) => v.status === 'Active').map((v) => ({ value: v.id, label: v.name, sublabel: `${v.city} · TDS ${v.tdsPct}%` })));

  protected readonly form = this.fb.nonNullable.group({
    date: [today(), Validators.required], etaDate: ['', Validators.required], vehicleMode: ['Own' as Trip['vehicleMode'], Validators.required],
    vehicleId: [''], driverId: [''], vendorId: [''], vehicleNo: ['', Validators.pattern(PATTERNS.regNo)], driverName: [''], driverPhone: ['', Validators.pattern(PATTERNS.mobile)],
    hireAmount: [0, Validators.min(0)], startKm: [0, Validators.min(0)], advance: [0, Validators.min(0)], advanceMode: ['UPI'], remarks: ['']
  });
  protected readonly mode = computed(() => { this.tick(); return this.form.controls.vehicleMode.value; });
  protected readonly margin = computed(() => { this.tick(); return this.loadFreight() - (+this.form.controls.hireAmount.value || 0); });

  protected readonly detail = computed(() => (this.detailId() ? this.store.trip(this.detailId()!) ?? null : null));
  protected readonly detailMoney = computed(() => (this.detail() ? this.store.tripMoney(this.detail()!) : null));
  protected readonly detailLrs = computed(() => this.store.lrs().filter((l) => this.detail()?.lrIds.includes(l.id)));
  protected readonly detailFuel = computed(() => this.store.data().fuel.filter((f) => f.tripId === this.detailId()));

  protected readonly statusForm = this.fb.nonNullable.group({ location: ['', Validators.required], note: [''], endKm: [0] });
  protected readonly advanceForm = this.fb.nonNullable.group({ date: [today(), Validators.required], amount: [0, [Validators.required, Validators.min(1)]], mode: ['UPI', Validators.required], remarks: [''] });
  protected readonly expenseForm = this.fb.nonNullable.group({ date: [today(), Validators.required], head: ['Toll / FASTag', Validators.required], amount: [0, [Validators.required, Validators.min(1)]], paidBy: ['Driver' as 'Driver' | 'Company', Validators.required], remarks: [''] });
  protected readonly actionError = signal<string | null>(null);

  protected money = inr; protected date = fmtDate; protected dateTime = fmtDateTime; protected num = num; protected lrTotal = lrTotal; protected kg = lrChargedKg;

  constructor() {
    this.form.valueChanges.subscribe(() => this.tick.update((n) => n + 1));
    const q = inject(ActivatedRoute).snapshot.queryParamMap;
    if (q.get('trip')) this.detailId.set(q.get('trip'));
    if (q.get('lr')) { this.openCreate(); this.toggleLr(q.get('lr')!); }
  }

  protected openCreate(): void {
    this.formError.set(null);
    this.selectedLrs.set([]);
    this.form.reset({ date: today(), vehicleMode: 'Own', advanceMode: 'UPI' });
    this.createOpen.set(true);
  }

  protected toggleLr(id: string): void {
    this.selectedLrs.update((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
    const first = this.chosen()[0];
    const lane = first ? this.store.route(first.from, first.to) : undefined;
    if (lane) this.form.patchValue({ etaDate: addDays(this.form.controls.date.value || today(), lane.transitDays), advance: this.form.controls.advance.value || lane.driverAdvance });
  }

  protected onVehicle(id: string): void {
    const v = this.store.vehicle(id);
    if (!v) return;
    const driverFree = this.store.driver(v.driverId)?.status === 'Available';
    this.form.patchValue({ startKm: v.odometer, driverId: driverFree ? v.driverId : '' });
  }

  private expired(label: string, d: string): string | null { return d && daysTo(d) < 0 ? `${label} expired on ${fmtDate(d)}` : null; }

  protected submit(): void {
    this.formError.set(null);
    const v = this.form.getRawValue();
    const lrs = this.chosen();
    const fail = (m: string) => { this.formError.set(m); };
    if (!lrs.length) return fail('Select at least one LR to load on this trip.');
    if (this.form.invalid) { this.form.markAllAsTouched(); return fail('Please correct the highlighted fields.'); }
    if (new Set(lrs.map((l) => l.from)).size > 1) return fail('All LRs on one trip must start from the same city.');
    if (v.etaDate < v.date) return fail('Expected arrival cannot be before the start date.');
    const last = lrs[lrs.length - 1];
    const lane = this.store.route(lrs[0].from, last.to);
    let trip: Partial<Trip>;
    if (v.vehicleMode === 'Own') {
      const veh = this.store.vehicle(v.vehicleId);
      const drv = this.store.driver(v.driverId);
      if (!veh) return fail('Select the vehicle.');
      if (!drv) return fail('Select the driver.');
      const doc = this.expired('Insurance', veh.insuranceExpiry) ?? this.expired('Fitness certificate', veh.fitnessExpiry) ?? this.expired('Permit', veh.permitExpiry);
      if (doc) return fail(`${veh.regNo} cannot be dispatched: ${doc}. Update it in the vehicle master.`);
      const lic = this.expired('Driving licence', drv.licenceExpiry);
      if (lic) return fail(`${drv.name} cannot be sent: ${lic}.`);
      if (this.loadTon() > veh.capacityTon) return fail(`Load is ${this.loadTon().toFixed(2)} T but ${veh.regNo} carries only ${veh.capacityTon} T.`);
      trip = { vehicleId: veh.id, vehicleNo: veh.regNo, driverId: drv.id, driverName: drv.name, driverPhone: drv.phone, vendorId: '', hireAmount: 0, startKm: v.startKm };
    } else {
      if (!v.vendorId) return fail('Select the transporter who is giving the vehicle.');
      if (!v.vehicleNo) return fail('Enter the market vehicle number.');
      if (!v.driverName || !v.driverPhone) return fail("Enter the driver's name and mobile number.");
      if (v.hireAmount <= 0) return fail('Enter the lorry hire amount agreed with the transporter.');
      if (v.advance > v.hireAmount) return fail('Advance cannot be more than the lorry hire amount.');
      trip = { vehicleId: '', vehicleNo: v.vehicleNo, driverId: '', driverName: v.driverName, driverPhone: v.driverPhone, vendorId: v.vendorId, hireAmount: v.hireAmount, startKm: 0 };
    }
    const saved = this.store.createTrip({
      id: '', tripNo: this.store.nextNo(this.store.company().tripPrefix || 'TRP', 'tripNo', 'trips', v.date), date: v.date, branchId: lrs[0].branchId, lrIds: lrs.map((l) => l.id), vehicleMode: v.vehicleMode,
      from: lrs[0].from, to: last.to, distanceKm: lane?.distanceKm ?? 0, endKm: 0, etaDate: v.etaDate, advances: v.advance > 0 ? [{ date: v.date, amount: v.advance, mode: v.advanceMode, remarks: 'Trip start advance' }] : [],
      expenses: [], events: [], status: 'Planned', remarks: v.remarks, ...trip
    } as Trip);
    this.createOpen.set(false);
    this.toast.success('Trip created', `${saved.tripNo} · ${saved.vehicleNo}. Start the trip once loading is done.`);
    this.openDetail(saved.id);
  }

  protected openDetail(id: string): void {
    this.detailId.set(id);
    this.actionError.set(null);
    const t = this.store.trip(id);
    this.statusForm.reset({ location: t?.status === 'Planned' ? t.from : t?.to ?? '', note: '', endKm: 0 });
    this.advanceForm.reset({ date: today(), amount: 0, mode: 'UPI', remarks: '' });
    this.expenseForm.reset({ date: today(), head: 'Toll / FASTag', amount: 0, paidBy: t?.vehicleMode === 'Market' ? 'Company' : 'Driver', remarks: '' });
  }

  protected nextStatus(t: Trip): TripStatus | null {
    return t.status === 'Planned' ? 'In Transit' : t.status === 'In Transit' ? 'Reached' : t.status === 'Reached' ? 'Delivered' : null;
  }
  protected nextLabel(t: Trip): string {
    return t.status === 'Planned' ? 'Start Trip' : t.status === 'In Transit' ? 'Mark Reached' : 'Mark Delivered';
  }

  protected advance(t: Trip): void {
    this.actionError.set(null);
    const next = this.nextStatus(t);
    const v = this.statusForm.getRawValue();
    if (!next) return;
    if (!v.location.trim()) { this.actionError.set('Enter the current location.'); return; }
    if (next === 'Delivered' && t.vehicleMode === 'Own') {
      if (v.endKm <= t.startKm) { this.actionError.set(`Closing odometer must be more than the opening reading of ${num(t.startKm)} km.`); return; }
      if (t.distanceKm && v.endKm - t.startKm > t.distanceKm * 1.5) { this.actionError.set(`That is ${num(v.endKm - t.startKm)} km for a ${num(t.distanceKm)} km route. Please check the reading.`); return; }
    }
    this.store.setTripStatus(t.id, next, v.location.trim(), v.note.trim(), next === 'Delivered' ? v.endKm : 0);
    this.toast.success(`Trip ${next.toLowerCase()}`, next === 'Delivered' ? 'Collect the POD and enter it under Proof of Delivery.' : t.tripNo);
    this.statusForm.reset({ location: next === 'Delivered' ? '' : t.to, note: '', endKm: 0 });
  }

  protected addNote(t: Trip): void {
    const v = this.statusForm.getRawValue();
    if (!v.location.trim()) { this.actionError.set('Enter the current location.'); return; }
    this.store.addTripNote(t.id, v.location.trim(), v.note.trim() || 'Location update');
    this.statusForm.patchValue({ note: '' });
    this.toast.info('Location updated', `${t.vehicleNo} at ${v.location}`);
  }

  protected addAdvance(t: Trip): void {
    if (this.advanceForm.invalid) { this.advanceForm.markAllAsTouched(); return; }
    const v = this.advanceForm.getRawValue();
    if (t.vehicleMode === 'Market' && this.store.tripMoney(t).advance + v.amount > t.hireAmount) { this.actionError.set('Total advance cannot be more than the lorry hire amount.'); return; }
    this.actionError.set(null);
    this.store.addAdvance(t.id, v);
    this.advanceForm.reset({ date: today(), amount: 0, mode: 'UPI', remarks: '' });
  }

  protected addExpense(t: Trip): void {
    if (this.expenseForm.invalid) { this.expenseForm.markAllAsTouched(); return; }
    this.store.addExpense(t.id, this.expenseForm.getRawValue());
    this.expenseForm.patchValue({ amount: 0, remarks: '' });
  }

  protected editable(t: Trip): boolean { return t.status !== 'Settled' && t.status !== 'Cancelled'; }

  protected confirmCancel(): void {
    const t = this.detail();
    if (t) { this.store.setTripStatus(t.id, 'Cancelled', t.from, 'Trip cancelled before departure'); this.toast.info('Trip cancelled', 'Its LRs are free to load on another vehicle.'); }
    this.cancelAsk.set(false);
  }
}
