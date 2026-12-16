import { Global, Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import {
  DEFAULT_RATE_LIMIT_STORE,
  GlobalRateLimitGuard,
  RATE_LIMIT_STORE,
  RateLimitGuard,
  RateLimitInterceptor,
} from './rate-limit.guard';

/**
 * Global rate-limiting module ensuring a single unified RateLimitStore and
 * RateLimitGuard instance across all NestJS feature modules in the server process.
 *
 * - GlobalRateLimitGuard (APP_GUARD) enforces rate limits immediately on public routes
 *   and defers authenticated/explicitly-guarded routes until JwtAuthGuard/RolesGuard
 *   populate req.user/req.schoolId.
 * - RateLimitInterceptor (APP_INTERCEPTOR) enforces rate limits after auth guards on
 *   authenticated controllers that do not explicitly attach RateLimitGuard.
 */
@Global()
@Module({
  providers: [
    {
      provide: RATE_LIMIT_STORE,
      useValue: DEFAULT_RATE_LIMIT_STORE,
    },
    RateLimitGuard,
    GlobalRateLimitGuard,
    {
      provide: APP_GUARD,
      useExisting: GlobalRateLimitGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: RateLimitInterceptor,
    },
  ],
  exports: [RATE_LIMIT_STORE, RateLimitGuard],
})
export class RateLimitModule {}
