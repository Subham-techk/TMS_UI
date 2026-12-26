import { ChangeDetectionStrategy, Component, HostListener, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { AuthService } from '../../core/services/auth.service';
import { ModuleNavService } from '../../core/services/module-nav.service';
import { HOME_ROUTE } from '../../core/services/navigation.config';
import { AppIconComponent, IconName } from '../../shared/components/app-icon/app-icon.component';

interface SearchResultItem { id: string; title: string; subtitle: string; category: string; icon: IconName; route: string; query?: Record<string, string>; }

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [FormsModule, RouterLink, AppIconComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderComponent {
  private readonly router = inject(Router);
  protected readonly store = inject(ErpStore);
  protected readonly auth = inject(AuthService);
  protected readonly nav = inject(ModuleNavService);
  protected readonly homeRoute = HOME_ROUTE;

  readonly toggleMobileSidebar = output<void>();

  protected readonly searchQuery = signal<string>('');
  protected readonly searchFocused = signal<boolean>(false);
  protected readonly notificationsOpen = signal<boolean>(false);
  protected readonly profileOpen = signal<boolean>(false);

  protected readonly alerts = computed(() => this.store.alerts().filter((a) => this.auth.canAccessRoute(a.route)));
  protected readonly unread = computed(() => this.alerts().filter((a) => !a.read).length);

  protected readonly searchResults = computed<SearchResultItem[]>(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (q.length < 2) return [];
    const out: SearchResultItem[] = [];
    const s = this.store;
    const can = (r: string) => this.auth.canAccessRoute(r);
    const hit = (...parts: (string | undefined)[]) => parts.join(' ').toLowerCase().includes(q);
    for (const m of this.nav.visibleModules()) for (const i of m.items) if (hit(i.label, i.hint)) out.push({ id: i.route, title: i.label, subtitle: i.hint, category: 'Menu', icon: i.icon, route: i.route });
    if (can('/sales/lr')) for (const l of s.lrs()) if (hit(l.lrNo, l.ewayBill, l.invoiceNo)) out.push({ id: l.id, title: `${l.lrNo} · ${l.from} → ${l.to}`, subtitle: `${s.customerName(l.consignorId)} (${l.status})`, category: 'LR', icon: 'file-text', route: '/sales/lr' });
    if (can('/dispatch/trips')) for (const t of s.trips()) if (hit(t.tripNo, t.vehicleNo, t.driverName)) out.push({ id: t.id, title: `${t.tripNo} · ${t.vehicleNo}`, subtitle: `${t.from} → ${t.to} (${t.status})`, category: 'Trip', icon: 'truck', route: '/dispatch/trips', query: { trip: t.id } });
    if (can('/sales/bookings')) for (const b of s.bookings()) if (hit(b.bookingNo, b.customerRef)) out.push({ id: b.id, title: b.bookingNo, subtitle: `${s.customerName(b.customerId)} (${b.status})`, category: 'Booking', icon: 'clipboard-list', route: '/sales/bookings' });
    if (can('/masters/customers')) for (const c of s.customers()) if (hit(c.name, c.code, c.gstin)) out.push({ id: c.id, title: c.name, subtitle: `${c.code} · ${c.city}`, category: 'Customer', icon: 'building', route: '/masters/customers' });
    if (can('/masters/vehicles')) for (const v of s.vehicles()) if (hit(v.regNo)) out.push({ id: v.id, title: v.regNo, subtitle: `${v.type} · ${v.status}`, category: 'Vehicle', icon: 'truck', route: '/masters/vehicles' });
    if (can('/masters/drivers')) for (const d of s.drivers()) if (hit(d.name, d.phone)) out.push({ id: d.id, title: d.name, subtitle: `${d.phone} · ${d.status}`, category: 'Driver', icon: 'users', route: '/masters/drivers' });
    if (can('/accounts/invoices')) for (const i of s.invoices()) if (hit(i.invoiceNo)) out.push({ id: i.id, title: i.invoiceNo, subtitle: s.customerName(i.customerId), category: 'Invoice', icon: 'wallet', route: '/accounts/invoices' });
    return out.slice(0, 8);
  });

  @HostListener('document:click', ['$event'])
  onDocClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.header-search-wrap')) this.searchFocused.set(false);
    if (!target?.closest('.notif-wrap')) this.notificationsOpen.set(false);
    if (!target?.closest('.profile-wrap')) this.profileOpen.set(false);
  }

  protected selectSearchResult(item: SearchResultItem): void {
    this.searchQuery.set('');
    this.searchFocused.set(false);
    this.router.navigate([item.route], { queryParams: item.query });
  }

  protected toggleNotifications(): void { this.profileOpen.set(false); this.notificationsOpen.update((v) => !v); }
  protected toggleProfile(): void { this.notificationsOpen.set(false); this.profileOpen.update((v) => !v); }

  protected openAlert(id: string, route: string): void {
    this.store.markAlertRead(id);
    this.notificationsOpen.set(false);
    this.router.navigateByUrl(route);
  }

  protected navigateAndClose(route: string): void { this.profileOpen.set(false); this.router.navigateByUrl(route); }

  protected signOut(): void {
    this.profileOpen.set(false);
    this.auth.logout();
  }
}
