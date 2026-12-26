import type { Router } from '@angular/router';
import type { CollectionKey } from '../../../core/erp/erp.models';
import type { ErpStore } from '../../../core/erp/erp-store.service';
import type { ToastService } from '../../../core/services/toast.service';
import type { IconName } from '../app-icon/app-icon.component';
import type { SelectOption } from '../searchable-select/searchable-select.component';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface FieldDef {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'file';
  options?: readonly string[] | ((store: ErpStore, value: any) => SelectOption[]);
  required?: boolean;
  pattern?: RegExp;
  patternMsg?: string;
  /** Force capital letters as the user types (GSTIN, PAN, vehicle number). */
  upper?: boolean;
  full?: boolean;
  hint?: string;
  min?: number;
  max?: number;
  maxLength?: number;
  placeholder?: string;
  readonly?: boolean;
}

export interface SectionDef {
  title: string;
  fields?: FieldDef[];
  /** A repeating group stored as an array on the record. */
  repeat?: { key: string; itemLabel: string; fields: FieldDef[]; blank: () => Record<string, unknown>; min?: number };
}

export interface ColumnDef<T = any> {
  key: string;
  label: string;
  value: (row: T, store: ErpStore) => string | number;
  sub?: (row: T, store: ErpStore) => string;
  kind?: 'text' | 'code' | 'badge' | 'money' | 'date' | 'expiry';
  align?: 'left' | 'right';
}

export interface StatDef { label: string; value: string | number; icon: IconName; accent: 'blue' | 'green' | 'amber' | 'red' | 'slate'; subtitle?: string; }

export interface CrudContext { store: ErpStore; router: Router; toast: ToastService; }

export interface RowAction<T = any> {
  icon: IconName;
  label: string;
  show?: (row: T, store: ErpStore) => boolean;
  run: (row: T, ctx: CrudContext) => void;
}

export interface CrudConfig<T = any> {
  key: CollectionKey;
  eyebrow: string;
  title: string;
  subtitle: string;
  singular: string;
  columns: ColumnDef<T>[];
  sections: SectionDef[];
  blank: (store: ErpStore) => T;
  /** Text matched by the search box. */
  search: (row: T, store: ErpStore) => string;
  statusField?: string;
  statusValues?: readonly string[];
  stats?: (rows: T[], store: ErpStore) => StatDef[];
  /** Cross-field rule. Return a message to block saving. */
  validate?: (value: T, store: ErpStore) => string | null;
  /** Fields that trigger `derive` when the user changes them. */
  watch?: string[];
  derive?: (value: T, store: ErpStore, changed: string) => Partial<T> | null;
  actions?: RowAction<T>[];
  /** Rows a signed-in driver may see; others see everything. */
  note?: string;
}
