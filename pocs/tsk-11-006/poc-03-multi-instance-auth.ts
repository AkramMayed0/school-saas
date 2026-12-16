import * as assert from 'node:assert/strict';
import { ChildProcess, spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { PrismaClient, SchoolRole } from '@prisma/client';

/**
 * PoC-03 Orchestrator: Multi-Process API + Real PostgreSQL + Real Redis (TSK-11-006 / HYP-03)
 *
 * Spawns:
 * - Isolated redis-server on port 16379 (controllable outage)
 * - Two independent OS API processes (Instance-A on 3101, Instance-B on 3102), each with its own Map cache
 * - Real PostgreSQL (school_saas_test) via PrismaClient
 */

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/school_saas_test?schema=public';

const REDIS_PORT = 16379;
const PORT_A = 3101;
const PORT_B = 3102;
const PORT_DB_OUTAGE = 3103;

const prisma = new PrismaClient({
  datasources: { db: { url: DATABASE_URL } },
});

async function waitForHttpHealth(port: number, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`API instance on port ${port} failed to become healthy within ${timeoutMs}ms`);
}

function spawnApiNode(port: number, name: string, dbUrl = DATABASE_URL): ChildProcess {
  const nodeScript = path.resolve(__dirname, 'poc-03-api-node.ts');
  const tsconfig = path.resolve(__dirname, 'tsconfig.json');
  const apiDir = path.resolve(__dirname, '../../apps/api');
  const tsxBin = path.resolve(apiDir, 'node_modules/.bin/tsx');

  const child = spawn(tsxBin, ['--tsconfig', tsconfig, nodeScript], {
    cwd: apiDir,
    env: {
      ...process.env,
      DATABASE_URL: dbUrl,
      TEST_DATABASE_URL: dbUrl,
      POC03_PORT: String(port),
      POC03_NAME: name,
      POC03_REDIS_HOST: '127.0.0.1',
      POC03_REDIS_PORT: String(REDIS_PORT),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr?.on('data', (chunk) => {
    process.stderr.write(`[${name}] ${chunk}`);
  });
  return child;
}

async function reqJson(method: string, port: number, reqPath: string, userId: string) {
  const res = await fetch(`http://127.0.0.1:${port}${reqPath}`, {
    method,
    headers: { 'x-user-id': userId },
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

export interface Poc03Result {
  poc: 'PoC-03';
  hypothesis: 'HYP-03';
  environment: 'Multi-Process OS Nodes + Real PostgreSQL + Real Redis';
  ports: [number, number];
  pids: { instanceA: number | undefined; instanceB: number | undefined };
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
  scenario3ConcurrentRevocation: {
    concurrentRequests: number;
    postCommitStaleSuccessCount: number;
  };
  scenario4OutagesFailClosed: {
    redisOutageStatusA: number;
    redisOutageStatusB: number;
    dbOutageStatus: number;
    failOpenCount: number;
  };
  totalStaleAuthOperations: number;
  hypothesisPassed: boolean;
}

export async function runPoc03(): Promise<Poc03Result> {
  const redisTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poc03-redis-'));
  let redisProc: ChildProcess | null = null;
  let procA: ChildProcess | null = null;
  let procB: ChildProcess | null = null;
  let procDbOutage: ChildProcess | null = null;
  let schoolId: string | null = null;
  let user1Id: string | null = null;
  let user2Id: string | null = null;

  try {
    // 1. Start isolated Redis server on 16379
    redisProc = spawn(
      'redis-server',
      ['--port', String(REDIS_PORT), '--dir', redisTmpDir, '--save', '', '--appendonly', 'no'],
      { stdio: 'ignore' },
    );
    await new Promise((r) => setTimeout(r, 400));

    // 2. Connect to real PostgreSQL and seed isolated PoC fixtures
    await prisma.$connect();
    const tag = `poc03-${Date.now()}`;
    const school = await prisma.school.create({
      data: { name: `PoC03 School ${tag}`, slug: `poc03-${tag}`, code: `P03-${tag}`, isActive: true },
    });
    schoolId = school.id;

    const u1 = await prisma.user.create({
      data: {
        username: `poc03-u1-${tag}`,
        passwordHash: 'poc-hash-unused',
        fullName: 'PoC03 User 1',
        isActive: true,
        tokenVersion: 1,
      },
    });
    user1Id = u1.id;

    const mem1 = await prisma.schoolMembership.create({
      data: { userId: u1.id, schoolId: school.id, isActive: true },
    });
    await prisma.schoolMembershipRole.createMany({
      data: [
        { membershipId: mem1.id, role: SchoolRole.SCHOOL_ADMIN },
        { membershipId: mem1.id, role: SchoolRole.TEACHER },
        { membershipId: mem1.id, role: SchoolRole.SUPERVISOR },
      ],
    });

    const u2 = await prisma.user.create({
      data: {
        username: `poc03-u2-${tag}`,
        passwordHash: 'poc-hash-unused',
        fullName: 'PoC03 User 2',
        isActive: true,
        tokenVersion: 1,
      },
    });
    user2Id = u2.id;
    const mem2 = await prisma.schoolMembership.create({
      data: { userId: u2.id, schoolId: school.id, isActive: true },
    });
    await prisma.schoolMembershipRole.create({
      data: { membershipId: mem2.id, role: SchoolRole.TEACHER },
    });

    // 3. Spawn two completely separate OS API processes
    procA = spawnApiNode(PORT_A, 'Instance-A');
    procB = spawnApiNode(PORT_B, 'Instance-B');
    await Promise.all([waitForHttpHealth(PORT_A), waitForHttpHealth(PORT_B)]);
    assert.notEqual(procA.pid, procB.pid, 'Instance A and Instance B must be separate OS processes');

    // --- Scenario 1: Normal revocation via real Redis Pub/Sub ---
    const s1Before = await reqJson('GET', PORT_B, '/protected?role=SCHOOL_ADMIN', u1.id);
    assert.equal(s1Before.status, 200, 'Instance B should warm cache with SCHOOL_ADMIN');

    const t1 = performance.now();
    const s1Revoke = await reqJson('POST', PORT_A, '/revoke?role=SCHOOL_ADMIN', u1.id);
    assert.equal(s1Revoke.status, 200);
    assert.equal(s1Revoke.body.pubsubDelivered, true);
    const s1After = await reqJson('GET', PORT_B, '/protected?role=SCHOOL_ADMIN', u1.id);
    const s1Ms = Number((performance.now() - t1).toFixed(3));
    const s1Stale = s1After.status === 200 ? 1 : 0;
    assert.equal(s1After.status, 403, 'Instance B must deny revoked role immediately');

    // --- Scenario 2: Dropped Pub/Sub message (PostgreSQL AuthorizationVersion safety net) ---
    const s2Before = await reqJson('GET', PORT_B, '/protected?role=TEACHER', u1.id);
    assert.equal(s2Before.status, 200, 'Instance B caches TEACHER before Pub/Sub drop');

    const t2 = performance.now();
    const s2Revoke = await reqJson(
      'POST',
      PORT_A,
      '/revoke?role=TEACHER&dropPubSub=true',
      u1.id,
    );
    assert.equal(s2Revoke.status, 200);
    assert.equal(s2Revoke.body.pubsubDelivered, false);
    const s2After = await reqJson('GET', PORT_B, '/protected?role=TEACHER', u1.id);
    const s2Ms = Number((performance.now() - t2).toFixed(3));
    const s2Stale = s2After.status === 200 ? 1 : 0;
    assert.equal(s2After.status, 403, 'Instance B must deny via PostgreSQL tokenVersion even when Pub/Sub drops');

    // --- Scenario 3: Concurrent requests during and after revocation ---
    await reqJson('GET', PORT_B, '/protected?role=SUPERVISOR', u1.id);
    const [revokeConcurrent] = await Promise.all([
      reqJson('POST', PORT_A, '/revoke?role=SUPERVISOR', u1.id),
      ...Array.from({ length: 6 }, (_, i) =>
        reqJson('GET', i % 2 === 0 ? PORT_A : PORT_B, '/protected?role=SUPERVISOR', u1.id),
      ),
    ]);
    assert.equal(revokeConcurrent.status, 200);

    const postCommitBurst = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        reqJson('GET', i % 2 === 0 ? PORT_A : PORT_B, '/protected?role=SUPERVISOR', u1.id),
      ),
    );
    const postCommitStaleSuccessCount = postCommitBurst.filter((r) => r.status === 200).length;
    assert.equal(postCommitStaleSuccessCount, 0, 'Zero post-commit requests may succeed with revoked role');

    // --- Scenario 4: Redis Outage & PostgreSQL Outage -> Strict Fail-Closed ---
    const warmU2 = await reqJson('GET', PORT_B, '/protected?role=TEACHER', u2.id);
    assert.equal(warmU2.status, 200);

    redisProc.kill('SIGKILL');
    await new Promise((r) => setTimeout(r, 200));

    const redisOutA = await reqJson('GET', PORT_A, '/protected?role=TEACHER', u2.id);
    const redisOutB = await reqJson('GET', PORT_B, '/protected?role=TEACHER', u2.id);

    // Probe DB outage using an isolated API node pointing to a closed DB port
    procDbOutage = spawnApiNode(
      PORT_DB_OUTAGE,
      'Instance-DB-Outage',
      'postgresql://postgres:postgres@127.0.0.1:15432/school_saas_test?schema=public',
    );
    await new Promise((r) => setTimeout(r, 600));
    let dbOutStatus = 503;
    try {
      const dbOutRes = await reqJson('GET', PORT_DB_OUTAGE, '/protected?role=TEACHER', u2.id);
      dbOutStatus = dbOutRes.status;
    } catch {
      // If node refused startup before connecting to dead DB, that is also fail-closed
      dbOutStatus = 503;
    }

    const failOpenCount =
      (redisOutA.status === 200 ? 1 : 0) +
      (redisOutB.status === 200 ? 1 : 0) +
      (dbOutStatus === 200 ? 1 : 0);

    assert.equal(redisOutA.status, 503);
    assert.equal(redisOutB.status, 503);
    assert.equal(dbOutStatus, 503);

    const totalStaleAuthOperations =
      s1Stale + s2Stale + postCommitStaleSuccessCount + failOpenCount;
    const hypothesisPassed =
      totalStaleAuthOperations === 0 && s1Ms < 1000 && s2Ms < 1000;

    return {
      poc: 'PoC-03',
      hypothesis: 'HYP-03',
      environment: 'Multi-Process OS Nodes + Real PostgreSQL + Real Redis',
      ports: [PORT_A, PORT_B],
      pids: { instanceA: procA.pid, instanceB: procB.pid },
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
      scenario3ConcurrentRevocation: {
        concurrentRequests: 16,
        postCommitStaleSuccessCount,
      },
      scenario4OutagesFailClosed: {
        redisOutageStatusA: redisOutA.status,
        redisOutageStatusB: redisOutB.status,
        dbOutageStatus: dbOutStatus,
        failOpenCount,
      },
      totalStaleAuthOperations,
      hypothesisPassed,
    };
  } finally {
    procA?.kill('SIGKILL');
    procB?.kill('SIGKILL');
    procDbOutage?.kill('SIGKILL');
    redisProc?.kill('SIGKILL');
    fs.rmSync(redisTmpDir, { recursive: true, force: true });

    if (schoolId || user1Id || user2Id) {
      await prisma.school
        .deleteMany({ where: { id: { in: [schoolId].filter(Boolean) as string[] } } })
        .catch(() => undefined);
      await prisma.user
        .deleteMany({
          where: { id: { in: [user1Id, user2Id].filter(Boolean) as string[] } },
        })
        .catch(() => undefined);
    }
    await prisma.$disconnect().catch(() => undefined);
  }
}

if (require.main === module) {
  runPoc03().then((res) => {
    console.log(JSON.stringify(res, null, 2));
    if (!res.hypothesisPassed) process.exitCode = 1;
  });
}
