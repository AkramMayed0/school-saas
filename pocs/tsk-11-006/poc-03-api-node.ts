import * as http from 'node:http';
import * as net from 'node:net';
import { Prisma, PrismaClient } from '@prisma/client';

/**
 * PoC-03 Standalone API Node Process (TSK-11-006 / HYP-03)
 *
 * Runs as an independent OS process with:
 * - Its own isolated in-memory permission cache (Map)
 * - Real PostgreSQL connection via PrismaClient (authoritative AuthorizationVersion = tokenVersion)
 * - Real Redis TCP connection (RESP2 over node:net, zero extra production dependencies)
 */

const PORT = Number(process.env.POC03_PORT || 3101);
const INSTANCE_NAME = process.env.POC03_NAME || `Instance-${PORT}`;
const REDIS_HOST = process.env.POC03_REDIS_HOST || '127.0.0.1';
const REDIS_PORT = Number(process.env.POC03_REDIS_PORT || 16379);
const DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/school_saas_test?schema=public';
const INVALIDATION_CHANNEL = 'poc03:auth-invalidation';

const prisma = new PrismaClient({
  datasources: { db: { url: DATABASE_URL } },
});

interface CacheEntry {
  roles: Set<string>;
  authVersion: number;
}

const localCache = new Map<string, CacheEntry>();

function encodeResp(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    out += `$${Buffer.byteLength(arg)}\r\n${arg}\r\n`;
  }
  return out;
}

function redisCommand(args: string[], timeoutMs = 1000): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: REDIS_HOST, port: REDIS_PORT });
    let buffer = '';
    let settled = false;

    const finish = (err: Error | null, val?: string | null) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve(val ?? null);
    };

    socket.setTimeout(timeoutMs, () => finish(new Error('REDIS_TIMEOUT')));
    socket.once('error', (err) => finish(err));
    socket.once('connect', () => {
      socket.write(encodeResp(args));
    });
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      if (buffer.startsWith('+') || buffer.startsWith(':')) {
        const end = buffer.indexOf('\r\n');
        if (end !== -1) finish(null, buffer.slice(1, end));
      } else if (buffer.startsWith('$-1\r\n')) {
        finish(null, null);
      } else if (buffer.startsWith('$')) {
        const firstCrlf = buffer.indexOf('\r\n');
        if (firstCrlf !== -1) {
          const len = Number(buffer.slice(1, firstCrlf));
          const bodyStart = firstCrlf + 2;
          if (buffer.length >= bodyStart + len + 2) {
            finish(null, buffer.slice(bodyStart, bodyStart + len));
          }
        }
      } else if (buffer.startsWith('-')) {
        const end = buffer.indexOf('\r\n');
        if (end !== -1) finish(new Error(buffer.slice(1, end)));
      }
    });
  });
}

let pubsubSocket: net.Socket | null = null;

function startPubSubSubscriber(): void {
  if (process.env.POC03_DISABLE_SUBSCRIBER === 'true') return;
  pubsubSocket = net.createConnection({ host: REDIS_HOST, port: REDIS_PORT });
  let buf = '';
  pubsubSocket.on('connect', () => {
    pubsubSocket?.write(encodeResp(['SUBSCRIBE', INVALIDATION_CHANNEL]));
  });
  pubsubSocket.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    const lines = buf.split('\r\n');
    buf = lines.pop() ?? '';
    for (let i = 0; i < lines.length; i++) {
      if (lines[i] === 'message' && lines[i + 2] === INVALIDATION_CHANNEL && lines[i + 4]) {
        const invalidatedUserId = lines[i + 4];
        localCache.delete(invalidatedUserId);
      }
    }
  });
  pubsubSocket.on('error', () => {
    // Handled by fail-closed Redis checks on requests
  });
}

async function loadAuthoritativeAuth(userId: string): Promise<CacheEntry> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      isActive: true,
      tokenVersion: true,
      memberships: {
        where: { isActive: true },
        select: {
          roles: { select: { role: true } },
        },
      },
    },
  });
  if (!user || !user.isActive) {
    return { roles: new Set(), authVersion: -1 };
  }
  const roles = new Set<string>();
  for (const m of user.memberships) {
    for (const r of m.roles) {
      roles.add(r.role);
    }
  }
  return { roles, authVersion: user.tokenVersion };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const userId = String(req.headers['x-user-id'] || '');

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, instance: INSTANCE_NAME, port: PORT, pid: process.pid }));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/revoke') {
    const roleToRevoke = url.searchParams.get('role') || '';
    const dropPubSub = url.searchParams.get('dropPubSub') === 'true';
    try {
      const updated = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        await tx.schoolMembershipRole.deleteMany({
          where: {
            membership: { userId },
            role: roleToRevoke as any,
          },
        });
        return tx.user.update({
          where: { id: userId },
          data: { tokenVersion: { increment: 1 } },
          select: { tokenVersion: true },
        });
      });

      localCache.delete(userId);
      await redisCommand(['DEL', `poc03:auth:${userId}`]);
      let pubsubDelivered = false;
      if (!dropPubSub) {
        await redisCommand(['PUBLISH', INVALIDATION_CHANNEL, userId]);
        pubsubDelivered = true;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          revoked: roleToRevoke,
          newAuthVersion: updated.tokenVersion,
          pubsubDelivered,
          instance: INSTANCE_NAME,
          pid: process.pid,
        }),
      );
    } catch (err: any) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'FAIL_CLOSED_STORE_UNAVAILABLE', detail: err?.message }));
    }
    return;
  }

  if (req.method === 'GET' && url.pathname === '/protected') {
    const requiredRole = url.searchParams.get('role') || '';
    try {
      // 1. Verify Redis is healthy (fail-closed if Redis cache/coordination layer is down)
      const pong = await redisCommand(['PING']);
      if (pong !== 'PONG') {
        throw new Error('REDIS_UNHEALTHY');
      }

      // 2. Verify authoritative AuthorizationVersion (tokenVersion) from PostgreSQL
      const dbUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { isActive: true, tokenVersion: true },
      });
      if (!dbUser || !dbUser.isActive) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'FORBIDDEN_INACTIVE', instance: INSTANCE_NAME }));
        return;
      }

      let cached = localCache.get(userId);
      if (!cached || cached.authVersion !== dbUser.tokenVersion) {
        // Check Redis cache before hitting full membership join
        const redisRaw = await redisCommand(['GET', `poc03:auth:${userId}`]);
        if (redisRaw) {
          const parsed = JSON.parse(redisRaw) as { roles: string[]; authVersion: number };
          if (parsed.authVersion === dbUser.tokenVersion) {
            cached = { roles: new Set(parsed.roles), authVersion: parsed.authVersion };
            localCache.set(userId, cached);
          }
        }
      }

      if (!cached || cached.authVersion !== dbUser.tokenVersion) {
        cached = await loadAuthoritativeAuth(userId);
        localCache.set(userId, cached);
        await redisCommand([
          'SETEX',
          `poc03:auth:${userId}`,
          '60',
          JSON.stringify({ roles: [...cached.roles], authVersion: cached.authVersion }),
        ]);
      }

      if (!cached.roles.has(requiredRole)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'FORBIDDEN_REVOKED',
            instance: INSTANCE_NAME,
            pid: process.pid,
            authVersion: cached.authVersion,
          }),
        );
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          instance: INSTANCE_NAME,
          pid: process.pid,
          authVersion: cached.authVersion,
        }),
      );
    } catch (err: any) {
      // Strict Fail-Closed when PostgreSQL or Redis is unavailable
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: 'FAIL_CLOSED_AUTH_SOURCE_UNAVAILABLE',
          instance: INSTANCE_NAME,
          detail: err?.message,
        }),
      );
    }
    return;
  }

  res.writeHead(404);
  res.end();
});

async function boot() {
  await prisma.$connect();
  startPubSubSubscriber();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(JSON.stringify({ ready: true, instance: INSTANCE_NAME, port: PORT, pid: process.pid }));
  });
}

process.on('SIGTERM', async () => {
  pubsubSocket?.destroy();
  server.close();
  await prisma.$disconnect();
  process.exit(0);
});

boot().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
