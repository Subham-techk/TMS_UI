import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserRole } from '../models/auth.models';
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

export const roleGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);

  const allowedRoles = route.data?.['roles'] as UserRole[] | undefined;
  const userRole = auth.role();

  if (!userRole) {
    return router.createUrlTree(['/login']);
  }

  if (!allowedRoles || allowedRoles.includes(userRole)) {
    return true;
  }

  toast.warning('Access restricted', `${userRole} role does not have permission for that module.`);
  return router.createUrlTree([LANDING_ROUTE]);
};
