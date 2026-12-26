import { APP_MODULES, ROUTE_ROLES } from '../services/navigation.config';
import { Role } from './erp.models';

/** The role that always has every screen, so a company can never lock itself out. */
export const ADMIN_ROLE = 'Admin';
/** Screens every signed-in user gets, whatever the role. */
export const ALWAYS_OPEN: readonly string[] = ['/dashboard'];

/** Roles that exist in every company without being saved on the server. */
export const STANDARD_ROLES: readonly { name: string; description: string }[] = [
  { name: 'Admin', description: 'Owner or director. Every screen, including company setup and roles.' },
  { name: 'Dispatcher', description: 'Traffic desk: masters, booking, LR, trips, tracking, POD and fleet.' },
  { name: 'Accountant', description: 'Accounts desk: invoices, receipts, payments, settlements and reports.' },
  { name: 'Driver', description: 'Sees only the trips given to this driver and enters diesel slips.' }
];

/** Every screen that can be switched on or off for a role. */
export const ALL_SCREENS: readonly string[] = APP_MODULES.flatMap((m) => m.items.map((i) => i.route));

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const isStandardRole = (name: string): boolean => STANDARD_ROLES.some((r) => same(r.name, name));

/** Screens a standard role opens when the company has not changed it. */
export function standardScreens(name: string): string[] {
  const std = STANDARD_ROLES.find((r) => same(r.name, name));
  if (!std) return [];
  return ALL_SCREENS.filter((route) => (ROUTE_ROLES[route] as string[]).includes(std.name));
}

/** The saved role with this name, if the company has created or changed one. */
export const savedRole = (roles: readonly Role[], name: string): Role | undefined => roles.find((r) => same(r.name, name));

/** Role names offered when a user is created: the standard four plus the company's own active roles. */
export function roleNames(roles: readonly Role[]): string[] {
  const own = roles.filter((r) => r.status === 'Active' && !isStandardRole(r.name)).map((r) => r.name);
  return [...STANDARD_ROLES.map((r) => r.name), ...own];
}

/** Whether a role may open a screen. A saved role wins over the standard list of the same name. */
export function roleCan(role: string, route: string, roles: readonly Role[]): boolean {
  if (same(role, ADMIN_ROLE) || ALWAYS_OPEN.includes(route) || !(route in ROUTE_ROLES)) return true;
  const saved = savedRole(roles, role);
  if (saved) return saved.status === 'Active' && saved.permissions.includes(route);
  return standardScreens(role).includes(route);
}
