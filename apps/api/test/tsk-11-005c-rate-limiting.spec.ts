import { after, before, test } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import {
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  INestApplication,
  Injectable,
  Module,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { APP_GUARD, NestFactory, Reflector } from '@nestjs/core';
import { AuthController } from '../src/core/auth/auth.controller';
import { AuthService } from '../src/core/auth/auth.service';
import { JwtAuthGuard } from '../src/core/guards/jwt-auth.guard';
import {
  InMemoryRateLimitStore,
  RATE_LIMIT_KEY,
  RateLimit,
  RateLimitConfig,
  RateLimitGuard,
} from '../src/core/guards/rate-limit.guard';
import { RolesGuard } from '../src/core/guards/roles.guard';
import { CustomRolesController } from '../src/core/roles/custom-roles.controller';
import { CommunicationController } from '../src/modules/communication/communication.controller';

@Injectable()
class FakeAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const userId = req.headers?.['x-test-user-id'];
    const verifiedSchoolId = req.headers?.['x-test-verified-school-id'];
    if (typeof userId === 'string' && userId.length > 0) {
      req.user = { userId };
    }
    if (typeof verifiedSchoolId === 'string' && verifiedSchoolId.length > 0) {
      req.schoolId = verifiedSchoolId;
    }
    return true;
  }
}

@Controller('test-rl')
class RateLimitTestController {
  @UseGuards(FakeAuthGuard, RateLimitGuard)
  @RateLimit(2, 60)
  @Post('protected-action')
  protectedAction(@Req() req: { user?: { userId?: string }; schoolId?: string }) {
    return {
      ok: true,
      userId: req.user?.userId ?? null,
      schoolId: req.schoolId ?? null,
    };
  }

  @Get('default-global')
  defaultGlobal() {
    return { ok: true };
  }

  @UseGuards(RateLimitGuard)
  @RateLimit(2, 1)
  @Post('short-window')
  shortWindow() {
    return { ok: true };
  }
}

const stubAuthService = {
  login: async () => ({ accessToken: 'stub-token' }),
  activateParentWithCode: async () => ({ activated: true }),
  linkChildWithCode: async () => ({ linked: true }),
  changePassword: async () => ({ changed: true }),
  getMe: async (userId: string) => ({ userId }),
};

@Module({
  controllers: [AuthController, RateLimitTestController],
  providers: [
    { provide: AuthService, useValue: stubAuthService },
    FakeAuthGuard,
    RateLimitGuard,
    {
      provide: APP_GUARD,
      useExisting: RateLimitGuard,
    },
  ],
})
class RateLimitTestAppModule {}

let app: INestApplication;
let baseUrl = '';
let rateLimitGuard: RateLimitGuard;

async function http(
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: unknown,
) {
  const reqHeaders: Record<string, string> = { ...headers };
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return {
    status: res.status,
    headers: res.headers,
    body: json,
  };
}

before(async () => {
  app = await NestFactory.create(RateLimitTestAppModule, { logger: false });
  app.setGlobalPrefix('api');
  await app.listen(0);
  const addr = app.getHttpServer().address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  baseUrl = `http://127.0.0.1:${port}`;
  rateLimitGuard = app.get(RateLimitGuard);
});

after(async () => {
  if (app) {
    await app.close();
  }
});

test('AC-005C-01: POST /api/auth/login returns 429 with Retry-After >= 1 and X-RateLimit-* headers after N requests', async () => {
  const prevLimit = process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
  const prevTtl = process.env.RATE_LIMIT_AUTH_LOGIN_TTL;
  process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = '3';
  process.env.RATE_LIMIT_AUTH_LOGIN_TTL = '30';
  rateLimitGuard.resetStore();

  try {
    for (let i = 1; i <= 3; i++) {
      const res = await http('POST', '/api/auth/login', {}, { username: 'u', password: 'p' });
      assert.equal(res.status, 201, `Request ${i} should succeed`);
      assert.equal(res.headers.get('x-ratelimit-limit'), '3');
      assert.equal(res.headers.get('x-ratelimit-remaining'), String(3 - i));
      assert.ok(Number(res.headers.get('x-ratelimit-reset')) > 0);
    }

    const blocked = await http('POST', '/api/auth/login', {}, { username: 'u', password: 'p' });
    assert.equal(blocked.status, 429);
    const retryAfter = Number(blocked.headers.get('retry-after'));
    assert.ok(Number.isFinite(retryAfter) && retryAfter >= 1, 'Retry-After must be >= 1');
    assert.equal(blocked.headers.get('x-ratelimit-limit'), '3');
    assert.equal(blocked.headers.get('x-ratelimit-remaining'), '0');
    assert.equal(blocked.body?.statusCode, 429);
    assert.ok(blocked.body?.retryAfterSeconds >= 1);
  } finally {
    if (prevLimit === undefined) delete process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
    else process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = prevLimit;
    if (prevTtl === undefined) delete process.env.RATE_LIMIT_AUTH_LOGIN_TTL;
    else process.env.RATE_LIMIT_AUTH_LOGIN_TTL = prevTtl;
  }
});

test('AC-005C-01 (TTL Reset): requests succeed again after the rate-limit window expires', async () => {
  rateLimitGuard.resetStore();

  const r1 = await http('POST', '/api/test-rl/short-window');
  const r2 = await http('POST', '/api/test-rl/short-window');
  const r3 = await http('POST', '/api/test-rl/short-window');
  assert.equal(r1.status, 201);
  assert.equal(r2.status, 201);
  assert.equal(r3.status, 429);

  await new Promise((resolve) => setTimeout(resolve, 1100));

  const r4 = await http('POST', '/api/test-rl/short-window');
  assert.equal(r4.status, 201, 'Request after TTL expiry should be allowed');
});

test('AC-005C-02: spoofing x-school-id or X-Forwarded-For (TRUST_PROXY != true) does not bypass login rate limit', async () => {
  const prevLimit = process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
  const prevTrust = process.env.TRUST_PROXY;
  process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = '3';
  delete process.env.TRUST_PROXY;
  rateLimitGuard.resetStore();

  try {
    for (let i = 1; i <= 3; i++) {
      const res = await http(
        'POST',
        '/api/auth/login',
        {
          'x-school-id': `spoofed-school-${i}`,
          'x-forwarded-for': `203.0.113.${i}`,
        },
        { username: 'attacker', password: 'wrong' },
      );
      assert.equal(res.status, 201);
    }

    const blocked = await http(
      'POST',
      '/api/auth/login',
      {
        'x-school-id': 'spoofed-school-999',
        'x-forwarded-for': '198.51.100.99',
      },
      { username: 'attacker', password: 'wrong' },
    );
    assert.equal(
      blocked.status,
      429,
      'Changing x-school-id and X-Forwarded-For must NOT open a new bucket',
    );
  } finally {
    if (prevLimit === undefined) delete process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
    else process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = prevLimit;
    if (prevTrust === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrust;
  }
});

test('AC-005C-02 (TRUST_PROXY=true): distinct X-Forwarded-For client IPs receive independent buckets', async () => {
  const prevLimit = process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
  const prevTrust = process.env.TRUST_PROXY;
  process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = '2';
  process.env.TRUST_PROXY = 'true';
  rateLimitGuard.resetStore();

  try {
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '198.51.100.10' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '198.51.100.10' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '198.51.100.10' })).status,
      429,
    );

    // Different client IP behind trusted proxy must still be allowed
    const otherClient = await http('POST', '/api/auth/login', {
      'x-forwarded-for': '198.51.100.11',
    });
    assert.equal(otherClient.status, 201);
  } finally {
    if (prevLimit === undefined) delete process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
    else process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = prevLimit;
    if (prevTrust === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrust;
  }
});

test('AC-005C-04: two distinct authenticated users on the same IP do not block each other and requests are not double-counted', async () => {
  rateLimitGuard.resetStore();

  // User A uses both allowed requests (limit = 2)
  const a1 = await http('POST', '/api/test-rl/protected-action', {
    'x-test-user-id': 'user-a',
    'x-test-verified-school-id': 'school-1',
  });
  const a2 = await http('POST', '/api/test-rl/protected-action', {
    'x-test-user-id': 'user-a',
    'x-test-verified-school-id': 'school-1',
  });
  assert.equal(a1.status, 201);
  assert.equal(a1.headers.get('x-ratelimit-remaining'), '1', 'Must not double-count via APP_GUARD');
  assert.equal(a2.status, 201);
  assert.equal(a2.headers.get('x-ratelimit-remaining'), '0');

  // User A's 3rd request is blocked
  const a3 = await http('POST', '/api/test-rl/protected-action', {
    'x-test-user-id': 'user-a',
    'x-test-verified-school-id': 'school-1',
  });
  assert.equal(a3.status, 429);

  // User B on the exact same IP and school must succeed
  const b1 = await http('POST', '/api/test-rl/protected-action', {
    'x-test-user-id': 'user-b',
    'x-test-verified-school-id': 'school-1',
  });
  assert.equal(b1.status, 201);
  assert.equal(b1.headers.get('x-ratelimit-remaining'), '1');
});

test('AC-005C-03 (Global Default Policy): unannotated routes receive DEFAULT_API policy and support rollback flag', async () => {
  const prevDefaultLimit = process.env.RATE_LIMIT_DEFAULT_API_LIMIT;
  const prevGlobalEnabled = process.env.RATE_LIMIT_GLOBAL_ENABLED;
  process.env.RATE_LIMIT_DEFAULT_API_LIMIT = '2';
  delete process.env.RATE_LIMIT_GLOBAL_ENABLED;
  rateLimitGuard.resetStore();

  try {
    assert.equal((await http('GET', '/api/test-rl/default-global')).status, 200);
    assert.equal((await http('GET', '/api/test-rl/default-global')).status, 200);
    const blocked = await http('GET', '/api/test-rl/default-global');
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);

    // Emergency rollback: disabling global fallback allows unannotated route
    process.env.RATE_LIMIT_GLOBAL_ENABLED = 'false';
    const afterDisable = await http('GET', '/api/test-rl/default-global');
    assert.equal(afterDisable.status, 200);
  } finally {
    if (prevDefaultLimit === undefined) delete process.env.RATE_LIMIT_DEFAULT_API_LIMIT;
    else process.env.RATE_LIMIT_DEFAULT_API_LIMIT = prevDefaultLimit;
    if (prevGlobalEnabled === undefined) delete process.env.RATE_LIMIT_GLOBAL_ENABLED;
    else process.env.RATE_LIMIT_GLOBAL_ENABLED = prevGlobalEnabled;
  }
});

test('AC-005C-03 (Route Coverage): auth, custom-roles, and communication sensitive routes have explicit @RateLimit policies and safe guard order', () => {
  const reflector = new Reflector();

  const assertRouteRateLimit = (
    ControllerClass: Function,
    methodName: string,
    expectedMinLimit: number,
  ) => {
    const handler = ControllerClass.prototype[methodName];
    assert.equal(typeof handler, 'function', `${ControllerClass.name}.${methodName} must exist`);
    const config = reflector.getAllAndOverride<RateLimitConfig>(RATE_LIMIT_KEY, [
      handler,
      ControllerClass,
    ]);
    assert.ok(
      config && config.limit >= expectedMinLimit && config.ttlSeconds > 0,
      `${ControllerClass.name}.${methodName} must declare @RateLimit metadata`,
    );
  };

  // Auth endpoints
  for (const method of ['login', 'activateParent', 'linkChild', 'changePassword', 'me']) {
    assertRouteRateLimit(AuthController, method, 1);
  }

  // Authenticated auth endpoints must place RateLimitGuard AFTER JwtAuthGuard
  for (const method of ['linkChild', 'changePassword', 'me']) {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      AuthController.prototype[method],
    ) as unknown[];
    assert.ok(Array.isArray(guards));
    const jwtIdx = guards.indexOf(JwtAuthGuard);
    const rlIdx = guards.indexOf(RateLimitGuard);
    assert.ok(jwtIdx >= 0 && rlIdx > jwtIdx, `AuthController.${method} must run RateLimitGuard after JwtAuthGuard`);
  }

  // CustomRoles endpoints (previously had RateLimitGuard with zero @RateLimit decorators)
  for (const method of [
    'getCatalog',
    'listRoles',
    'initializeDefaults',
    'createRole',
    'updateRole',
    'deleteRole',
  ]) {
    assertRouteRateLimit(CustomRolesController, method, 1);
  }

  const rolesClassGuards = Reflect.getMetadata(GUARDS_METADATA, CustomRolesController) as unknown[];
  assert.ok(
    rolesClassGuards.indexOf(RateLimitGuard) > rolesClassGuards.indexOf(RolesGuard),
    'CustomRolesController must run RateLimitGuard after RolesGuard',
  );

  // Communication sensitive write/messaging endpoints
  for (const method of [
    'startConversation',
    'sendMessage',
    'updateMessage',
    'deleteMessage',
    'deleteConversation',
    'registerDeviceToken',
  ]) {
    assertRouteRateLimit(CommunicationController, method, 1);
  }

  const commClassGuards = Reflect.getMetadata(GUARDS_METADATA, CommunicationController) as unknown[];
  assert.ok(
    commClassGuards.indexOf(RateLimitGuard) > commClassGuards.indexOf(RolesGuard),
    'CommunicationController must run RateLimitGuard after RolesGuard',
  );
});

test('InMemoryRateLimitStore: bounds bucket growth and evicts expired/oldest entries', () => {
  const store = new InMemoryRateLimitStore();
  const baseNow = 1_000_000;
  for (let i = 0; i < 10_050; i++) {
    store.increment(`k:${i}`, 60_000, baseNow);
  }
  assert.ok(store.size <= 10_000, `Store size (${store.size}) must stay bounded at <= 10,000`);
});
