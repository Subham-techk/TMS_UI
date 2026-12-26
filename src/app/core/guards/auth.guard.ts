import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ErpStore } from '../erp/erp-store.service';
import { LANDING_ROUTE } from '../services/navigation.config';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree(['/login']);
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree([LANDING_ROUTE]);
};

/**
 * Opens a menu screen only when the user's role has it. The company's own roles come from the server,
 * so the first navigation after sign-in waits for the data to be read.
 */
export const roleGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const store = inject(ErpStore);

  if (!auth.role()) return router.createUrlTree(['/login']);
  await store.ensureLoaded();
  if (!auth.role()) return router.createUrlTree(['/login']);
  if (auth.canAccessRoute(state.url.split(/[?#]/)[0])) return true;

  toast.warning('Access restricted', `The ${auth.role()} role does not have this screen.`);
  return router.createUrlTree([LANDING_ROUTE]);
};
