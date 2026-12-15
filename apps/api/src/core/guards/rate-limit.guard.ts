import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Optional,
  SetMetadata,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';

export const RATE_LIMIT_KEY = 'rate_limit_config';
export const RATE_LIMIT_STORE = 'RATE_LIMIT_STORE';

export type RateLimitProfile =
  | 'AUTH_LOGIN'
  | 'AUTH_ONBOARDING'
  | 'SENSITIVE_WRITE'
  | 'SENSITIVE_READ'
  | 'MESSAGING_WRITE'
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
 * R0 uses InMemoryRateLimitStore (single-instance only).
 * Distributed Rate Limiting (e.g. Redis-backed RateLimitStore) is a mandatory
 * prerequisite before any multi-instance production deployment.
 */
export interface RateLimitStore {
  increment(key: string, ttlMs: number, now: number): BucketEntry;
  reset?(): void;
}

const MAX_BUCKETS = 10_000;
const PRUNE_THRESHOLD = 1_000;

export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, BucketEntry>();

  increment(key: string, ttlMs: number, now: number): BucketEntry {
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      if (this.buckets.has(key)) {
        this.buckets.delete(key);
      }
      this.pruneIfNeeded(now);
      const entry: BucketEntry = { count: 1, resetAt: now + ttlMs };
      this.buckets.set(key, entry);
      return entry;
    }

    existing.count += 1;
    return existing;
  }

  reset(): void {
    this.buckets.clear();
  }

  get size(): number {
    return this.buckets.size;
  }

  private pruneIfNeeded(now: number): void {
    if (this.buckets.size < PRUNE_THRESHOLD) {
      return;
    }

    for (const [k, v] of this.buckets.entries()) {
      if (v.resetAt <= now) {
        this.buckets.delete(k);
      }
    }

    // Hard cap: evict oldest inserted entries if still above MAX_BUCKETS
    while (this.buckets.size >= MAX_BUCKETS) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) break;
      this.buckets.delete(oldestKey);
    }
  }
}

const RATE_LIMIT_DEFERRED = Symbol('rate_limit_deferred');
const RATE_LIMIT_EXECUTED = Symbol('rate_limit_executed');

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
  [RATE_LIMIT_DEFERRED]?: boolean;
  [RATE_LIMIT_EXECUTED]?: boolean;
}

function parsePositiveIntEnv(name: string): number | undefined {
  const raw = process.env[name];
  if (!raw) return undefined;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * In-memory fixed-window rate limiter (R0 single-instance, OD-04) keyed by
 * route + authenticated user + verified schoolId (never untrusted headers) + client IP.
 *
 * - Bounded to MAX_BUCKETS to prevent unbounded memory growth.
 * - Ignores X-Forwarded-For unless TRUST_PROXY=true is explicitly configured.
 * - Never reads untrusted req.headers['x-school-id'] to prevent bucket-key spoofing.
 * - When registered globally via APP_GUARD, defers execution on routes that declare
 *   @UseGuards(..., RateLimitGuard) so rate limiting runs after JwtAuthGuard/RolesGuard
 *   without double-counting.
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
    this.store = store ?? new InMemoryRateLimitStore();
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RateLimitRequest>();
    if (!req) {
      return true;
    }

    // Prevent double-counting if RateLimitGuard is attached at multiple scopes
    if (req[RATE_LIMIT_EXECUTED]) {
      return true;
    }

    // When invoked as APP_GUARD before controller/handler guards, defer to the
    // explicit @UseGuards(..., RateLimitGuard) so JwtAuthGuard & RolesGuard populate
    // req.user and verified req.schoolId first.
    if (!req[RATE_LIMIT_DEFERRED] && this.isExplicitlyAttached(context)) {
      req[RATE_LIMIT_DEFERRED] = true;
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
    const routePath = req.route?.path
      ? `${req.baseUrl || ''}${req.route.path}`
      : String(req.path || req.url || '/').split('?')[0];
    const method = String(req.method || 'GET').toUpperCase();
    return `${method}:${routePath}:${userId}:${schoolId}:${ip}`;
  }

  private isExplicitlyAttached(context: ExecutionContext): boolean {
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

    const containsRateLimitGuard = (guards?: unknown[]) =>
      Array.isArray(guards) &&
      guards.some((g) => g === RateLimitGuard || g instanceof RateLimitGuard);

    return (
      containsRateLimitGuard(handlerGuards) ||
      containsRateLimitGuard(classGuards)
    );
  }

  private resolveClientIp(req: RateLimitRequest): string {
    if (process.env.TRUST_PROXY === 'true') {
      const forwarded = req.headers?.['x-forwarded-for'];
      const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
        ?.split(',')[0]
        ?.trim();
      if (first) {
        return first;
      }
    }
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }
}
