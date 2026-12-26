import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ErpStore } from '../../core/erp/erp-store.service';
import { Role } from '../../core/erp/erp.models';
import { ADMIN_ROLE, ALL_SCREENS, ALWAYS_OPEN, STANDARD_ROLES, isStandardRole, savedRole, standardScreens } from '../../core/erp/roles.util';
import { AuthService } from '../../core/services/auth.service';
import { APP_MODULES } from '../../core/services/navigation.config';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ModalDrawerComponent } from '../../shared/components/modal-drawer/modal-drawer.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

interface RoleRow {
  /** Id of the saved record; empty for a standard role the company has not changed. */
  id: string;
  name: string;
  description: string;
  screens: string[];
  status: Role['status'];
  kind: 'Standard' | 'Standard, changed' | 'Custom';
  users: number;
  locked: boolean;
}

/** Screens a role can be given, grouped the way the menu shows them. The always-open ones are not offered. */
const GROUPS = APP_MODULES.map((m) => ({ id: m.id, label: m.label, items: m.items.filter((i) => !ALWAYS_OPEN.includes(i.route)) })).filter((g) => g.items.length);
const PICKABLE = ALL_SCREENS.filter((r) => !ALWAYS_OPEN.includes(r));

/** Administration › Roles & Permissions: create roles and tick the menus each one may open. */
@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [AppIconComponent, PageHeaderComponent, ModalDrawerComponent, ConfirmDialogComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .role-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
    .role-card { display: flex; flex-direction: column; gap: 12px; padding: 18px; }
    .role-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    .role-name { font-family: var(--font-display); font-size: 16px; font-weight: 700; color: var(--text-primary); }
    .role-kind { font-size: 11.5px; color: var(--text-muted); }
    .role-desc { font-size: 13px; color: var(--text-secondary, var(--text-muted)); min-height: 38px; }
    .role-facts { display: flex; gap: 18px; font-size: 12.5px; color: var(--text-muted); }
    .role-facts strong { color: var(--text-primary); font-size: 15px; margin-right: 4px; }
    .role-mods { display: flex; flex-wrap: wrap; gap: 6px; }
    .role-mod { font-size: 11.5px; padding: 3px 8px; border-radius: 999px; background: var(--bg-subtle); color: var(--text-muted); }
    .role-mod.on { background: var(--primary-50); color: var(--primary-700); }
    .role-actions { display: flex; gap: 8px; margin-top: auto; flex-wrap: wrap; }
    .perm-head { display: flex; align-items: center; justify-content: space-between; margin: 18px 0 8px; }
    .perm-head h3 { font-size: 14px; font-weight: 700; }
    .perm-group { border: 1px solid var(--border-color); border-radius: var(--radius-md); margin-bottom: 12px; overflow: hidden; }
    .perm-group-head { display: flex; align-items: center; gap: 10px; padding: 10px 14px; background: var(--bg-subtle); font-size: 13px; font-weight: 700; cursor: pointer; }
    .perm-group-head .count { margin-left: auto; font-weight: 500; font-size: 12px; color: var(--text-muted); }
    .perm-item { display: flex; align-items: flex-start; gap: 10px; padding: 9px 14px; border-top: 1px solid var(--border-subtle); cursor: pointer; }
    .perm-item:hover { background: var(--bg-subtle); }
    .perm-item input, .perm-group-head input { width: 16px; height: 16px; margin-top: 2px; accent-color: var(--primary-600); flex-shrink: 0; }
    .perm-label { font-size: 13px; font-weight: 600; color: var(--text-primary); display: block; }
    .perm-hint { font-size: 12px; color: var(--text-muted); display: block; }
  `],
  template: `
    <div class="page-stack">
      <app-page-header eyebrow="Administration" title="Roles & Permissions" subtitle="A role is a set of menus. Give each user a role on the Users screen.">
        <button type="button" class="btn btn-primary" (click)="open(null)"><app-icon name="plus" [size]="16" /> New Role</button>
      </app-page-header>

      <div class="info-note"><app-icon name="shield" [size]="15" /> Admin always has every menu. Every role gets the Dashboard. A change reaches a user the next time that user signs in or refreshes the page.</div>

      <section class="role-grid">
        @for (r of rows(); track r.name) {
          <article class="erp-card role-card">
            <div class="role-top">
              <div><div class="role-name">{{ r.name }}</div><div class="role-kind">{{ r.kind }}</div></div>
              <app-status-badge [label]="r.status" />
            </div>
            <p class="role-desc">{{ r.description || 'No description.' }}</p>
            <div class="role-facts">
              <span><strong class="tabular-nums">{{ r.locked ? pickable : count(r) }}</strong>of {{ pickable }} menus</span>
              <span><strong class="tabular-nums">{{ r.users }}</strong>user(s)</span>
            </div>
            <div class="role-mods">
              @for (g of groups; track g.id) { <span class="role-mod" [class.on]="r.locked || has(r, g.id)">{{ g.label }}</span> }
            </div>
            <div class="role-actions">
              @if (r.locked) {
                <span class="text-muted" style="font-size:12.5px">Full access. Cannot be changed.</span>
              } @else {
                <button type="button" class="btn btn-soft btn-sm" (click)="open(r)"><app-icon name="edit" [size]="14" /> Edit Menus</button>
                @if (r.kind === 'Standard, changed') { <button type="button" class="btn btn-ghost btn-sm" (click)="ask.set(r)">Reset to Standard</button> }
                @if (r.kind === 'Custom') { <button type="button" class="btn btn-ghost btn-sm" (click)="ask.set(r)"><app-icon name="trash" [size]="14" /> Delete</button> }
              }
            </div>
          </article>
        }
      </section>
    </div>

    <app-modal-drawer [open]="editing()" [title]="target() ? 'Menus of ' + target()!.name : 'New Role'" subtitle="Tick the screens this role may open." maxWidth="640px" (closed)="editing.set(false)">
      <div class="form-grid">
        <div class="form-field"><label class="form-label" for="role-name">Role Name <span class="form-required">*</span></label>
          <input id="role-name" class="form-control" maxlength="40" [value]="name()" [disabled]="nameLocked()" (input)="name.set($any($event.target).value)" placeholder="e.g. Branch Manager" />
          @if (nameLocked()) { <span class="form-hint">The name of a standard role cannot be changed.</span> }
        </div>
        <div class="form-field"><label class="form-label" for="role-status">Status</label>
          <select id="role-status" class="form-control" [value]="status()" (change)="status.set($any($event.target).value)"><option value="Active">Active</option><option value="Inactive">Inactive</option></select>
          <span class="form-hint">An inactive role opens only the Dashboard.</span>
        </div>
        <div class="form-field form-field-full"><label class="form-label" for="role-desc">Description</label>
          <input id="role-desc" class="form-control" maxlength="120" [value]="description()" (input)="description.set($any($event.target).value)" placeholder="Who gets this role" />
        </div>
      </div>

      <div class="perm-head">
        <h3>Menus <span class="text-muted" style="font-weight:500">· {{ picked().size }} of {{ pickable }} selected</span></h3>
        <span style="display:flex;gap:6px"><button type="button" class="btn btn-ghost btn-sm" (click)="setAll(true)">Select All</button><button type="button" class="btn btn-ghost btn-sm" (click)="setAll(false)">Clear</button></span>
      </div>
      @for (g of groups; track g.id) {
        <div class="perm-group">
          <label class="perm-group-head">
            <input type="checkbox" [checked]="groupCount(g.id) === g.items.length" [indeterminate]="groupCount(g.id) > 0 && groupCount(g.id) < g.items.length" (change)="toggleGroup(g.id, $any($event.target).checked)" />
            <span>{{ g.label }}</span><span class="count tabular-nums">{{ groupCount(g.id) }} / {{ g.items.length }}</span>
          </label>
          @for (i of g.items; track i.route) {
            <label class="perm-item">
              <input type="checkbox" [checked]="picked().has(i.route)" (change)="toggle(i.route, $any($event.target).checked)" />
              <span><span class="perm-label">{{ i.label }}</span><span class="perm-hint">{{ i.hint }}</span></span>
            </label>
          }
        </div>
      }

      <div modal-footer>
        @if (error()) { <span class="footer-error" role="alert"><app-icon name="alert-triangle" [size]="14" /> {{ error() }}</span> }
        <button type="button" class="btn btn-secondary" (click)="editing.set(false)">Cancel</button>
        <button type="button" class="btn btn-primary" (click)="save()">Save Role</button>
      </div>
    </app-modal-drawer>

    <app-confirm-dialog [open]="!!ask()" [title]="ask()?.kind === 'Custom' ? 'Delete role' : 'Reset to standard'" [confirmLabel]="ask()?.kind === 'Custom' ? 'Delete Role' : 'Reset Role'"
      [message]="ask()?.kind === 'Custom' ? 'The role ' + ask()?.name + ' will be deleted.' : ask()?.name + ' will go back to its standard menus.'" (cancelled)="ask.set(null)" (confirmed)="remove()" />
  `
})
export class RolesComponent {
  private readonly store = inject(ErpStore);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly groups = GROUPS;
  protected readonly pickable = PICKABLE.length;

  protected readonly rows = computed<RoleRow[]>(() => {
    const d = this.store.data();
    const users = (name: string) => d.users.filter((u) => u.role.toLowerCase() === name.toLowerCase()).length;
    const standard = STANDARD_ROLES.map((s): RoleRow => {
      const saved = savedRole(d.roles, s.name);
      const locked = s.name === ADMIN_ROLE;
      return { id: locked ? '' : saved?.id ?? '', name: s.name, description: (!locked && saved?.description) || s.description, screens: !locked && saved ? saved.permissions : standardScreens(s.name), status: !locked && saved ? saved.status : 'Active', kind: !locked && saved ? 'Standard, changed' : 'Standard', users: users(s.name), locked };
    });
    const custom = d.roles.filter((r) => !isStandardRole(r.name)).map((r): RoleRow => ({ id: r.id, name: r.name, description: r.description, screens: r.permissions, status: r.status, kind: 'Custom', users: users(r.name), locked: false }));
    return [...standard, ...custom];
  });

  protected readonly editing = signal(false);
  protected readonly target = signal<RoleRow | null>(null);
  protected readonly ask = signal<RoleRow | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly status = signal<Role['status']>('Active');
  protected readonly picked = signal<ReadonlySet<string>>(new Set());
  protected readonly nameLocked = computed(() => !!this.target() && this.target()!.kind !== 'Custom');

  protected count(r: RoleRow): number { return r.screens.filter((s) => PICKABLE.includes(s)).length; }
  protected has(r: RoleRow, groupId: string): boolean { return GROUPS.find((g) => g.id === groupId)!.items.some((i) => r.screens.includes(i.route)); }
  protected groupCount(groupId: string): number { return GROUPS.find((g) => g.id === groupId)!.items.filter((i) => this.picked().has(i.route)).length; }

  protected open(r: RoleRow | null): void {
    this.error.set(null);
    this.target.set(r);
    this.name.set(r?.name ?? '');
    this.description.set(r?.description ?? '');
    this.status.set(r?.status ?? 'Active');
    this.picked.set(new Set((r?.screens ?? []).filter((s) => PICKABLE.includes(s))));
    this.editing.set(true);
  }

  protected toggle(route: string, on: boolean): void {
    const next = new Set(this.picked());
    if (on) next.add(route); else next.delete(route);
    this.picked.set(next);
  }
  protected toggleGroup(groupId: string, on: boolean): void {
    const next = new Set(this.picked());
    for (const i of GROUPS.find((g) => g.id === groupId)!.items) { if (on) next.add(i.route); else next.delete(i.route); }
    this.picked.set(next);
  }
  protected setAll(on: boolean): void { this.picked.set(new Set(on ? PICKABLE : [])); }

  protected save(): void {
    const t = this.target();
    const name = (this.nameLocked() ? t!.name : this.name()).trim().replace(/\s+/g, ' ');
    this.error.set(null);
    if (name.length < 2) { this.error.set('Enter a role name.'); return; }
    if (!t || t.kind === 'Custom') {
      if (isStandardRole(name)) { this.error.set(`${name} is a standard role. Edit it from its own card.`); return; }
      if (this.store.data().roles.some((r) => r.id !== t?.id && r.name.toLowerCase() === name.toLowerCase())) { this.error.set('Another role already has this name.'); return; }
    }
    if (!this.picked().size && this.status() === 'Active') { this.error.set('Tick at least one menu, or make the role Inactive.'); return; }
    // Saved in menu order so the list reads the same on every screen and in the database.
    const permissions = PICKABLE.filter((r) => this.picked().has(r));
    this.store.save('roles', { id: t?.id ?? '', name, description: this.description().trim(), permissions, status: this.status() });
    // Users carry the role by name, so a renamed role takes its users along.
    if (t && t.kind === 'Custom' && t.name !== name) for (const u of this.store.data().users) if (u.role === t.name) this.store.save('users', { ...u, role: name });
    this.editing.set(false);
    this.toast.success('Role saved', `${name}: ${permissions.length} of ${PICKABLE.length} menus.`);
  }

  protected remove(): void {
    const r = this.ask();
    this.ask.set(null);
    if (!r?.id) return;
    if (r.kind === 'Custom') {
      const used = this.store.usage('roles', r.id);
      if (used) { this.toast.warning('Role is in use', used); return; }
      if (this.auth.role() === r.name) { this.toast.warning('Role is in use', 'You are signed in with this role.'); return; }
    }
    this.store.remove('roles', r.id);
    this.toast.info(r.kind === 'Custom' ? 'Role deleted' : 'Role reset', r.kind === 'Custom' ? r.name : `${r.name} is back to its standard menus.`);
  }
}
