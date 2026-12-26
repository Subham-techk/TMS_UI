import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { SessionService } from './session.service';

/** Sends the access token with every API call and returns to the login page when the server rejects it. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE_URL)) return next(req);
  const session = inject(SessionService);
  const router = inject(Router);
  const token = session.token();
  const isAuthCall = req.url.startsWith(`${API_BASE_URL}/auth/login`) || req.url.startsWith(`${API_BASE_URL}/auth/register`);
  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req).pipe(
    tap({
      error: (e: unknown) => {
        if (e instanceof HttpErrorResponse && e.status === 401 && !isAuthCall && session.token()) {
          session.set(null);
          router.navigateByUrl('/login');
        }
      }
    })
  );
};
