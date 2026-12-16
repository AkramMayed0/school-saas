import {
  CallHandler,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NestInterceptor,
  Optional,
  SetMetadata,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { isIP } from 'node:net';
import { Observable } from 'rxjs';
import { JwtAuthGuard } from './jwt-auth.guard';

/**
 * OD-04 Compatibility Analysis — Hardened RateLimitGuard vs @nestjs/throttler:
 * 1. Guard Lifecycle & Multi-Tenant NAT Isolation:
 *    In this codebase, JwtAuthGuard and RolesGuard are attached at controller/handler level
 *    rather than globally. Registering @nestjs/throttler's ThrottlerGuard as APP_GUARD runs
 *    BEFORE JwtAuthGuard/RolesGuard, leaving req.user and verified req.schoolId undefined so
 *    all school users behind a shared NAT IP collide in one bucket unless ThrottlerGuard is
 *    heavily overridden.
 * 2. Zero Extra Dependencies & Test Compatibility:
 *    @nestjs/throttler is not installed in apps/api/package.json or pnpm-lock.yaml. Retaining
 *    the hardened RateLimitGuard keeps full compatibility with NestJS 11 and `node --test`
 *    (including existing unit tests that instantiate `new RateLimitGuard(reflector)` directly)
 *    without lockfile churn.
 * 3. Pluggable Distributed Storage Path (Post-R0 Gate):
 *    RateLimitGuard delegates counting to the `RateLimitStore` interface (bound via
 *    `RATE_LIMIT_STORE` in the global `RateLimitModule`). R0 uses a single process-wide
 *    `InMemoryRateLimitStore`; before any multi-instance production deployment, swapping
 *    `RATE_LIMIT_STORE` to a Redis/distributed implementation requires no controller changes.
 */

export const RATE_LIMIT_KEY = 'rate_limit_config';
export const RATE_LIMIT_STORE = 'RATE_LIMIT_STORE';

export type RateLimitProfile =
  | 'AUTH_LOGIN'
  | 'AUTH_ONBOARDING'
  | 'SENSITIVE_WRITE'
  | 'SENSITIVE_READ'
  | 'MESSAGING_WRITE'
  | 'EXPORT_IMPORT'
  | 'PRE_AUTH_IP'
  | 'DEFAULT_API';

export interface RateLimitConfig {
  limit: number;
  ttlSeconds: number;
  profile?: RateLimitProfile;
}

export const RATE_LIMIT_POLICIES: Record<RateLimitProfile, RateLimitConfig> = {
  AUTH_LOGIN: { limit: 20, ttlSeconds: 60, profile: 'AUTH_LOGIN' },
  AUTH_ONBOARDING: { limit: 10, ttlSeconds: 60, profile: 'AUTH_ONBOARDING' },
  SENSITIVE_WRITE: { limit: 20, ttlSeconds: 60, profile: 'SENSITIVE_WRITE' },
  SENSITIVE_READ: { limit: 60, ttlSeconds: 60, profile: 'SENSITIVE_READ' },
  MESSAGING_WRITE: { limit: 30, ttlSeconds: 60, profile: 'MESSAGING_WRITE' },
  EXPORT_IMPORT: { limit: 20, ttlSeconds: 60, profile: 'EXPORT_IMPORT' },
  PRE_AUTH_IP: { limit: 300, ttlSeconds: 60, profile: 'PRE_AUTH_IP' },
  DEFAULT_API: { limit: 120, ttlSeconds: 60, profile: 'DEFAULT_API' },
};

export const RateLimit = (
  limit: number,
  ttlSeconds: number,
  profile?: RateLimitProfile,
) =>
  SetMetadata(RATE_LIMIT_KEY, {
    limit,
    ttlSeconds,
    ...(profile ? { profile } : {}),
  } satisfies RateLimitConfig);

export interface BucketEntry {
  count: number;
  resetAt: number;
}

/**
 * Storage abstraction for rate limiting (OD-04).
 * R0 uses a single process-wide InMemoryRateLimitStore (single-instance only).
 * Distributed Rate Limiting (e.g. Redis-backed RateLimitStore) is a mandatory
 * prerequisite before any multi-instance production deployment.
 */
export interface RateLimitStore {
  increment(key: string, ttlMs: number, now: number): BucketEntry;
  peekCount?(key: string, now: number): number;
  reset?(): void;
}

export const MAX_BUCKETS = 10_000;
export const MAX_ANON_BUCKETS = 5_000;
export const MAX_AUTH_BUCKETS = 5_000;
const PRUNE_THRESHOLD = 1_000;
const MAX_TRUSTED_PROXY_HOPS = 10;
const AUTH_OVERFLOW_SHARDS = 64;
const ANON_OVERFLOW_SHARDS = 16;

function isAnonOrPreAuthKey(key: string): boolean {
  return key.startsWith('PRE_AUTH:') || key.includes(':anon:');
}

function hashKeyShard(key: string, shards: number): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % shards;
}

export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly authBuckets = new Map<string, BucketEntry>();
  private readonly anonBuckets = new Map<string, BucketEntry>();

  peekCount(key: string, now = Date.now()): number {
    const pool = isAnonOrPreAuthKey(key) ? this.anonBuckets : this.authBuckets;
    const entry = pool.get(key);
    return entry && entry.resetAt > now ? entry.count : 0;
  }

  increment(key: string, ttlMs: number, now: number): BucketEntry {
    const isAnon = isAnonOrPreAuthKey(key);
    const pool = isAnon ? this.anonBuckets : this.authBuckets;
    const cap = isAnon ? MAX_ANON_BUCKETS : MAX_AUTH_BUCKETS;

    const existing = pool.get(key);
    if (existing && existing.resetAt > now) {
      existing.count += 1;
      return existing;
    }

    if (existing) {
      pool.delete(key);
    }

    this.pruneExpiredPool(pool, now);

    // Never evict active unexpired counters when pool cap is reached;
    // keep auth and anon/pre-auth pools strictly isolated and shard overflow
    // so an unauthenticated flood never impacts unrelated authenticated users.
    if (pool.size >= cap) {
      const shards = isAnon ? ANON_OVERFLOW_SHARDS : AUTH_OVERFLOW_SHARDS;
      const prefix = isAnon ? '__ANON_OVERFLOW_' : '__AUTH_OVERFLOW_';
      const overflowKey = `${prefix}${hashKeyShard(key, shards)}__`;
      const overflow = pool.get(overflowKey);
      if (overflow && overflow.resetAt > now) {
        overflow.count += 1;
        return overflow;
      }
      const saturated: BucketEntry = { count: 1, resetAt: now + ttlMs };
      pool.set(overflowKey, saturated);
      return saturated;
    }

    const entry: BucketEntry = { count: 1, resetAt: now + ttlMs };
    pool.set(key, entry);
    return entry;
  }

  hasActiveKey(key: string, now = Date.now()): boolean {
    const pool = isAnonOrPreAuthKey(key) ? this.anonBuckets : this.authBuckets;
    const entry = pool.get(key);
    return Boolean(entry && entry.resetAt > now);
  }

  reset(): void {
    this.authBuckets.clear();
    this.anonBuckets.clear();
  }

  get size(): number {
    return this.authBuckets.size + this.anonBuckets.size;
  }

  private pruneExpiredPool(pool: Map<string, BucketEntry>, now: number): void {
    if (pool.size < PRUNE_THRESHOLD) {
      return;
    }

    for (const [k, v] of pool.entries()) {
      if (v.resetAt <= now) {
        pool.delete(k);
      }
    }
  }
}

/**
 * Process-wide default in-memory store singleton (R0 single-instance, OD-04).
 * Ensures that even if NestJS creates module-scoped guard instances for
 * @UseGuards(RateLimitGuard), all modules share one unified store and one
 * process-wide MAX_BUCKETS memory cap.
 */
export const DEFAULT_RATE_LIMIT_STORE = new InMemoryRateLimitStore();

const RATE_LIMIT_EXECUTED = Symbol('rate_limit_executed');
const PRE_AUTH_RATE_LIMIT_EXECUTED = Symbol('pre_auth_rate_limit_executed');

interface RateLimitRequest {
  method?: string;
  baseUrl?: string;
  path?: string;
  url?: string;
  ip?: string;
  schoolId?: string;
  user?: { userId?: string };
  route?: { path?: string };
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
  [RATE_LIMIT_EXECUTED]?: boolean;
  [PRE_AUTH_RATE_LIMIT_EXECUTED]?: boolean;
}

function parsePositiveIntEnv(name: string): number | undefined {
  const raw = process.env[name];
  if (!raw) return undefined;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * Parses TRUST_PROXY into the exact number of trusted reverse-proxy hops.
 * - Unset / 'false' / '0' / invalid -> 0 (ignore X-Forwarded-For completely)
 * - 'true' -> 1 (trust 1 outermost reverse proxy hop from the right)
 * - Positive integer N -> N trusted hops from the right (capped at MAX_TRUSTED_PROXY_HOPS)
 */
export function parseTrustedProxyHops(raw = process.env.TRUST_PROXY): number {
  if (!raw) return 0;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'false' || normalized === '0') return 0;
  if (normalized === 'true') return 1;
  if (/^\d+$/.test(normalized)) {
    const hops = Number.parseInt(normalized, 10);
    return hops > 0 ? Math.min(hops, MAX_TRUSTED_PROXY_HOPS) : 0;
  }
  return 0;
}

function normalizeIp(ip: string): string {
  const normalized = ip.trim().toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    return normalized.slice(7);
  }
  return normalized;
}

function parseTrustedProxyIps(raw = process.env.TRUSTED_PROXY_IPS): Set<string> | null {
  if (!raw || !raw.trim()) return null;
  const ips = raw
    .split(',')
    .map((entry) => normalizeIp(entry))
    .filter((entry) => entry.length > 0 && isIP(entry) !== 0);
  return ips.length > 0 ? new Set(ips) : null;
}

/**
 * Process-wide fixed-window rate limiter (R0 single-instance, OD-04) keyed by
 * route + authenticated user + verified schoolId (never untrusted headers) + client IP.
 *
 * - Bounded to MAX_BUCKETS via a single shared store (provided by @Global() RateLimitModule).
 * - Ignores X-Forwarded-For unless TRUST_PROXY is enabled, and when enabled selects the
 *   client IP by counting trusted proxy hops from the RIGHT so spoofed left-side entries
 *   cannot bypass rate limits.
 * - Never reads untrusted req.headers['x-school-id'] to prevent bucket-key spoofing.
 * - When registered globally via APP_GUARD + RateLimitInterceptor (APP_INTERCEPTOR):
 *   - Public routes are enforced immediately in APP_GUARD.
 *   - Authenticated routes defer until JwtAuthGuard/RolesGuard populate req.user and
 *     verified req.schoolId, then enforce via explicit @UseGuards(..., RateLimitGuard)
 *     or RateLimitInterceptor, preventing NAT-IP bucket sharing without double-counting.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly store: RateLimitStore;
  private readonly reflector: Reflector;

  constructor(
    @Optional() @Inject(Reflector) reflector?: Reflector,
    @Optional() @Inject(RATE_LIMIT_STORE) store?: RateLimitStore,
  ) {
    this.reflector = reflector ?? new Reflector();
    this.store = store ?? DEFAULT_RATE_LIMIT_STORE;
  }

  canActivate(context: ExecutionContext): boolean {
    if (typeof context.getType === 'function' && context.getType() !== 'http') {
      return true;
    }
    return this.enforce(context);
  }

  /**
   * Enforces the resolved rate-limit policy for the current HTTP request exactly once.
   * Called directly by RateLimitGuard (for public and explicitly guarded routes) and by
   * RateLimitInterceptor (for authenticated routes that did not attach RateLimitGuard).
   */
  enforce(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RateLimitRequest>();
    if (!req || req[RATE_LIMIT_EXECUTED]) {
      return true;
    }

    const config = this.resolvePolicy(context);
    if (!config) {
      return true;
    }

    req[RATE_LIMIT_EXECUTED] = true;

    const res = context.switchToHttp().getResponse();
    const now = Date.now();

    const key = this.buildBucketKey(req);
    const entry = this.store.increment(key, config.ttlSeconds * 1000, now);
    const remaining = Math.max(0, config.limit - entry.count);
    const resetEpochSeconds = Math.ceil(entry.resetAt / 1000);

    if (res && typeof res.setHeader === 'function') {
      res.setHeader('X-RateLimit-Limit', String(config.limit));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(resetEpochSeconds));
    }

    if (entry.count > config.limit) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      if (res && typeof res.setHeader === 'function') {
        res.setHeader('Retry-After', String(retryAfterSec));
      }
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many requests. Please try again later.',
          retryAfterSeconds: retryAfterSec,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  /**
   * Pre-auth IP-only gate executed by GlobalRateLimitGuard before JwtAuthGuard/RolesGuard
   * on authenticated routes.
   * - Requests WITHOUT a Bearer token are counted immediately (guaranteed 401 flood).
   * - Requests WITH a Bearer token are checked against the current failure count; if not
   *   yet blocked, they are ONLY counted if the response ends with 401 or 403!
   *   Thus legitimate authenticated users behind a shared school NAT IP (200/201) add
   *   ZERO hits to PRE_AUTH_IP and are never throttled by shared school traffic.
   */
  enforcePreAuthIpGate(context: ExecutionContext): boolean {
    if (process.env.RATE_LIMIT_PRE_AUTH_ENABLED === 'false') {
      return true;
    }
    const req = context.switchToHttp().getRequest<RateLimitRequest>();
    if (!req || req[PRE_AUTH_RATE_LIMIT_EXECUTED]) {
      return true;
    }

    req[PRE_AUTH_RATE_LIMIT_EXECUTED] = true;
    const config = this.applyEnvOverrides(RATE_LIMIT_POLICIES.PRE_AUTH_IP);
    const res = context.switchToHttp().getResponse();
    const now = Date.now();

    const ip = this.resolveClientIp(req);
    const routePath = this.resolveRoutePath(req);
    const method = String(req.method || 'GET').toUpperCase();
    const key = `PRE_AUTH:${method}:${routePath}:${ip}`;

    const authHeader = req.headers?.authorization;
    const authStr = Array.isArray(authHeader) ? authHeader[0] : authHeader;
    const hasBearer = typeof authStr === 'string' && /^Bearer\s+\S+/i.test(authStr);

    if (hasBearer) {
      const currentCount = this.store.peekCount ? this.store.peekCount(key, now) : 0;
      if (currentCount >= config.limit) {
        const retryAfterSec = config.ttlSeconds;
        if (res && typeof res.setHeader === 'function') {
          res.setHeader('X-RateLimit-Limit', String(config.limit));
          res.setHeader('X-RateLimit-Remaining', '0');
          res.setHeader('X-RateLimit-Reset', String(Math.ceil((now + config.ttlSeconds * 1000) / 1000)));
          res.setHeader('Retry-After', String(retryAfterSec));
        }
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: 'Too many requests. Please try again later.',
            retryAfterSeconds: retryAfterSec,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (res && typeof res.once === 'function') {
        res.once('finish', () => {
          if (res.statusCode === 401 || res.statusCode === 403) {
            this.store.increment(key, config.ttlSeconds * 1000, Date.now());
          }
        });
      }
      return true;
    }

    const entry = this.store.increment(key, config.ttlSeconds * 1000, now);

    if (entry.count > config.limit) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      if (res && typeof res.setHeader === 'function') {
        res.setHeader('X-RateLimit-Limit', String(config.limit));
        res.setHeader('X-RateLimit-Remaining', '0');
        res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));
        res.setHeader('Retry-After', String(retryAfterSec));
      }
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many requests. Please try again later.',
          retryAfterSeconds: retryAfterSec,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  getStore(): RateLimitStore {
    return this.store;
  }

  resetStore(): void {
    this.store.reset?.();
  }

  private resolvePolicy(context: ExecutionContext): RateLimitConfig | null {
    const explicit = this.reflector.getAllAndOverride<RateLimitConfig>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (explicit) {
      return this.applyEnvOverrides(explicit);
    }

    if (process.env.RATE_LIMIT_GLOBAL_ENABLED === 'false') {
      return null;
    }

    return this.applyEnvOverrides(RATE_LIMIT_POLICIES.DEFAULT_API);
  }

  private applyEnvOverrides(config: RateLimitConfig): RateLimitConfig {
    if (!config.profile) {
      return config;
    }
    const envLimit = parsePositiveIntEnv(`RATE_LIMIT_${config.profile}_LIMIT`);
    const envTtl = parsePositiveIntEnv(`RATE_LIMIT_${config.profile}_TTL`);
    if (envLimit === undefined && envTtl === undefined) {
      return config;
    }
    return {
      ...config,
      limit: envLimit ?? config.limit,
      ttlSeconds: envTtl ?? config.ttlSeconds,
    };
  }

  private resolveRoutePath(req: RateLimitRequest): string {
    return req.route?.path
      ? `${req.baseUrl || ''}${req.route.path}`
      : String(req.path || req.url || '/').split('?')[0];
  }

  private buildBucketKey(req: RateLimitRequest): string {
    const userId = req.user?.userId ? String(req.user.userId) : 'anon';
    // SECURITY: Never read untrusted req.headers['x-school-id'] here.
    // Only use req.schoolId verified by RolesGuard/session context.
    const schoolId = req.schoolId
      ? String(req.schoolId)
      : userId === 'anon'
        ? 'public'
        : 'global';
    const ip = this.resolveClientIp(req);
    const routePath = this.resolveRoutePath(req);
    const method = String(req.method || 'GET').toUpperCase();
    return `${method}:${routePath}:${userId}:${schoolId}:${ip}`;
  }

  private getDeclaredGuards(context: ExecutionContext): unknown[] {
    const handler = context.getHandler?.();
    const cls = context.getClass?.();
    const handlerGuards =
      handler && (typeof handler === 'function' || typeof handler === 'object')
        ? (Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[] | undefined)
        : undefined;
    const classGuards =
      cls && (typeof cls === 'function' || typeof cls === 'object')
        ? (Reflect.getMetadata(GUARDS_METADATA, cls) as unknown[] | undefined)
        : undefined;

    return [
      ...(Array.isArray(classGuards) ? classGuards : []),
      ...(Array.isArray(handlerGuards) ? handlerGuards : []),
    ];
  }

  isExplicitlyAttached(context: ExecutionContext): boolean {
    return this.getDeclaredGuards(context).some(
      (g) => g === RateLimitGuard || g instanceof RateLimitGuard,
    );
  }

  hasAuthGuard(context: ExecutionContext): boolean {
    return this.getDeclaredGuards(context).some((g) => {
      if (g === JwtAuthGuard || g instanceof JwtAuthGuard) {
        return true;
      }
      const name =
        typeof g === 'function'
          ? g.name
          : g && typeof g === 'object'
            ? g.constructor?.name
            : '';
      return /AuthGuard$/i.test(name || '');
    });
  }

  private resolveClientIp(req: RateLimitRequest): string {
    const directIp = normalizeIp(req.socket?.remoteAddress || req.ip || 'unknown');
    const hops = parseTrustedProxyHops(process.env.TRUST_PROXY);
    if (hops > 0) {
      const trustedProxies = parseTrustedProxyIps(process.env.TRUSTED_PROXY_IPS);
      // Fail closed: require TRUSTED_PROXY_IPS to be explicitly configured and match
      // the direct TCP peer (socket.remoteAddress) before trusting X-Forwarded-For.
      if (!trustedProxies || !trustedProxies.has(directIp)) {
        return directIp;
      }

      const forwarded = req.headers?.['x-forwarded-for'];
      const raw = Array.isArray(forwarded) ? forwarded.join(',') : forwarded;
      if (raw) {
        const chain = raw
          .split(',')
          .map((part) => normalizeIp(part))
          .filter(Boolean);
        // Only trust X-Forwarded-For when at least `hops` proxies appended entries
        // and the selected client IP is a valid IPv4/IPv6 address; otherwise fail closed.
        if (chain.length >= hops) {
          const candidate = chain[chain.length - hops];
          if (isIP(candidate) !== 0) {
            return candidate;
          }
        }
      }
    }
    return directIp;
  }
}

/**
 * Global pre-auth guard registered as APP_GUARD in RateLimitModule.
 * - Enforces route policy immediately on public routes that do not declare RateLimitGuard.
 * - For authenticated or explicitly-guarded routes, enforces the pre-auth IP gate
 *   (PRE_AUTH_IP) to stop 401/403 floods before JwtAuthGuard/RolesGuard, then defers
 *   the route's per-user/per-school policy until auth guards populate req.user/req.schoolId.
 * Kept separate from RateLimitGuard so standalone @UseGuards(RateLimitGuard) never fails open.
 */
@Injectable()
export class GlobalRateLimitGuard implements CanActivate {
  constructor(private readonly rateLimitGuard: RateLimitGuard) {}

  canActivate(context: ExecutionContext): boolean {
    if (typeof context.getType === 'function' && context.getType() !== 'http') {
      return true;
    }
    if (
      this.rateLimitGuard.isExplicitlyAttached(context) ||
      this.rateLimitGuard.hasAuthGuard(context)
    ) {
      return this.rateLimitGuard.enforcePreAuthIpGate(context);
    }
    return this.rateLimitGuard.enforce(context);
  }
}

/**
 * Post-auth global interceptor that enforces rate limiting on authenticated routes
 * which did not explicitly attach RateLimitGuard in @UseGuards(...).
 * Runs after JwtAuthGuard and RolesGuard have populated req.user and verified req.schoolId,
 * guaranteeing per-user isolation behind shared school NAT IPs.
 */
@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  constructor(private readonly rateLimitGuard: RateLimitGuard) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() === 'http') {
      this.rateLimitGuard.enforce(context);
    }
    return next.handle();
  }
}
