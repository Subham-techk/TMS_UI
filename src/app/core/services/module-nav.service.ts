import { Injectable, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './auth.service';
import { APP_MODULES, AppModule, ModuleMenuItem } from './navigation.config';

/**
 * Tracks which module the current URL belongs to, so the shell can show
 * only that module's menu. On the home page no module is active.
 */
@Injectable({ providedIn: 'root' })
export class ModuleNavService {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  private readonly currentUrl = signal<string>(this.router.url || '/');

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.currentUrl.set(e.urlAfterRedirects));
  }

  readonly currentPath = computed(() => this.currentUrl().split(/[?#]/)[0]);

  /** Modules and menu items the signed-in role is allowed to open. */
  readonly visibleModules = computed<AppModule[]>(() => {
    return APP_MODULES.map((m) => ({
      ...m,
      items: m.items.filter((i) => this.auth.canAccessRoute(i.route))
    })).filter((m) => m.items.length > 0);
  });

  private readonly activeMatch = computed<{ module: AppModule; item: ModuleMenuItem } | null>(() => {
    const path = this.currentPath();
    let best: { module: AppModule; item: ModuleMenuItem } | null = null;
    for (const module of this.visibleModules()) {
      for (const item of module.items) {
        const matches = path === item.route || path.startsWith(item.route + '/');
        if (matches && (!best || item.route.length > best.item.route.length)) {
          best = { module, item };
        }
      }
    }
    return best;
  });

  readonly activeModule = computed<AppModule | null>(() => this.activeMatch()?.module ?? null);
  readonly activeItem = computed<ModuleMenuItem | null>(() => this.activeMatch()?.item ?? null);
}
