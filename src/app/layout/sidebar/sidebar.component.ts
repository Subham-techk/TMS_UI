import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { ModuleNavService } from '../../core/services/module-nav.service';
import { HOME_ROUTE, LANDING_ROUTE } from '../../core/services/navigation.config';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';

/** Main menu: every module the role can open, as collapsible groups. */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, AppIconComponent],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SidebarComponent {
  protected readonly store = inject(ErpStore);
  protected readonly nav = inject(ModuleNavService);

  readonly collapsed = input<boolean>(false);
  readonly mobileOpen = input<boolean>(false);
  readonly closeMobile = output<void>();
  readonly toggleCollapse = output<void>();

  protected readonly homeRoute = HOME_ROUTE;
  protected readonly landingRoute = LANDING_ROUTE;
  protected readonly openGroup = signal<string | null>(null);

  constructor() {
    // Keep the group of the current page open as the user navigates.
    effect(() => {
      const active = this.nav.activeModule()?.id;
      if (active) this.openGroup.set(active);
    });
  }

  protected toggle(id: string): void { this.openGroup.update((g) => (g === id ? null : id)); }
  protected onLinkClick(): void { this.closeMobile.emit(); }

  /** Count shown beside a menu, so pending work is visible from anywhere. */
  protected badge(route: string): number {
    const s = this.store;
    switch (route) {
      case '/sales/bookings': return s.bookings().filter((b) => b.status === 'Confirmed').length;
      case '/dispatch/trips': return s.lrs().filter((l) => l.status === 'Booked').length;
      case '/dispatch/pod': return s.podPending().length;
      case '/accounts/invoices': return s.lrs().filter((l) => l.status === 'POD Received').length;
      case '/fleet/compliance': return s.expiries().filter((e) => e.days < 0).length;
      default: return 0;
    }
  }
}
