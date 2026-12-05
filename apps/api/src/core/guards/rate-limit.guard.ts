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
import { Reflector } from '@nestjs/core';

export const RATE_LIMIT_KEY = 'rate_limit_config';

export interface RateLimitConfig {
  limit: number;
  ttlSeconds: number;
}

export const RateLimit = (limit: number, ttlSeconds: number) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, ttlSeconds } satisfies RateLimitConfig);

interface BucketEntry {
  count: number;
  resetAt: number;
}

const MAX_BUCKETS = 10_000;
const PRUNE_THRESHOLD = 1_000;

/**
 * In-memory fixed-window rate limiter keyed by route + authenticated user/tenant or client IP.
 * Bounded to MAX_BUCKETS to prevent unbounded memory growth, and ignores X-Forwarded-For
 * unless TRUST_PROXY=true is explicitly configured.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly reflector: Reflector;

  constructor(@Optional() @Inject(Reflector) reflector?: Reflector) {
    this.reflector = reflector ?? new Reflector();
  }

  canActivate(context: ExecutionContext): boolean {
    const config = this.reflector.getAllAndOverride<RateLimitConfig>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!config) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const now = Date.now();

    const userId = req.user?.userId || 'anon';
    const schoolId = req.schoolId || req.headers?.['x-school-id'] || 'global';
    const ip = this.resolveClientIp(req);
    const rawRoute = String(req.route?.path || req.path || req.url || '/').split('?')[0];
    const route = `${req.method}:${rawRoute}`;
    const key = `${route}:${userId}:${schoolId}:${ip}`;

    let entry = this.buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      if (this.buckets.has(key)) {
        this.buckets.delete(key);
      }
      this.pruneIfNeeded(now);
      entry = { count: 1, resetAt: now + config.ttlSeconds * 1000 };
      this.buckets.set(key, entry);
      return true;
    }

    entry.count += 1;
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

  private resolveClientIp(req: {
    ip?: string;
    headers?: Record<string, string | string[] | undefined>;
    socket?: { remoteAddress?: string };
  }): string {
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
