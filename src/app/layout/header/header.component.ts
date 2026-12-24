import { ChangeDetectionStrategy, Component, HostListener, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { UserRole } from '../../core/models/tms.models';
import { AuthService, DEMO_ACCOUNTS } from '../../core/services/auth.service';
import { ModuleNavService } from '../../core/services/module-nav.service';
import { HOME_ROUTE } from '../../core/services/navigation.config';
import { TmsStoreService } from '../../core/services/tms-store.service';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent, IconName } from '../../shared/components/app-icon/app-icon.component';

interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  icon: IconName;
  route: string;
}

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
  protected readonly store = inject(TmsStoreService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly nav = inject(ModuleNavService);
  protected readonly homeRoute = HOME_ROUTE;

  readonly toggleMobileSidebar = output<void>();

  protected readonly demoRoles: UserRole[] = DEMO_ACCOUNTS.map((a) => a.role);
  protected readonly searchQuery = signal<string>('');
  protected readonly notifQuery = signal<string>('');
  protected readonly searchFocused = signal<boolean>(false);
  protected readonly notificationsOpen = signal<boolean>(false);
  protected readonly profileOpen = signal<boolean>(false);

  protected readonly filteredNotifications = computed(() => {
    const q = this.notifQuery().trim().toLowerCase();
    const list = this.store.notifications();
    if (!q) return list;
    return list.filter(
      (n) => n.title.toLowerCase().includes(q) || n.message.toLowerCase().includes(q)
    );
  });

  protected readonly searchResults = computed<SearchResultItem[]>(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return [];

    const results: SearchResultItem[] = [];

    for (const t of this.store.trips()) {
      if (
        this.auth.canAccessRoute('/trips') &&
        (t.bookingRef.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          t.origin.toLowerCase().includes(q) ||
          t.destination.toLowerCase().includes(q))
      ) {
        results.push({
          id: t.id,
          title: `${t.bookingRef} · ${t.origin} → ${t.destination}`,
          subtitle: `${t.customerName} (${t.status})`,
          category: 'Trip',
          icon: 'route',
          route: '/trips'
        });
      }
    }

    for (const v of this.store.vehicles()) {
      if (
        this.auth.canAccessRoute('/vehicles') &&
        (v.unitNumber.toLowerCase().includes(q) ||
          v.licensePlate.toLowerCase().includes(q) ||
          `${v.make} ${v.model}`.toLowerCase().includes(q))
      ) {
        results.push({
          id: v.id,
          title: `${v.unitNumber} · ${v.make} ${v.model}`,
          subtitle: `${v.licensePlate} · ${v.status}`,
          category: 'Vehicle',
          icon: 'truck',
          route: '/vehicles'
        });
      }
    }

    for (const d of this.store.drivers()) {
      if (
        this.auth.canAccessRoute('/drivers') &&
        (d.fullName.toLowerCase().includes(q) || d.employeeCode.toLowerCase().includes(q))
      ) {
        results.push({
          id: d.id,
          title: d.fullName,
          subtitle: `${d.employeeCode} · ${d.status}`,
          category: 'Driver',
          icon: 'users',
          route: '/drivers'
        });
      }
    }

    for (const p of this.store.parties()) {
      const targetRoute = p.kind === 'Customer' ? '/parties/customers' : '/parties/vendors';
      if (
        this.auth.canAccessRoute(targetRoute) &&
        (p.companyName.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
      ) {
        results.push({
          id: p.id,
          title: p.companyName,
          subtitle: `${p.kind} · ${p.city}`,
          category: p.kind,
          icon: 'building',
          route: targetRoute
        });
      }
    }

    for (const inv of this.store.invoices()) {
      if (
        this.auth.canAccessRoute('/finance/invoices') &&
        (inv.invoiceNumber.toLowerCase().includes(q) || inv.customerName.toLowerCase().includes(q))
      ) {
        results.push({
          id: inv.id,
          title: inv.invoiceNumber,
          subtitle: `${inv.customerName} · ${inv.status}`,
          category: 'Invoice',
          icon: 'file-text',
          route: '/finance/invoices'
        });
      }
    }

    return results.slice(0, 8);
  });

  @HostListener('document:click', ['$event'])
  onDocClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.header-search-wrap')) {
      this.searchFocused.set(false);
    }
    if (!target?.closest('.notif-wrap')) {
      this.notificationsOpen.set(false);
    }
    if (!target?.closest('.profile-wrap')) {
      this.profileOpen.set(false);
    }
  }

  protected selectSearchResult(item: SearchResultItem): void {
    this.searchQuery.set('');
    this.searchFocused.set(false);
    this.router.navigateByUrl(item.route);
  }

  protected toggleNotifications(): void {
    this.profileOpen.set(false);
    this.notificationsOpen.update((v) => !v);
  }

  protected toggleProfile(): void {
    this.notificationsOpen.set(false);
    this.profileOpen.update((v) => !v);
  }

  protected openNotificationRoute(id: string, route?: string): void {
    this.store.markNotificationRead(id);
    this.notificationsOpen.set(false);
    if (route && this.auth.canAccessRoute(route)) {
      this.router.navigateByUrl(route);
    }
  }

  protected navigateAndClose(route: string): void {
    this.profileOpen.set(false);
    this.router.navigateByUrl(route);
  }

  protected switchRole(role: UserRole): void {
    this.auth.loginAsRole(role);
    this.profileOpen.set(false);
    this.toast.info(`Switched to ${role}`, `Modules and menus updated for ${role} role.`);
    this.router.navigateByUrl(HOME_ROUTE);
  }

  protected resetDemo(): void {
    this.store.resetDemoData();
    this.profileOpen.set(false);
    this.toast.info('Demo workspace restored', 'All records reset to default fleet sample dataset.');
  }

  protected signOut(): void {
    this.profileOpen.set(false);
    this.toast.info('Signed out', 'Session closed cleanly.');
    this.auth.logout();
  }
}
