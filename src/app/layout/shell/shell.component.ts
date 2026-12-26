import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ErpStore } from '../../core/erp/erp-store.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastContainerComponent } from '../../shared/components/toast-container/toast-container.component';
import { HeaderComponent } from '../header/header.component';
import { SidebarComponent } from '../sidebar/sidebar.component';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, HeaderComponent, ToastContainerComponent],
  template: `
    @if (store.status() !== 'ready') {
      <div class="boot-screen" role="status" aria-live="polite">
        @if (store.status() === 'error') {
          <div class="boot-card">
            <h2>Could not load your data</h2>
            <p>{{ store.loadError() }}</p>
            <div class="boot-actions">
              <button type="button" class="btn btn-primary" (click)="store.reload()">Try Again</button>
              <button type="button" class="btn btn-secondary" (click)="auth.logout()">Sign Out</button>
            </div>
          </div>
        } @else {
          <div class="boot-card">
            <span class="boot-spinner" aria-hidden="true"></span>
            <p>Loading your company data…</p>
          </div>
        }
      </div>
    } @else {
    <div
      class="erp-shell"
      [class.sidebar-collapsed]="sidebarCollapsed()"
    >
      <app-sidebar
        [collapsed]="sidebarCollapsed()"
        [mobileOpen]="mobileSidebarOpen()"
        (toggleCollapse)="toggleSidebar()"
        (closeMobile)="mobileSidebarOpen.set(false)"
      />

      <div class="erp-main">
        <app-header (toggleMobileSidebar)="toggleMobileSidebar()" />
        <main class="erp-content">
          <div class="erp-container">
            <router-outlet />
          </div>
        </main>
      </div>
    </div>
    }

    <app-toast-container />
  `,
  styles: [
    `
      .erp-shell {
        min-height: 100vh;
        display: flex;
        background: var(--bg-app);
      }
      .boot-screen { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: var(--bg-app); }
      .boot-card { max-width: 460px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 12px; color: var(--text-muted); font-size: 14px; }
      .boot-card h2 { font-size: 20px; color: var(--text-primary); }
      .boot-actions { display: flex; gap: 10px; margin-top: 8px; }
      .boot-spinner { width: 34px; height: 34px; border-radius: 50%; border: 3px solid var(--border-color); border-top-color: var(--primary-600); animation: boot-spin 0.8s linear infinite; }
      @keyframes boot-spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) { .boot-spinner { animation-duration: 2.4s; } }
      .erp-main {
        flex: 1;
        min-width: 0;
        margin-left: var(--sidebar-width);
        display: flex;
        flex-direction: column;
        transition: margin-left var(--transition-base);
      }
      .erp-shell.sidebar-collapsed .erp-main {
        margin-left: var(--sidebar-collapsed-width);
      }
      .erp-shell.no-sidebar .erp-main {
        margin-left: 0;
      }
      .erp-content {
        flex: 1;
        padding: 24px;
      }
      .erp-container {
        max-width: 1440px;
        margin: 0 auto;
        width: 100%;
      }
      @media (max-width: 1024px) {
        .erp-main,
        .erp-shell.sidebar-collapsed .erp-main {
          margin-left: 0;
        }
        .erp-content {
          padding: 16px;
        }
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ShellComponent {
  protected readonly store = inject(ErpStore);
  protected readonly auth = inject(AuthService);

  constructor() {
    void this.store.ensureLoaded();
  }

  protected readonly sidebarCollapsed = signal<boolean>(false);
  protected readonly mobileSidebarOpen = signal<boolean>(false);

  protected toggleSidebar(): void {
    this.sidebarCollapsed.update((v) => !v);
  }

  protected toggleMobileSidebar(): void {
    this.mobileSidebarOpen.update((v) => !v);
  }
}
