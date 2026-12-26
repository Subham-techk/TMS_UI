import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL, COLLECTIONS, RESOURCE } from '../config/api.config';
import { AuthService } from '../services/auth.service';
import { ErpStore } from './erp-store.service';
import { sampleData } from './erp.seed';
import { API_TEST_PROVIDERS, signInWithSampleData } from './erp.testing';

const url = (path: string) => `${API_BASE_URL}/${path}`;
/** Lets queued microtasks and resolved HTTP promises run. */
const settle = () => new Promise<void>((r) => setTimeout(r));

describe('API binding', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [...API_TEST_PROVIDERS, provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });

  it('signs in through POST /auth/login and reports a wrong password', async () => {
    const auth = TestBed.inject(AuthService);
    const bad = auth.signIn('Owner@NewCo.example', 'wrong');
    const first = http.expectOne(url('auth/login'));
    expect(first.request.body).toEqual({ email: 'owner@newco.example', password: 'wrong' });
    first.flush({ message: 'Incorrect email or password.' }, { status: 401, statusText: 'Unauthorized' });
    expect(await bad).toEqual({ ok: false, error: 'Incorrect email or password.' });
    expect(auth.isAuthenticated()).toBeFalse();

    const good = auth.signIn('owner@newco.example', 'secret123');
    http.expectOne(url('auth/login')).flush({ token: 'abc', user: { id: 'U1', fullName: 'Asha Rao', email: 'owner@newco.example', role: 'Admin' } });
    expect(await good).toEqual({ ok: true });
    expect(auth.currentUser()).toEqual(jasmine.objectContaining({ fullName: 'Asha Rao', role: 'Admin', avatarInitials: 'AR', title: 'Company Admin' }));
  });

  it('registers a company through POST /auth/register', async () => {
    const auth = TestBed.inject(AuthService);
    const company = sampleData().company;
    const p = auth.register({ company, admin: { name: 'Asha Rao', email: 'owner@newco.example', phone: '9800000001', password: 'secret123' } });
    const req = http.expectOne(url('auth/register'));
    expect(req.request.body.company.name).toBe(company.name);
    expect(req.request.body.admin.email).toBe('owner@newco.example');
    req.flush({ token: 'abc', user: { id: 'U1', fullName: 'Asha Rao', email: 'owner@newco.example', role: 'Admin' } });
    expect((await p).ok).toBeTrue();
    expect(auth.role()).toBe('Admin');
  });

  it('loads every collection from the server after sign-in', async () => {
    TestBed.inject(AuthService).startSession('abc', { id: 'U1', fullName: 'Asha Rao', email: 'a@b.co', role: 'Admin', title: '', avatarInitials: '' });
    const store = TestBed.inject(ErpStore);
    TestBed.tick();
    const d = sampleData();
    const done = store.ensureLoaded();
    http.expectOne(url('company')).flush(d.company);
    http.expectOne(url('alerts/read')).flush([]);
    for (const k of COLLECTIONS) {
      const req = http.expectOne(url(RESOURCE[k]));
      expect(req.request.method).toBe('GET');
      req.flush(d[k]);
    }
    expect(await done).toBeTrue();
    expect(store.status()).toBe('ready');
    expect(store.company().name).toBe(d.company.name);
    expect(store.lrs().length).toBe(d.lrs.length);
    expect(Object.keys(localStorage).length).withContext('nothing may be written to localStorage').toBe(0);
  });

  it('shows an error state when the server cannot be read', async () => {
    TestBed.inject(AuthService).startSession('abc', { id: 'U1', fullName: 'Asha Rao', email: 'a@b.co', role: 'Admin', title: '', avatarInitials: '' });
    const store = TestBed.inject(ErpStore);
    TestBed.tick();
    const done = store.ensureLoaded();
    http.expectOne(url('company')).error(new ProgressEvent('error'));
    http.match(() => true).forEach((r) => r.flush([]));
    expect(await done).toBeFalse();
    expect(store.status()).toBe('error');
    expect(store.loadError()).toContain('not reachable');
  });

  it('sends a new record as POST, a change as PUT and a removal as DELETE', async () => {
    const store = signInWithSampleData();
    const made = store.save('materials', { ...store.data().materials[0], id: '', name: 'Test Goods' });
    await settle();
    const post = http.expectOne(url('materials'));
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual(made);
    post.flush(made);
    await settle();

    store.save('materials', { ...made, name: 'Test Goods 2' });
    await settle();
    const put = http.expectOne(url(`materials/${made.id}`));
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.name).toBe('Test Goods 2');
    put.flush(put.request.body);
    await settle();

    store.remove('materials', made.id);
    await settle();
    const del = http.expectOne(url(`materials/${made.id}`));
    expect(del.request.method).toBe('DELETE');
    del.flush(null);
    await settle();
    expect(store.pendingWrites()).toBe(0);
    http.verify();
  });

  it('sends every record one action touches: a new trip also updates its LR, vehicle and driver', async () => {
    const store = signInWithSampleData();
    const lr = store.lrs().find((l) => l.status === 'Booked')!;
    const veh = store.vehicles().find((v) => v.status === 'Available')!;
    const drv = store.drivers().find((d) => d.status === 'Available')!;
    const trip = store.createTrip({ ...store.trips()[0], id: '', tripNo: store.nextNo('TRP', 'tripNo', 'trips'), lrIds: [lr.id], vehicleId: veh.id, vehicleNo: veh.regNo, driverId: drv.id, driverName: drv.name, advances: [], expenses: [], events: [] });
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      await settle();
      const req = http.expectOne(() => true);
      seen.push(`${req.request.method} ${req.request.url.replace(API_BASE_URL, '')}`);
      req.flush(req.request.body);
    }
    await settle();
    expect(seen).toEqual(['POST /trips', `PUT /vehicles/${veh.id}`, `PUT /drivers/${drv.id}`, `PUT /lorry-receipts/${lr.id}`]);
    expect(trip.status).toBe('Planned');
    http.verify();
  });

  it('reads the data again when the server refuses a change', async () => {
    const store = signInWithSampleData();
    store.save('materials', { ...store.data().materials[0], id: '', name: 'Duplicate' });
    await settle();
    http.expectOne(url('materials')).flush({ message: 'Material already exists.' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(store.status()).toBe('loading');
    expect(http.match(() => true).length).toBe(COLLECTIONS.length + 2);
  });
});
