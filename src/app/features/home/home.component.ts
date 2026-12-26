import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ModuleNavService } from '../../core/services/module-nav.service';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

/** Launcher that lists every module and menu the signed-in role can open. */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, AppIconComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-stack">
      <app-page-header eyebrow="All Modules" title="Where do you want to go?" subtitle="Every screen you have access to, in the order work flows through the company.">
        <div class="search-input-wrap" style="min-width:280px"><app-icon name="search" [size]="15" /><input type="search" class="form-control" placeholder="Search modules and menus..." aria-label="Search modules and menus" [value]="query()" (input)="query.set($any($event.target).value)" /></div>
      </app-page-header>
      <div class="module-grid">
        @for (m of modules(); track m.id) {
          <article class="erp-card module-card" [style.--accent]="m.accent" [style.--accent-soft]="m.accentSoft">
            <header><span class="module-icon"><app-icon [name]="m.icon" [size]="20" /></span><div><h2>{{ m.label }}</h2><p>{{ m.description }}</p></div></header>
            <div class="module-links">
              @for (i of m.items; track i.route) {
                <a [routerLink]="i.route" class="module-link"><app-icon [name]="i.icon" [size]="15" /><span><strong>{{ i.label }}</strong><small>{{ i.hint }}</small></span><app-icon name="chevron-right" [size]="14" /></a>
              }
            </div>
          </article>
        } @empty { <p class="muted">No module matches "{{ query() }}".</p> }
      </div>
    </div>
  `,
  styles: [`
    .module-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 18px; align-items: start; }
    .module-card { padding: 18px; }
    .module-card header { display: flex; gap: 12px; margin-bottom: 12px; }
    .module-icon { width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; background: var(--accent); color: #fff; flex-shrink: 0; }
    h2 { font-size: 16px; font-weight: 700; }
    p { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
    .module-links { display: flex; flex-direction: column; gap: 2px; }
    .module-link { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-md); color: var(--text-secondary); }
    .module-link:hover { background: var(--accent-soft); color: var(--text-primary); }
    .module-link span { flex: 1; display: flex; flex-direction: column; }
    .module-link strong { font-size: 13.5px; font-weight: 600; color: var(--text-primary); }
    .module-link small { font-size: 11.5px; color: var(--text-muted); }
  `]
})
export class HomeComponent {
  private readonly nav = inject(ModuleNavService);
  protected readonly query = signal('');
  protected readonly modules = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.nav.visibleModules();
    return this.nav.visibleModules().map((m) => ({ ...m, items: m.label.toLowerCase().includes(q) ? m.items : m.items.filter((i) => `${i.label} ${i.hint}`.toLowerCase().includes(q)) })).filter((m) => m.items.length);
  });
}
