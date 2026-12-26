import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { lrTotal } from '../../core/erp/erp.calc';
import { daysTo, fmtDate, inr, inrShort, sum, today } from '../../core/erp/erp.util';
import { AuthService } from '../../core/services/auth.service';
import { AppIconComponent, IconName } from '../../shared/components/app-icon/app-icon.component';
import { AreaLineChartComponent } from '../../shared/components/charts/area-line-chart.component';
import { BarChartComponent } from '../../shared/components/charts/bar-chart.component';
import { DonutChartComponent } from '../../shared/components/charts/donut-chart.component';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

interface Step { label: string; hint: string; count: number; route: string; icon: IconName; }
interface Setup { label: string; done: boolean; route: string; }

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, AppIconComponent, StatCardComponent, StatusBadgeComponent, AreaLineChartComponent, BarChartComponent, DonutChartComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DashboardComponent {
  protected readonly store = inject(ErpStore);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly role = computed(() => this.auth.role() ?? 'Admin');
  protected readonly ops = computed(() => this.role() === 'Admin' || this.role() === 'Dispatcher');
  protected readonly finance = computed(() => this.role() === 'Admin' || this.role() === 'Accountant');
  protected readonly isDriver = computed(() => this.role() === 'Driver');
  protected readonly firstName = computed(() => (this.auth.currentUser()?.fullName ?? 'there').split(' ')[0]);
  protected readonly greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';
  protected readonly todayLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  protected money = inr; protected short = inrShort; protected date = fmtDate;

  private readonly month = today().slice(0, 7);
  protected readonly bookingsToday = computed(() => this.store.bookings().filter((b) => b.date === today()).length);
  protected readonly onRoad = computed(() => this.store.trips().filter((t) => t.status === 'In Transit' || t.status === 'Reached').length);
  protected readonly ownVehicles = computed(() => this.store.vehicles().filter((v) => v.status !== 'Inactive'));
  protected readonly monthNow = computed(() => this.store.monthly().at(-1) ?? { revenue: 0, cost: 0, trips: 0, label: '', key: '' });
  protected readonly monthPrev = computed(() => this.store.monthly().at(-2));
  protected readonly unbilledValue = computed(() => sum(this.store.unbilledLrs(), lrTotal));
  protected readonly collectedThisMonth = computed(() => sum(this.store.receipts().filter((r) => r.date.startsWith(this.month)), (r) => sum(r.allocations, (a) => a.amount)));

  /** The working order of a transport company, with what is waiting at each step. */
  protected readonly pipeline = computed<Step[]>(() => {
    const s = this.store;
    return [
      { label: 'Bookings', hint: 'waiting for LR', count: s.bookings().filter((b) => b.status === 'Confirmed').length, route: '/sales/bookings', icon: 'clipboard-list' },
      { label: 'LR / Bilty', hint: 'waiting for vehicle', count: s.lrs().filter((l) => l.status === 'Booked').length, route: '/dispatch/trips', icon: 'file-text' },
      { label: 'Loading', hint: 'trips to start', count: s.trips().filter((t) => t.status === 'Planned').length, route: '/dispatch/trips', icon: 'package' },
      { label: 'In Transit', hint: 'on the road', count: this.onRoad(), route: '/dispatch/tracking', icon: 'navigation' },
      { label: 'POD', hint: 'receipts to collect', count: s.podPending().length, route: '/dispatch/pod', icon: 'check' },
      { label: 'Billing', hint: 'LRs to invoice', count: s.lrs().filter((l) => l.status === 'POD Received').length, route: '/accounts/invoices', icon: 'file-text' },
      { label: 'Payment', hint: 'invoices unpaid', count: s.openInvoices().length, route: '/accounts/receipts', icon: 'wallet' }
    ].filter((p) => this.auth.canAccessRoute(p.route)) as Step[];
  });

  protected readonly trend = computed(() => this.store.monthly().map((m) => ({ label: m.label, primary: m.revenue, secondary: m.cost })));
  protected readonly hasTrend = computed(() => this.store.monthly().some((m) => m.revenue || m.cost));

  protected readonly fleetSlices = computed(() => {
    const v = this.ownVehicles();
    const n = (s: string) => v.filter((x) => x.status === s).length;
    return [{ label: 'On Trip', value: n('On Trip'), color: '#0f766e' }, { label: 'Available', value: n('Available'), color: '#7cc4bd' }, { label: 'Workshop', value: n('Maintenance'), color: '#c79a3b' }].filter((x) => x.value > 0);
  });

  protected readonly topCustomers = computed(() => {
    const by = new Map<string, number>();
    const from = this.store.monthly()[3]?.key ?? '';
    this.store.lrs().filter((l) => l.status !== 'Cancelled' && l.date.slice(0, 7) >= from).forEach((l) => by.set(l.customerId, (by.get(l.customerId) ?? 0) + lrTotal(l)));
    return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, value]) => ({ label: this.store.customerName(id).split(' ')[0], value: Math.round(value) }));
  });

  protected readonly ageing = computed(() => {
    const b = [0, 0, 0, 0];
    this.store.openInvoices().forEach((x) => { const n = -daysTo(x.invoice.dueDate); b[n <= 0 ? 0 : n <= 30 ? 1 : n <= 60 ? 2 : 3] += x.balance; });
    const max = Math.max(...b, 1);
    return ['Not due', '1-30 days late', '31-60 days late', 'Over 60 days late'].map((label, i) => ({ label, value: b[i], pct: Math.round((b[i] / max) * 100), late: i > 0 }));
  });

  protected readonly running = computed(() => {
    const mine = this.isDriver() ? this.auth.currentUser()?.linkedDriverId : null;
    return this.store.activeTrips().filter((t) => !mine || t.driverId === mine).slice(0, 6);
  });
  protected readonly alerts = computed(() => this.store.alerts().filter((a) => this.auth.canAccessRoute(a.route)).slice(0, 6));
  protected readonly overdueList = computed(() => this.store.openInvoices().filter((x) => x.status === 'Overdue').sort((a, b) => a.invoice.dueDate.localeCompare(b.invoice.dueDate)).slice(0, 5));

  /** First-time setup steps, shown until the company has entered its masters and first booking. */
  protected readonly setup = computed<Setup[]>(() => {
    const d = this.store.data();
    return [
      { label: 'Company profile, GSTIN and bank', done: !!d.company.gstin && !!d.company.accountNo, route: '/admin/company' },
      { label: 'Add your customers', done: d.customers.length > 0, route: '/masters/customers' },
      { label: 'Add vehicles', done: d.vehicles.length > 0, route: '/masters/vehicles' },
      { label: 'Add drivers', done: d.drivers.length > 0, route: '/masters/drivers' },
      { label: 'Add routes', done: d.routes.length > 0, route: '/masters/routes' },
      { label: 'Add rate contracts', done: d.rates.length > 0, route: '/masters/rates' },
      { label: 'Take the first booking', done: d.bookings.length > 0, route: '/sales/bookings' }
    ];
  });
  protected readonly setupDone = computed(() => this.setup().filter((s) => s.done).length);
  protected readonly showSetup = computed(() => this.role() === 'Admin' && this.setupDone() < this.setup().length);

  protected lastPlace(t: { events: { location: string }[]; from: string }): string { return t.events.at(-1)?.location ?? t.from; }
  protected late(eta: string): number { return Math.max(0, -daysTo(eta)); }
  protected change(now: number, prev?: number): string | undefined { return prev ? `${Math.abs(Math.round(((now - prev) / prev) * 100))}% vs last month` : undefined; }
  protected go(route: string): void { this.router.navigateByUrl(route); }
}
