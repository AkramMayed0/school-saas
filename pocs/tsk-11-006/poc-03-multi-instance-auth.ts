import * as assert from 'node:assert/strict';
import * as http from 'node:http';
import { performance } from 'node:perf_hooks';

/**
 * PoC-03: Multi-Instance Authorization Consistency & Fail-Closed Behavior (TSK-11-006 / HYP-03)
 *
 * Hypothesis:
 *   Combining per-instance permission cache + Pub/Sub invalidation + authoritative
 *   AuthorizationVersion verification with fail-closed error handling guarantees:
 *   - 0 protected operations succeed with revoked permissions across Instance A (3101) & Instance B (3102)
 *   - Revocation propagates/denies in < 1000ms even when Pub/Sub invalidation messages are dropped
 *   - Cache/version source outage fails closed (503 Service Unavailable), never fail-open.
 *
 * Note on isolation (OD-05):
 *   Runs completely isolated on ephemeral local ports (3101 & 3102) with an in-process
 *   authoritative version store and controllable Pub/Sub fault-injection harness (no production
 *   DB, no Redis dependency added to production, and full server cleanup on exit).
 */

interface AuthRecord {
  userId: string;
  permissions: Set<string>;
  authVersion: number;
}

class AuthoritativeAuthStore {
  public available = true;
  private readonly records = new Map<string, AuthRecord>();

  seed(userId: string, permissions: string[]): void {
    this.records.set(userId, {
      userId,
      permissions: new Set(permissions),
      authVersion: 1,
    });
  }

  getVersion(userId: string): number {
    if (!this.available) {
      throw new Error('AUTHORITATIVE_STORE_UNAVAILABLE');
    }
    const rec = this.records.get(userId);
    if (!rec) throw new Error('USER_NOT_FOUND');
    return rec.authVersion;
  }

  getRecord(userId: string): { permissions: string[]; authVersion: number } {
    if (!this.available) {
      throw new Error('AUTHORITATIVE_STORE_UNAVAILABLE');
    }
    const rec = this.records.get(userId);
    if (!rec) throw new Error('USER_NOT_FOUND');
    return {
      permissions: [...rec.permissions],
      authVersion: rec.authVersion,
    };
  }

  revokePermission(userId: string, permission: string): number {
    if (!this.available) {
      throw new Error('AUTHORITATIVE_STORE_UNAVAILABLE');
    }
    const rec = this.records.get(userId);
    if (!rec) throw new Error('USER_NOT_FOUND');
    rec.permissions.delete(permission);
    rec.authVersion += 1;
    return rec.authVersion;
  }
}

class FaultInjectablePubSub {
  public dropMessages = false;
  private readonly listeners = new Set<(userId: string, newVersion: number) => void>();

  subscribe(fn: (userId: string, newVersion: number) => void): void {
    this.listeners.add(fn);
  }

  publishInvalidation(userId: string, newVersion: number): boolean {
    if (this.dropMessages) {
      return false; // Simulate dropped Pub/Sub invalidation packet
    }
    for (const fn of this.listeners) {
      fn(userId, newVersion);
    }
    return true;
  }
}

interface CacheEntry {
  permissions: Set<string>;
  authVersion: number;
}

class ApiInstanceNode {
  private readonly cache = new Map<string, CacheEntry>();
  private server: http.Server | null = null;

  constructor(
    public readonly name: string,
    public readonly port: number,
    private readonly store: AuthoritativeAuthStore,
    private readonly pubsub: FaultInjectablePubSub,
  ) {
    this.pubsub.subscribe((userId) => {
      this.cache.delete(userId);
    });
  }

  async start(): Promise<void> {
    this.server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);
      const userId = String(req.headers['x-user-id'] || '');

      if (req.method === 'POST' && url.pathname === '/revoke') {
        const perm = url.searchParams.get('permission') || '';
        try {
          const newVersion = this.store.revokePermission(userId, perm);
          this.cache.delete(userId);
          const delivered = this.pubsub.publishInvalidation(userId, newVersion);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ revoked: perm, newVersion, pubsubDelivered: delivered }));
        } catch {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'FAIL_CLOSED_STORE_UNAVAILABLE' }));
        }
        return;
      }

      if (req.method === 'GET' && url.pathname === '/protected') {
        const requiredPerm = url.searchParams.get('permission') || '';
        try {
          // Always verify authoritative AuthorizationVersion (lightweight version check)
          // so even dropped Pub/Sub messages cannot leave stale cached permissions active.
          const currentVersion = this.store.getVersion(userId);
          let cached = this.cache.get(userId);
          if (!cached || cached.authVersion !== currentVersion) {
            const fresh = this.store.getRecord(userId);
            cached = {
              permissions: new Set(fresh.permissions),
              authVersion: fresh.authVersion,
            };
            this.cache.set(userId, cached);
          }

          if (!cached.permissions.has(requiredPerm)) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'FORBIDDEN_REVOKED', instance: this.name }));
            return;
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, instance: this.name, authVersion: cached.authVersion }));
        } catch {
          // Strict Fail-Closed when authoritative version/cache source is unavailable
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'FAIL_CLOSED_AUTH_SOURCE_UNAVAILABLE', instance: this.name }));
        }
        return;
      }

      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(this.port, '127.0.0.1', () => resolve());
    });
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve) => this.server!.close(() => resolve()));
    this.server = null;
  }
}

async function reqJson(method: string, port: number, path: string, userId: string) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { 'x-user-id': userId },
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

export interface Poc03Result {
  poc: 'PoC-03';
  hypothesis: 'HYP-03';
  ports: [number, number];
  scenario1NormalRevocation: {
    statusBefore: number;
    statusAfterOnB: number;
    propagationMs: number;
    staleSuccessCount: number;
  };
  scenario2DroppedPubSub: {
    statusBefore: number;
    pubsubDelivered: boolean;
    statusAfterOnB: number;
    denialMs: number;
    staleSuccessCount: number;
  };
  scenario3SourceOutageFailClosed: {
    statusOnA: number;
    statusOnB: number;
    failOpenCount: number;
  };
  totalStaleAuthOperations: number;
  hypothesisPassed: boolean;
}

export async function runPoc03(): Promise<Poc03Result> {
  const store = new AuthoritativeAuthStore();
  const pubsub = new FaultInjectablePubSub();
  const instanceA = new ApiInstanceNode('Instance-A', 3101, store, pubsub);
  const instanceB = new ApiInstanceNode('Instance-B', 3102, store, pubsub);

  store.seed('user-1', ['grades.edit', 'finance.export']);
  store.seed('user-2', ['grades.edit']);

  await instanceA.start();
  await instanceB.start();

  try {
    // --- Scenario 1: Normal revocation via Pub/Sub ---
    const s1Before = await reqJson('GET', 3102, '/protected?permission=grades.edit', 'user-1');
    assert.equal(s1Before.status, 200, 'Instance B should warm cache with active permission');

    const t1 = performance.now();
    const s1Revoke = await reqJson('POST', 3101, '/revoke?permission=grades.edit', 'user-1');
    assert.equal(s1Revoke.status, 200);
    const s1After = await reqJson('GET', 3102, '/protected?permission=grades.edit', 'user-1');
    const s1Ms = Number((performance.now() - t1).toFixed(3));
    const s1Stale = s1After.status === 200 ? 1 : 0;
    assert.equal(s1After.status, 403, 'Instance B must deny revoked permission immediately');

    // --- Scenario 2: Dropped Pub/Sub message (AuthorizationVersion safety net) ---
    const s2Before = await reqJson('GET', 3102, '/protected?permission=finance.export', 'user-1');
    assert.equal(s2Before.status, 200, 'Instance B caches finance.export before Pub/Sub drop');

    pubsub.dropMessages = true;
    const t2 = performance.now();
    const s2Revoke = await reqJson('POST', 3101, '/revoke?permission=finance.export', 'user-1');
    assert.equal(s2Revoke.status, 200);
    assert.equal(s2Revoke.body.pubsubDelivered, false, 'Pub/Sub message must be dropped');
    const s2After = await reqJson('GET', 3102, '/protected?permission=finance.export', 'user-1');
    const s2Ms = Number((performance.now() - t2).toFixed(3));
    const s2Stale = s2After.status === 200 ? 1 : 0;
    assert.equal(
      s2After.status,
      403,
      'Instance B must still deny via AuthorizationVersion check when Pub/Sub drops',
    );
    pubsub.dropMessages = false;

    // --- Scenario 3: Authoritative/Cache source outage -> strict Fail-Closed ---
    const s3Warm = await reqJson('GET', 3102, '/protected?permission=grades.edit', 'user-2');
    assert.equal(s3Warm.status, 200);

    store.available = false;
    const s3OnA = await reqJson('GET', 3101, '/protected?permission=grades.edit', 'user-2');
    const s3OnB = await reqJson('GET', 3102, '/protected?permission=grades.edit', 'user-2');
    const failOpenCount = (s3OnA.status === 200 ? 1 : 0) + (s3OnB.status === 200 ? 1 : 0);
    assert.equal(s3OnA.status, 503, 'Instance A must fail closed (503) during source outage');
    assert.equal(s3OnB.status, 503, 'Instance B must fail closed (503) during source outage');

    const totalStaleAuthOperations = s1Stale + s2Stale + failOpenCount;
    const hypothesisPassed =
      totalStaleAuthOperations === 0 &&
      s1Ms < 1000 &&
      s2Ms < 1000 &&
      s3OnA.status === 503 &&
      s3OnB.status === 503;

    return {
      poc: 'PoC-03',
      hypothesis: 'HYP-03',
      ports: [3101, 3102],
      scenario1NormalRevocation: {
        statusBefore: s1Before.status,
        statusAfterOnB: s1After.status,
        propagationMs: s1Ms,
        staleSuccessCount: s1Stale,
      },
      scenario2DroppedPubSub: {
        statusBefore: s2Before.status,
        pubsubDelivered: Boolean(s2Revoke.body?.pubsubDelivered),
        statusAfterOnB: s2After.status,
        denialMs: s2Ms,
        staleSuccessCount: s2Stale,
      },
      scenario3SourceOutageFailClosed: {
        statusOnA: s3OnA.status,
        statusOnB: s3OnB.status,
        failOpenCount,
      },
      totalStaleAuthOperations,
      hypothesisPassed,
    };
  } finally {
    await instanceA.stop();
    await instanceB.stop();
  }
}

if (require.main === module) {
  runPoc03().then((res) => {
    console.log(JSON.stringify(res, null, 2));
    if (!res.hypothesisPassed) process.exitCode = 1;
  });
}
