import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { UserRole } from '../models/auth.models';
import { AuthService } from '../services/auth.service';
import { ErpStore } from './erp-store.service';
import { sampleData } from './erp.seed';

/** Providers that replace the real backend with Angular's HTTP testing backend. */
export const API_TEST_PROVIDERS = [provideHttpClient(), provideHttpClientTesting()];

/** Signs a user of the given role in and fills the store with the sample company, without any HTTP call. */
export function signInWithSampleData(role: UserRole | string = 'Admin'): ErpStore {
  TestBed.inject(AuthService).startSession('test-token', { id: `USR-${role.replace(/\s/g, '')}`, fullName: `${role} User`, email: `${role.toLowerCase().replace(/\s/g, '')}@example.com`, role, title: '', avatarInitials: '' });
  const store = TestBed.inject(ErpStore);
  TestBed.tick();
  store.hydrate(sampleData());
  return store;
}
