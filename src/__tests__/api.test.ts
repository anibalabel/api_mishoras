import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import type { Firestore } from 'firebase-admin/firestore';
import type { AuthService, DecodedAuthToken } from '../config/firebaseAdmin';
import { createApp } from '../app';

type DocData = Record<string, unknown>;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

class InMemoryFirestore {
  private store = new Map<string, DocData>();

  private getDocRef(path: string) {
    const store = this.store;
    const parts = path.split('/').filter(Boolean);
    const id = parts[parts.length - 1];
    const docRef = {
      id,
      path,
      collection: (name: string) => this.getCollectionRef(`${path}/${name}`),
      async get() {
        const data = store.get(path);
        return {
          id,
          ref: docRef,
          exists: data !== undefined,
          data: () => (data !== undefined ? clone(data) : undefined),
        };
      },
      async set(data: DocData, options?: { merge?: boolean }) {
        if (options?.merge) {
          const existing = store.get(path) ?? {};
          store.set(path, { ...clone(existing), ...clone(data) });
        } else {
          store.set(path, clone(data));
        }
      },
      async delete() {
        store.delete(path);
      },
    };

    return docRef;
  }

  private getCollectionRef(path: string, limitCount?: number) {
    const store = this.store;
    const prefix = `${path}/`;

    const buildSnapshot = () => {
      const docs: Array<{
        id: string;
        ref: ReturnType<InMemoryFirestore['getDocRef']>;
        exists: true;
        data: () => DocData;
      }> = [];

      for (const [docPath, data] of store.entries()) {
        if (!docPath.startsWith(prefix)) continue;
        const remainder = docPath.slice(prefix.length);
        if (remainder.includes('/')) continue;
        docs.push({
          id: remainder,
          ref: this.getDocRef(docPath),
          exists: true,
          data: () => clone(data),
        });
      }

      const sliced = limitCount !== undefined ? docs.slice(0, limitCount) : docs;
      return {
        docs: sliced,
        empty: sliced.length === 0,
        size: sliced.length,
      };
    };

    return {
      doc: (id: string) => this.getDocRef(`${path}/${id}`),
      limit: (n: number) => this.getCollectionRef(path, n),
      async get() {
        return buildSnapshot();
      },
    };
  }

  collection(name: string) {
    return this.getCollectionRef(name);
  }

  batch() {
    const ops: Array<() => Promise<void>> = [];
    return {
      set(ref: ReturnType<InMemoryFirestore['getDocRef']>, data: DocData, options?: { merge?: boolean }) {
        ops.push(() => ref.set(data, options));
        return this;
      },
      delete(ref: ReturnType<InMemoryFirestore['getDocRef']>) {
        ops.push(() => ref.delete());
        return this;
      },
      async commit() {
        for (const op of ops) {
          await op();
        }
      },
    };
  }

  hasAnyDocUnder(prefix: string): boolean {
    for (const key of this.store.keys()) {
      if (key === prefix || key.startsWith(`${prefix}/`)) {
        return true;
      }
    }
    return false;
  }
}

class InMemoryAuth implements AuthService {
  private tokens = new Map<string, DecodedAuthToken>();
  private users = new Set<string>();
  public deletedUsers: string[] = [];

  registerToken(token: string, decoded: DecodedAuthToken) {
    this.tokens.set(token, decoded);
    this.users.add(decoded.uid);
  }

  async verifyIdToken(idToken: string): Promise<DecodedAuthToken> {
    const decoded = this.tokens.get(idToken);
    if (!decoded || !this.users.has(decoded.uid)) {
      throw new Error('Invalid token');
    }
    return decoded;
  }

  async deleteUser(uid: string): Promise<void> {
    this.users.delete(uid);
    this.deletedUsers.push(uid);
  }

  async getUserByEmail(email: string): Promise<{ uid: string; email?: string }> {
    for (const decoded of this.tokens.values()) {
      if (decoded.email === email) {
        return { uid: decoded.uid, email: decoded.email };
      }
    }
    throw new Error('User not found');
  }

  async setCustomUserClaims(uid: string, claims: Record<string, unknown> | null): Promise<void> {
    for (const [token, decoded] of this.tokens.entries()) {
      if (decoded.uid === uid) {
        this.tokens.set(token, { ...decoded, ...(claims ?? {}) });
      }
    }
  }
}

const sampleSettings = {
  rateValue: 12.5,
  rateType: 'hourly' as const,
  defaultOvertimeRateValue: 18.75,
  currencySymbol: '€',
  shifts: {
    mananaStart: '07:00',
    mananaEnd: '15:00',
    tardeStart: '15:00',
    tardeEnd: '23:00',
    nocheStart: '23:00',
    nocheEnd: '07:00',
  },
};

function makeEntry(uuid: string, overrides: Record<string, unknown> = {}) {
  return {
    uuid,
    date: '2026-01-15T00:00:00.000Z',
    durationInMinutes: 480,
    appliedRateValue: 12.5,
    appliedRateType: 'hourly' as const,
    notes: 'Turno mañana',
    startTime: '07:00',
    endTime: '15:00',
    isOvertime: false,
    overtimeRateValue: 18.75,
    hasOvertimeBlock: false,
    overtimeStartTime: null,
    overtimeEndTime: null,
    overtimeDurationInMinutes: null,
    ...overrides,
  };
}

describe('MiHoras Cloud API', () => {
  let db: InMemoryFirestore;
  let auth: InMemoryAuth;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = new InMemoryFirestore();
    auth = new InMemoryAuth();
    auth.registerToken('token-a', {
      uid: 'uid-a',
      email: 'alice@example.com',
      name: 'Alice',
      admin: false,
    });
    auth.registerToken('token-b', {
      uid: 'uid-b',
      email: 'bob@example.com',
      name: 'Bob',
      admin: false,
    });
    auth.registerToken('token-admin', {
      uid: 'uid-admin',
      email: 'admin@example.com',
      name: 'Admin',
      admin: true,
    });

    app = createApp({
      services: {
        authAdmin: auth,
        db: db as unknown as Firestore,
      },
      corsOrigin: 'http://localhost:5173',
      disableRateLimit: true,
    });
  });

  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.firestore).toBe('ok');
  });

  it('enforces auth on /api/me and creates profile on first login', async () => {
    const noToken = await request(app).get('/api/me');
    expect(noToken.status).toBe(401);

    const badToken = await request(app)
      .get('/api/me')
      .set('Authorization', 'Bearer invalid-token');
    expect(badToken.status).toBe(401);

    const ok = await request(app)
      .get('/api/me')
      .set('Authorization', 'Bearer token-a');
    expect(ok.status).toBe(200);
    expect(ok.body.uid).toBe('uid-a');
    expect(ok.body.email).toBe('alice@example.com');
    expect(ok.body.isAdmin).toBe(false);
    expect(ok.body.role).toBe('user');
  });

  it('isolates data between users on entries CRUD', async () => {
    const createRes = await request(app)
      .post('/api/entries')
      .set('Authorization', 'Bearer token-a')
      .send(makeEntry('entry-a-1'));
    expect(createRes.status).toBe(201);
    expect(createRes.body.uuid).toBe('entry-a-1');

    const bobList = await request(app)
      .get('/api/entries')
      .set('Authorization', 'Bearer token-b');
    expect(bobList.status).toBe(200);
    expect(bobList.body.entries).toEqual([]);

    const bobUpdate = await request(app)
      .put('/api/entries/entry-a-1')
      .set('Authorization', 'Bearer token-b')
      .send({ notes: 'Hack attempt' });
    expect(bobUpdate.status).toBe(404);

    const bobDelete = await request(app)
      .delete('/api/entries/entry-a-1')
      .set('Authorization', 'Bearer token-b');
    expect(bobDelete.status).toBe(404);
  });

  it('supports full multi-device sync push/pull and soft delete propagation', async () => {
    const putSettings = await request(app)
      .put('/api/settings')
      .set('Authorization', 'Bearer token-a')
      .send(sampleSettings);
    expect(putSettings.status).toBe(200);
    expect(putSettings.body.currencySymbol).toBe('€');

    const pushTime = '2026-01-15T10:00:00.000Z';
    const pushRes = await request(app)
      .post('/api/sync/push')
      .set('Authorization', 'Bearer token-a')
      .send({
        entries: [
          makeEntry('u-1', { updatedAt: pushTime, deletedAt: null, notes: 'Jornada 1' }),
          makeEntry('u-2', { updatedAt: pushTime, deletedAt: null, notes: 'Jornada 2' }),
          makeEntry('u-3', { updatedAt: pushTime, deletedAt: null, notes: 'Jornada 3' }),
        ],
      });
    expect(pushRes.status).toBe(200);
    expect(pushRes.body.appliedEntries).toEqual(['u-1', 'u-2', 'u-3']);
    expect(pushRes.body.skippedEntries).toEqual([]);

    // Device 2 fresh pull (without `since`)
    const fullPull = await request(app)
      .get('/api/sync/pull')
      .set('Authorization', 'Bearer token-a');
    expect(fullPull.status).toBe(200);
    expect(fullPull.body.settings.currencySymbol).toBe('€');
    expect(fullPull.body.entries).toHaveLength(3);

    const beforeDelete = new Date(Date.now() - 1000).toISOString();
    const deleteRes = await request(app)
      .delete('/api/entries/u-2')
      .set('Authorization', 'Bearer token-a');
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.deletedAt).not.toBeNull();

    const incrementalPull = await request(app)
      .get(`/api/sync/pull?since=${encodeURIComponent(beforeDelete)}`)
      .set('Authorization', 'Bearer token-a');
    expect(incrementalPull.status).toBe(200);
    expect(incrementalPull.body.entries).toHaveLength(1);
    expect(incrementalPull.body.entries[0].uuid).toBe('u-2');
    expect(incrementalPull.body.entries[0].deletedAt).not.toBeNull();
  });

  it('resolves conflicts using Last-Write-Wins by updatedAt', async () => {
    const newerTime = '2026-01-20T12:00:00.000Z';
    const olderTime = '2026-01-19T12:00:00.000Z';

    await request(app)
      .post('/api/sync/push')
      .set('Authorization', 'Bearer token-a')
      .send({
        entries: [makeEntry('conflict-1', { updatedAt: newerTime, notes: 'Versión nueva' })],
      });

    const stalePush = await request(app)
      .post('/api/sync/push')
      .set('Authorization', 'Bearer token-a')
      .send({
        entries: [makeEntry('conflict-1', { updatedAt: olderTime, notes: 'Versión antigua' })],
      });

    expect(stalePush.status).toBe(200);
    expect(stalePush.body.appliedEntries).toEqual([]);
    expect(stalePush.body.skippedEntries).toEqual(['conflict-1']);

    const listRes = await request(app)
      .get('/api/entries')
      .set('Authorization', 'Bearer token-a');
    expect(listRes.body.entries[0].notes).toBe('Versión nueva');
  });

  it('registers device heartbeats and exports full JSON backup', async () => {
    const hb = await request(app)
      .post('/api/devices/heartbeat')
      .set('Authorization', 'Bearer token-a')
      .send({
        deviceId: 'web-browser-001',
        deviceName: 'Chrome Windows',
        platform: 'web',
        appVersion: '1.0.0',
      });
    expect(hb.status).toBe(200);
    expect(hb.body.deviceId).toBe('web-browser-001');

    const devices = await request(app)
      .get('/api/devices')
      .set('Authorization', 'Bearer token-a');
    expect(devices.status).toBe(200);
    expect(devices.body.devices).toHaveLength(1);

    await request(app)
      .post('/api/entries')
      .set('Authorization', 'Bearer token-a')
      .send(makeEntry('export-1'));

    const backup = await request(app)
      .get('/api/export/json')
      .set('Authorization', 'Bearer token-a');
    expect(backup.status).toBe(200);
    expect(backup.headers['content-disposition']).toContain('mihoras-backup-');
    const parsed = JSON.parse(backup.text);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.devices).toHaveLength(1);
  });

  it('deletes all user Firestore data and Auth user on DELETE /api/me', async () => {
    await request(app).get('/api/me').set('Authorization', 'Bearer token-a');
    await request(app).put('/api/settings').set('Authorization', 'Bearer token-a').send(sampleSettings);
    await request(app).post('/api/entries').set('Authorization', 'Bearer token-a').send(makeEntry('del-1'));
    await request(app)
      .post('/api/devices/heartbeat')
      .set('Authorization', 'Bearer token-a')
      .send({
        deviceId: 'dev-1',
        deviceName: 'Pixel 8',
        platform: 'android',
        appVersion: '1.0.0',
      });

    expect(db.hasAnyDocUnder('users/uid-a')).toBe(true);

    const del = await request(app)
      .delete('/api/me')
      .set('Authorization', 'Bearer token-a');
    expect(del.status).toBe(200);
    expect(del.body.deleted).toBe(true);
    expect(db.hasAnyDocUnder('users/uid-a')).toBe(false);
    expect(auth.deletedUsers).toContain('uid-a');
  });

  it('restricts /api/admin/* endpoints to users with admin claim', async () => {
    await request(app).get('/api/me').set('Authorization', 'Bearer token-a');
    await request(app).post('/api/entries').set('Authorization', 'Bearer token-a').send(makeEntry('adm-1'));

    const userStats = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', 'Bearer token-a');
    expect(userStats.status).toBe(403);

    const userList = await request(app)
      .get('/api/admin/users')
      .set('Authorization', 'Bearer token-a');
    expect(userList.status).toBe(403);

    const adminStats = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', 'Bearer token-admin');
    expect(adminStats.status).toBe(200);
    expect(adminStats.body.totalUsers).toBe(1);
    expect(adminStats.body.activeEntries).toBe(1);

    const adminUsers = await request(app)
      .get('/api/admin/users?page=1&limit=10')
      .set('Authorization', 'Bearer token-admin');
    expect(adminUsers.status).toBe(200);
    expect(adminUsers.body.users).toHaveLength(1);
    expect(adminUsers.body.users[0].email).toBe('alice@example.com');
    expect(adminUsers.body.users[0].entriesCount).toBe(1);
  });

  it('validates payloads strictly and returns 400 on invalid input', async () => {
    const res = await request(app)
      .post('/api/entries')
      .set('Authorization', 'Bearer token-a')
      .send({
        date: 'not-a-date',
        durationInMinutes: -10,
        appliedRateValue: -5,
        appliedRateType: 'weekly',
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Datos de entrada inválidos');
  });

  it('serves API routes under basePath for subpath hosting (e.g. Namecheap cPanel)', async () => {
    const subpathApp = createApp({
      services: {
        authAdmin: auth,
        db: db as unknown as Firestore,
      },
      corsOrigin: 'https://mihoras-cloud.web.app',
      basePath: '/apimishoras',
      disableRateLimit: true,
    });

    const rootInfo = await request(subpathApp).get('/apimishoras');
    expect(rootInfo.status).toBe(200);
    expect(rootInfo.body.status).toBe('ok');
    expect(rootInfo.body.health).toBe('/apimishoras/api/health');

    const subpathHealth = await request(subpathApp).get('/apimishoras/api/health');
    expect(subpathHealth.status).toBe(200);
    expect(subpathHealth.body.status).toBe('ok');

    const strippedHealth = await request(subpathApp).get('/api/health');
    expect(strippedHealth.status).toBe(200);
    expect(strippedHealth.body.status).toBe('ok');
  });
});
