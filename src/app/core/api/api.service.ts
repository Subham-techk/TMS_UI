import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

/** Message to show the user for a failed API call. Uses the server's `message` when it sends one. */
export function apiError(e: unknown): string {
  if (!(e instanceof HttpErrorResponse)) return 'Something went wrong. Please try again.';
  if (e.status === 0) return `Server is not reachable at ${API_BASE_URL}. Check that the API is running and allows this site (CORS).`;
  const body = e.error as { message?: string; title?: string } | string | null;
  const text = typeof body === 'string' ? body : body?.message || body?.title;
  if (text && text.length < 300) return text;
  if (e.status === 401) return 'Your session has expired. Please sign in again.';
  if (e.status === 403) return 'You do not have permission for this action.';
  if (e.status === 404) return 'This API is not available on the server yet.';
  if (e.status === 409) return 'This record already exists or was changed by someone else.';
  return `The server returned an error (${e.status}).`;
}

/** Thin wrapper over HttpClient: every call goes to `API_BASE_URL` and returns a Promise. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private url(path: string): string { return `${API_BASE_URL}/${path}`; }

  get<T>(path: string): Promise<T> { return firstValueFrom(this.http.get<T>(this.url(path))); }
  post<T>(path: string, body: unknown): Promise<T> { return firstValueFrom(this.http.post<T>(this.url(path), body)); }
  put<T>(path: string, body: unknown): Promise<T> { return firstValueFrom(this.http.put<T>(this.url(path), body)); }
  delete<T>(path: string): Promise<T> { return firstValueFrom(this.http.delete<T>(this.url(path))); }
}
