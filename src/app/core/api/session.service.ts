import { Injectable, signal } from '@angular/core';

const TOKEN_KEY = 'tms_access_token';

/**
 * Holds the access token issued by the API. Only the token is kept, in sessionStorage, so a page
 * refresh does not sign the user out; it is gone when the tab closes. No business data is stored in the browser.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  readonly token = signal<string | null>(this.read());

  set(token: string | null): void {
    this.token.set(token);
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // Storage blocked: the token still lives in memory for this page.
    }
  }

  private read(): string | null {
    try {
      return sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }
}
