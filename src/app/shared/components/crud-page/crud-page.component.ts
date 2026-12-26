import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormArray, FormBuilder, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ErpStore } from '../../../core/erp/erp-store.service';
import { daysTo, exportCsv, fmtDate, inr } from '../../../core/erp/erp.util';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';
import { AppCellDirective, DataTableComponent, TableColumn } from '../data-table/data-table.component';
import { ModalDrawerComponent } from '../modal-drawer/modal-drawer.component';
import { PageHeaderComponent } from '../page-header/page-header.component';
import { SearchableSelectComponent, SelectOption } from '../searchable-select/searchable-select.component';
import { StatCardComponent } from '../stat-card/stat-card.component';
import { StatusBadgeComponent } from '../status-badge/status-badge.component';
import { CrudConfig, FieldDef, SectionDef } from './crud.types';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** List, search, add, edit and delete screen driven entirely by a `CrudConfig`. */
@Component({
  selector: 'app-crud-page',
  standalone: true,
  imports: [NgTemplateOutlet, ReactiveFormsModule, AppIconComponent, PageHeaderComponent, StatCardComponent, StatusBadgeComponent, DataTableComponent, AppCellDirective, ModalDrawerComponent, ConfirmDialogComponent, SearchableSelectComponent],
  templateUrl: './crud-page.component.html',
  styleUrl: './crud-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CrudPageComponent {
  protected readonly store = inject(ErpStore);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly cfg: CrudConfig = inject(ActivatedRoute).snapshot.data['config'];

  protected readonly status = signal<string>('All');
  protected readonly query = signal<string>('');
  protected readonly drawerOpen = signal<boolean>(false);
  protected readonly editing = signal<Row | null>(null);
  protected readonly deleteTarget = signal<Row | null>(null);
  protected readonly activeTab = signal<number>(0);
  protected readonly formError = signal<string | null>(null);
  /** Bumped on every form change so option lists that depend on other fields refresh. */
  private readonly formTick = signal<number>(0);

  protected form: FormGroup = this.fb.group({});
  protected readonly tabbed = this.cfg.sections.length > 3;

  protected readonly allRows = computed<Row[]>(() => this.store.data()[this.cfg.key] as Row[]);
  protected readonly rows = computed<Row[]>(() => {
    const s = this.status();
    const q = this.query().trim().toLowerCase();
    const field = this.cfg.statusField;
    return this.allRows().filter((r) => (s === 'All' || !field || r[field] === s) && (!q || this.cfg.search(r, this.store).toLowerCase().includes(q)));
  });
  protected readonly stats = computed(() => this.cfg.stats?.(this.allRows(), this.store) ?? []);
  protected readonly columns: TableColumn<Row>[] = [
    ...this.cfg.columns.map((c) => ({ key: c.key, label: c.label, sortable: true, align: c.align ?? (c.kind === 'money' ? ('right' as const) : undefined), valueFn: (r: Row) => c.value(r, this.store) })),
    { key: '__actions', label: 'Actions', align: 'right' as const }
  ];

  protected count(status: string): number {
    const f = this.cfg.statusField!;
    return status === 'All' ? this.allRows().length : this.allRows().filter((r) => r[f] === status).length;
  }

  protected money = inr;
  protected date = fmtDate;
  protected expiryTone(d: string): 'danger' | 'warning' | 'success' | 'neutral' {
    if (!d) return 'neutral';
    const n = daysTo(d);
    return n < 0 ? 'danger' : n <= (this.store.company().alertDays || 30) ? 'warning' : 'success';
  }
  protected expiryText(d: string): string {
    if (!d) return 'Not entered';
    const n = daysTo(d);
    return n < 0 ? `Expired ${-n}d ago` : n === 0 ? 'Expires today' : `${n}d left`;
  }

  protected optionsFor(f: FieldDef, group: AbstractControl): SelectOption[] {
    this.formTick();
    if (!f.options) return [];
    if (typeof f.options === 'function') return f.options(this.store, { ...this.form.getRawValue(), ...group.getRawValue() });
    return f.options.map((v) => ({ value: v, label: v }));
  }

  protected arr(key: string): FormArray { return this.form.get(key) as FormArray; }
  protected asGroup(c: AbstractControl): FormGroup { return c as FormGroup; }

  protected openCreate(): void { this.open(null, this.cfg.blank(this.store) as Row); }
  protected openEdit(row: Row): void { this.open(row, row); }

  private open(original: Row | null, value: Row): void {
    this.editing.set(original);
    this.form = this.buildForm(value);
    this.formError.set(null);
    this.activeTab.set(0);
    this.form.valueChanges.subscribe(() => this.formTick.update((n) => n + 1));
    for (const key of this.cfg.watch ?? []) {
      this.form.get(key)?.valueChanges.subscribe(() => {
        // Runs after the control has its new value.
        queueMicrotask(() => {
          const patch = this.cfg.derive?.(this.form.getRawValue(), this.store, key);
          if (patch) this.form.patchValue(patch, { emitEvent: false });
          this.formTick.update((n) => n + 1);
        });
      });
    }
    this.drawerOpen.set(true);
  }

  private control(f: FieldDef, value: unknown) {
    const v: ValidatorFn[] = [];
    if (f.required) v.push(Validators.required);
    if (f.pattern) v.push(Validators.pattern(f.pattern));
    if (f.min !== undefined) v.push(Validators.min(f.min));
    if (f.max !== undefined) v.push(Validators.max(f.max));
    if (f.maxLength) v.push(Validators.maxLength(f.maxLength));
    return this.fb.control(value ?? (f.type === 'number' ? 0 : ''), v);
  }

  private itemGroup(fields: FieldDef[], value: Row): FormGroup {
    return this.fb.group(Object.fromEntries(fields.map((f) => [f.key, this.control(f, value[f.key])])));
  }

  private buildForm(value: Row): FormGroup {
    const controls: Record<string, AbstractControl> = {};
    for (const s of this.cfg.sections) {
      for (const f of s.fields ?? []) controls[f.key] = this.control(f, value[f.key]);
      if (s.repeat) controls[s.repeat.key] = this.fb.array(((value[s.repeat.key] as Row[]) ?? []).map((item) => this.itemGroup(s.repeat!.fields, item)));
    }
    return this.fb.group(controls);
  }

  protected addItem(s: SectionDef): void { this.arr(s.repeat!.key).push(this.itemGroup(s.repeat!.fields, s.repeat!.blank())); }
  protected removeItem(s: SectionDef, i: number): void { this.arr(s.repeat!.key).removeAt(i); }

  protected onInput(f: FieldDef, group: AbstractControl, event: Event): void {
    if (!f.upper) return;
    const el = event.target as HTMLInputElement;
    const upper = el.value.toUpperCase().replace(/\s+/g, '');
    if (upper !== el.value) group.get(f.key)?.setValue(upper);
  }

  protected onFile(f: FieldDef, group: AbstractControl, event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) group.get(f.key)?.setValue(file.name);
  }

  protected errorOf(f: FieldDef, group: AbstractControl): string | null {
    const c = group.get(f.key);
    if (!c || !c.touched || !c.errors) return null;
    if (c.errors['required']) return `${f.label} is required.`;
    if (c.errors['pattern']) return f.patternMsg ?? `${f.label} is not in the right format.`;
    if (c.errors['min']) return `${f.label} cannot be less than ${f.min}.`;
    if (c.errors['max']) return `${f.label} cannot be more than ${f.max}.`;
    return `${f.label} is not valid.`;
  }

  protected sectionInvalid(s: SectionDef): boolean {
    const bad = (c: AbstractControl | null) => !!c && c.invalid && c.touched;
    return (s.fields ?? []).some((f) => bad(this.form.get(f.key))) || (!!s.repeat && bad(this.form.get(s.repeat.key)));
  }

  protected submit(): void {
    this.formError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const first = this.cfg.sections.findIndex((s) => this.sectionInvalid(s));
      if (first >= 0) this.activeTab.set(first);
      this.formError.set('Please correct the highlighted fields.');
      return;
    }
    const short = this.cfg.sections.find((s) => s.repeat?.min && this.arr(s.repeat.key).length < s.repeat.min);
    if (short) {
      this.activeTab.set(this.cfg.sections.indexOf(short));
      this.formError.set(`Add at least ${short.repeat!.min} ${short.repeat!.itemLabel.toLowerCase()}.`);
      return;
    }
    const value = { ...(this.editing() ?? this.cfg.blank(this.store)), ...this.form.getRawValue() } as Row;
    const problem = this.cfg.validate?.(value, this.store) ?? null;
    if (problem) {
      this.formError.set(problem);
      return;
    }
    this.store.save(this.cfg.key, value as never);
    this.drawerOpen.set(false);
    this.toast.success(`${this.cfg.singular} ${this.editing() ? 'updated' : 'saved'}`);
  }

  protected askDelete(row: Row): void {
    const reason = this.store.usage(this.cfg.key, row['id']);
    if (reason) this.toast.warning(`Cannot delete this ${this.cfg.singular.toLowerCase()}`, reason);
    else this.deleteTarget.set(row);
  }

  protected confirmDelete(): void {
    const row = this.deleteTarget();
    if (!row) return;
    this.store.remove(this.cfg.key, row['id']);
    this.deleteTarget.set(null);
    this.toast.info(`${this.cfg.singular} deleted`);
  }

  protected runAction(index: number, row: Row): void {
    this.cfg.actions![index].run(row, { store: this.store, router: this.router, toast: this.toast });
  }

  protected export(): void {
    exportCsv(`${this.cfg.key}.csv`, this.cfg.columns.map((c) => c.label), this.rows().map((r) => this.cfg.columns.map((c) => c.value(r, this.store))));
  }
}
