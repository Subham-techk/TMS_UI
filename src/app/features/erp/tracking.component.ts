import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { Trip } from '../../core/erp/erp.models';
import { daysTo, fmtDate, fmtDateTime, num } from '../../core/erp/erp.util';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

const STEPS = ['Planned', 'In Transit', 'Reached', 'Delivered'];

@Component({
  selector: 'app-tracking',
  standalone: true,
  imports: [RouterLink, AppIconComponent, PageHeaderComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-stack">
      <app-page-header eyebrow="Dispatch" title="Tracking" subtitle="Every vehicle that is loading or on the road, with its last reported location and e-way bill validity.">
        <div class="search-input-wrap" style="min-width:260px">
          <app-icon name="search" [size]="15" />
          <input type="search" class="form-control" placeholder="Search vehicle, trip, city..." aria-label="Search running trips" [value]="query()" (input)="query.set($any($event.target).value)" />
        </div>
      </app-page-header>

      <div class="info-note"><app-icon name="map-pin" [size]="15" /> Locations here are the ones your team or driver enters. Live GPS on a map needs your GPS provider's API to be connected.</div>

      @if (!rows().length) {
        <div class="erp-card erp-card-body muted" style="text-align:center;padding:48px">No vehicle is loading or on the road right now.</div>
      }
      <div class="grid-2">
        @for (t of rows(); track t.id) {
          <article class="erp-card track-card">
            <header class="track-head">
              <div>
                <div class="track-veh">{{ t.vehicleNo }} <span class="cell-sub">{{ t.vehicleMode }}</span></div>
                <div class="cell-sub">{{ t.tripNo }} · {{ t.driverName }} · {{ t.driverPhone }}</div>
              </div>
              <app-status-badge [label]="t.status" />
            </header>
            <div class="track-lane"><strong>{{ t.from }}</strong><span class="track-line"><span [style.width.%]="progress(t)"></span></span><strong>{{ t.to }}</strong></div>
            <ol class="track-steps">
              @for (s of steps; track s; let i = $index) { <li [class.done]="i <= stepIndex(t)">{{ s }}</li> }
            </ol>
            <div class="track-meta">
              <div><span class="detail-kv-label">Last update</span><div>{{ last(t).location }}</div><div class="cell-sub">{{ dateTime(last(t).at) }}@if (last(t).note) { · {{ last(t).note }} }</div></div>
              <div><span class="detail-kv-label">Expected arrival</span><div>{{ date(t.etaDate) }}</div><div class="cell-sub" [class.text-danger]="late(t) > 0">{{ late(t) > 0 ? late(t) + ' day(s) late' : 'On schedule' }}</div></div>
              <div><span class="detail-kv-label">E-way bill</span><div>{{ eway(t).text }}</div><div class="cell-sub" [class.text-danger]="eway(t).bad">{{ eway(t).sub }}</div></div>
            </div>
            <footer class="track-foot">
              <input class="form-control" placeholder="Current location" [attr.aria-label]="'Current location of ' + t.vehicleNo" #loc />
              <button type="button" class="btn btn-soft btn-sm" (click)="update(t, loc)">Update</button>
              <a class="btn btn-secondary btn-sm" routerLink="/dispatch/trips" [queryParams]="{ trip: t.id }">Open Trip</a>
            </footer>
          </article>
        }
      </div>
    </div>
  `,
  styles: [`
    .track-card { padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; }
    .track-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
    .track-veh { font-family: var(--font-display); font-size: 16px; font-weight: 700; }
    .track-lane { display: flex; align-items: center; gap: 10px; font-size: 13.5px; }
    .track-line { flex: 1; height: 6px; border-radius: 999px; background: var(--bg-muted); overflow: hidden; }
    .track-line span { display: block; height: 100%; background: var(--primary-500); border-radius: 999px; }
    .track-steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; font-size: 11.5px; color: var(--text-subtle); }
    .track-steps li { padding-top: 6px; border-top: 3px solid var(--bg-muted); }
    .track-steps li.done { border-color: var(--primary-500); color: var(--text-primary); font-weight: 600; }
    .track-meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; font-size: 13px; }
    .track-foot { display: flex; gap: 8px; padding-top: 12px; border-top: 1px solid var(--border-subtle); }
    .track-foot .form-control { height: 30px; }
    @media (max-width: 640px) { .track-meta { grid-template-columns: 1fr; } }
  `]
})
export class TrackingComponent {
  protected readonly store = inject(ErpStore);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly steps = STEPS;
  protected readonly query = signal('');
  protected date = fmtDate; protected dateTime = fmtDateTime; protected num = num;

  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const mine = this.auth.role() === 'Driver' ? this.auth.currentUser()?.linkedDriverId : null;
    return this.store.activeTrips().filter((t) => (!mine || t.driverId === mine) && (!q || `${t.tripNo} ${t.vehicleNo} ${t.driverName} ${t.from} ${t.to}`.toLowerCase().includes(q)));
  });

  protected stepIndex(t: Trip): number { return STEPS.indexOf(t.status); }
  protected last(t: Trip) { return t.events[t.events.length - 1] ?? { at: t.date, location: t.from, note: '', status: t.status }; }
  protected late(t: Trip): number { return Math.max(0, -daysTo(t.etaDate)); }
  /** Share of the planned transit time already used; a time estimate, not a GPS position. */
  protected progress(t: Trip): number {
    if (t.status === 'Planned') return 4;
    if (t.status === 'Reached') return 100;
    const total = Math.max(1, daysTo(t.etaDate) - daysTo(t.date));
    return Math.min(95, Math.max(8, Math.round((-daysTo(t.date) / total) * 100)));
  }
  protected eway(t: Trip): { text: string; sub: string; bad: boolean } {
    const dates = this.store.lrs().filter((l) => t.lrIds.includes(l.id) && l.ewayExpiry).map((l) => l.ewayExpiry).sort();
    if (!dates.length) return { text: 'Not applicable', sub: '', bad: false };
    const n = daysTo(dates[0]);
    return { text: `Valid till ${fmtDate(dates[0])}`, sub: n < 0 ? `Expired ${-n} day(s) ago` : n <= 1 ? 'Expires within a day' : `${n} day(s) left`, bad: n <= 1 };
  }
  protected update(t: Trip, input: HTMLInputElement): void {
    const where = input.value.trim();
    if (!where) { this.toast.warning('Enter the current location'); input.focus(); return; }
    this.store.addTripNote(t.id, where, 'Location update');
    input.value = '';
    this.toast.success('Location updated', `${t.vehicleNo} at ${where}`);
  }
}
