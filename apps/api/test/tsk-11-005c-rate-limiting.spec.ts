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
import { NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { SchoolRole } from '@prisma/client';
import { AuthController } from '../src/core/auth/auth.controller';
import { AuthService } from '../src/core/auth/auth.service';
import { JwtStrategy } from '../src/core/auth/jwt.strategy';
import { getJwtSecret } from '../src/core/config/security-config';
import { JwtAuthGuard } from '../src/core/guards/jwt-auth.guard';
import {
  InMemoryRateLimitStore,
  MAX_ANON_BUCKETS,
  MAX_BUCKETS,
  RATE_LIMIT_KEY,
  RATE_LIMIT_STORE,
  RateLimit,
  RateLimitConfig,
  RateLimitGuard,
  parseTrustedProxyHops,
} from '../src/core/guards/rate-limit.guard';
import { RateLimitModule } from '../src/core/guards/rate-limit.module';
import { RolesGuard } from '../src/core/guards/roles.guard';
import { CustomRolesController } from '../src/core/roles/custom-roles.controller';
import { CustomRolesService } from '../src/core/roles/custom-roles.service';
import { SchoolAdminController } from '../src/core/school-admin/school-admin.controller';
import { CommunicationController } from '../src/modules/communication/communication.controller';
import { PrismaService } from '../src/prisma/prisma.service';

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

  // Authenticated route WITHOUT explicit RateLimitGuard (simulates groups/homework/finance/etc.)
  @UseGuards(FakeAuthGuard)
  @Get('auth-without-explicit-guard')
  authWithoutExplicitGuard(@Req() req: { user?: { userId?: string }; schoolId?: string }) {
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

  @UseGuards(RateLimitGuard)
  @RateLimit(3, 60)
  @Post('burst-target')
  burstTarget() {
    return { ok: true };
  }
}

@Injectable()
class FeatureAProbeService {
  constructor(readonly guard: RateLimitGuard) {}
}

@Controller('feature-a')
class FeatureAController {
  @UseGuards(RateLimitGuard)
  @RateLimit(5, 60)
  @Get('ping')
  ping() {
    return { module: 'A' };
  }
}

@Module({
  controllers: [FeatureAController],
  providers: [FeatureAProbeService],
  exports: [FeatureAProbeService],
})
class FeatureAModule {}

@Injectable()
class FeatureBProbeService {
  constructor(readonly guard: RateLimitGuard) {}
}

@Controller('feature-b')
class FeatureBController {
  @UseGuards(RateLimitGuard)
  @RateLimit(5, 60)
  @Get('ping')
  ping() {
    return { module: 'B' };
  }
}

@Module({
  controllers: [FeatureBController],
  providers: [FeatureBProbeService],
  exports: [FeatureBProbeService],
})
class FeatureBModule {}

const stubAuthService = {
  login: async () => ({ accessToken: 'stub-token' }),
  activateParentWithCode: async () => ({ activated: true }),
  linkChildWithCode: async () => ({ linked: true }),
  changePassword: async () => ({ changed: true }),
  logout: async () => ({ loggedOut: true }),
  getMe: async (userId: string) => ({ userId }),
};

let jwtDbLookupCount = 0;

const mockPrismaService = {
  user: {
    findUnique: async ({ where }: any) => {
      jwtDbLookupCount += 1;
      if (where.id === 'jwt-user-a' || where.id === 'jwt-user-b') {
        return {
          id: where.id,
          username: where.id,
          fullName: where.id,
          isSuperAdmin: false,
          isMinistryAdmin: false,
          ministryPermissions: [],
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
        };
      }
      return null;
    },
  },
  schoolMembership: {
    findUnique: async ({ where }: any) => {
      const { userId, schoolId } = where.userId_schoolId;
      if (
        (userId === 'jwt-user-a' && (schoolId === 'school-A' || schoolId === 'school-B')) ||
        (userId === 'jwt-user-b' && schoolId === 'school-A')
      ) {
        return {
          id: `mem-${userId}-${schoolId}`,
          isActive: true,
          school: { isActive: true },
          roles: [{ role: SchoolRole.SCHOOL_ADMIN }],
          customRoles: [],
        };
      }
      return null;
    },
  },
};

const stubCustomRolesService = {
  listRoles: async (schoolId: string) => [{ id: 'r1', schoolId, name: 'Admin' }],
};

@Module({
  imports: [
    RateLimitModule,
    FeatureAModule,
    FeatureBModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: getJwtSecret(), signOptions: { expiresIn: '1h' } }),
  ],
  controllers: [AuthController, CustomRolesController, RateLimitTestController],
  providers: [
    { provide: PrismaService, useValue: mockPrismaService },
    { provide: AuthService, useValue: stubAuthService },
    { provide: CustomRolesService, useValue: stubCustomRolesService },
    JwtStrategy,
    RolesGuard,
    FakeAuthGuard,
  ],
})
class RateLimitTestAppModule {}

let app: INestApplication;
let baseUrl = '';
let rateLimitGuard: RateLimitGuard;
let jwtUserAToken = '';
let jwtUserBToken = '';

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
  const jwtService = app.get(JwtService);
  jwtUserAToken = jwtService.sign({
    sub: 'jwt-user-a',
    username: 'jwt-user-a',
    fullName: 'User A',
    isSuperAdmin: false,
    tv: 1,
  });
  jwtUserBToken = jwtService.sign({
    sub: 'jwt-user-b',
    username: 'jwt-user-b',
    fullName: 'User B',
    isSuperAdmin: false,
    tv: 1,
  });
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

test('AC-005C-01 (Concurrent Burst): simultaneous requests exceeding limit allow exactly N and reject the rest with 429', async () => {
  rateLimitGuard.resetStore();

  const responses = await Promise.all(
    Array.from({ length: 10 }, () => http('POST', '/api/test-rl/burst-target')),
  );
  const allowed = responses.filter((r) => r.status === 201);
  const rejected = responses.filter((r) => r.status === 429);

  assert.equal(allowed.length, 3, 'Exactly 3 concurrent requests should succeed');
  assert.equal(rejected.length, 7, 'Remaining 7 concurrent requests must return 429');
  for (const r of rejected) {
    assert.ok(Number(r.headers.get('retry-after')) >= 1);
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

test('AC-005C-02 (TRUST_PROXY=true / hop-count=1): spoofed left-side X-Forwarded-For cannot bypass real proxy-appended client IP', async () => {
  const prevLimit = process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
  const prevTrust = process.env.TRUST_PROXY;
  const prevTrustedIps = process.env.TRUSTED_PROXY_IPS;
  process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = '2';
  process.env.TRUST_PROXY = 'true';
  process.env.TRUSTED_PROXY_IPS = '127.0.0.1,::1';
  rateLimitGuard.resetStore();

  try {
    // Behind 1 reverse proxy, proxy appends real client IP (203.0.113.50) to the right.
    // Attacker varies the spoofed left-side IP on every request.
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '1.1.1.1, 203.0.113.50' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '2.2.2.2, 203.0.113.50' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '3.3.3.3, 203.0.113.50' })).status,
      429,
      'Spoofing left-side X-Forwarded-For must NOT bypass rate limit when TRUST_PROXY is enabled',
    );

    // Different legitimate client IP behind the same reverse proxy must still succeed
    const otherClient = await http('POST', '/api/auth/login', {
      'x-forwarded-for': '203.0.113.51',
    });
    assert.equal(otherClient.status, 201);
  } finally {
    if (prevLimit === undefined) delete process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
    else process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = prevLimit;
    if (prevTrust === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrust;
    if (prevTrustedIps === undefined) delete process.env.TRUSTED_PROXY_IPS;
    else process.env.TRUSTED_PROXY_IPS = prevTrustedIps;
  }
});

test('AC-005C-02 (TRUST_PROXY=2): multi-hop reverse proxy selects the exact client IP from the right', async () => {
  const prevLimit = process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
  const prevTrust = process.env.TRUST_PROXY;
  const prevTrustedIps = process.env.TRUSTED_PROXY_IPS;
  process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = '2';
  process.env.TRUST_PROXY = '2';
  process.env.TRUSTED_PROXY_IPS = '127.0.0.1,::1';
  rateLimitGuard.resetStore();

  try {
    assert.equal(parseTrustedProxyHops('false'), 0);
    assert.equal(parseTrustedProxyHops('0'), 0);
    assert.equal(parseTrustedProxyHops('true'), 1);
    assert.equal(parseTrustedProxyHops('2'), 2);
    assert.equal(parseTrustedProxyHops('invalid'), 0);

    // 2 trusted hops (e.g. CDN -> Nginx -> API): chain is [spoofed, realClient, cdnEdge]
    assert.equal(
      (
        await http('POST', '/api/auth/login', {
          'x-forwarded-for': '9.9.9.1, 198.51.100.20, 172.68.0.1',
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await http('POST', '/api/auth/login', {
          'x-forwarded-for': '9.9.9.2, 198.51.100.20, 172.68.0.2',
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await http('POST', '/api/auth/login', {
          'x-forwarded-for': '9.9.9.3, 198.51.100.20, 172.68.0.3',
        })
      ).status,
      429,
    );

    // Different real client IP through the same 2 proxies succeeds
    assert.equal(
      (
        await http('POST', '/api/auth/login', {
          'x-forwarded-for': '198.51.100.21, 172.68.0.1',
        })
      ).status,
      201,
    );
  } finally {
    if (prevLimit === undefined) delete process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
    else process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = prevLimit;
    if (prevTrust === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrust;
    if (prevTrustedIps === undefined) delete process.env.TRUSTED_PROXY_IPS;
    else process.env.TRUSTED_PROXY_IPS = prevTrustedIps;
  }
});

test('AC-005C-04: two distinct authenticated users behind the same school IP are isolated on both explicit and implicit controllers', async () => {
  const prevDefaultLimit = process.env.RATE_LIMIT_DEFAULT_API_LIMIT;
  process.env.RATE_LIMIT_DEFAULT_API_LIMIT = '2';
  rateLimitGuard.resetStore();

  try {
    // 1. Explicit @UseGuards(FakeAuthGuard, RateLimitGuard)
    const a1 = await http('POST', '/api/test-rl/protected-action', {
      'x-test-user-id': 'user-a',
      'x-test-verified-school-id': 'school-1',
    });
    const a2 = await http('POST', '/api/test-rl/protected-action', {
      'x-test-user-id': 'user-a',
      'x-test-verified-school-id': 'school-1',
    });
    assert.equal(a1.status, 201);
    assert.equal(a1.headers.get('x-ratelimit-remaining'), '1', 'Must not double-count');
    assert.equal(a2.status, 201);
    assert.equal(a2.headers.get('x-ratelimit-remaining'), '0');
    assert.equal(
      (
        await http('POST', '/api/test-rl/protected-action', {
          'x-test-user-id': 'user-a',
          'x-test-verified-school-id': 'school-1',
        })
      ).status,
      429,
    );

    const b1 = await http('POST', '/api/test-rl/protected-action', {
      'x-test-user-id': 'user-b',
      'x-test-verified-school-id': 'school-1',
    });
    assert.equal(b1.status, 201);
    assert.equal(b1.headers.get('x-ratelimit-remaining'), '1');

    // 2. Authenticated controller WITHOUT explicit RateLimitGuard (enforced post-auth via RateLimitInterceptor)
    assert.equal(
      (
        await http('GET', '/api/test-rl/auth-without-explicit-guard', {
          'x-test-user-id': 'teacher-1',
          'x-test-verified-school-id': 'school-nat',
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await http('GET', '/api/test-rl/auth-without-explicit-guard', {
          'x-test-user-id': 'teacher-1',
          'x-test-verified-school-id': 'school-nat',
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await http('GET', '/api/test-rl/auth-without-explicit-guard', {
          'x-test-user-id': 'teacher-1',
          'x-test-verified-school-id': 'school-nat',
        })
      ).status,
      429,
    );

    // Teacher-2 on the EXACT SAME school NAT IP must NOT be affected by Teacher-1's quota
    const t2 = await http('GET', '/api/test-rl/auth-without-explicit-guard', {
      'x-test-user-id': 'teacher-2',
      'x-test-verified-school-id': 'school-nat',
    });
    assert.equal(t2.status, 200, 'Second user behind same school NAT IP must keep independent quota');
    assert.equal(t2.headers.get('x-ratelimit-remaining'), '1');
  } finally {
    if (prevDefaultLimit === undefined) delete process.env.RATE_LIMIT_DEFAULT_API_LIMIT;
    else process.env.RATE_LIMIT_DEFAULT_API_LIMIT = prevDefaultLimit;
  }
});

test('Unified Store: all NestJS feature modules share one process-wide RateLimitStore instance', async () => {
  const rootStore = app.get<InMemoryRateLimitStore>(RATE_LIMIT_STORE);
  const probeA = app.get(FeatureAProbeService);
  const probeB = app.get(FeatureBProbeService);

  assert.strictEqual(rateLimitGuard.getStore(), rootStore, 'Root RateLimitGuard must use unified store');
  assert.strictEqual(probeA.guard.getStore(), rootStore, 'FeatureAModule must share unified store');
  assert.strictEqual(probeB.guard.getStore(), rootStore, 'FeatureBModule must share unified store');

  rateLimitGuard.resetStore();
  assert.equal(rootStore.size, 0);

  assert.equal((await http('GET', '/api/feature-a/ping')).status, 200);
  const sizeAfterA = rootStore.size;
  assert.ok(sizeAfterA >= 1);
  assert.equal((await http('GET', '/api/feature-b/ping')).status, 200);
  assert.ok(
    rootStore.size > sizeAfterA,
    'Counters from both feature modules must live in the same unified store',
  );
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

test('AC-005C-03 (Route Coverage): auth, custom-roles, communication, and school-admin export/import routes have explicit configurable @RateLimit policies', () => {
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
      config && config.limit >= expectedMinLimit && config.ttlSeconds > 0 && Boolean(config.profile),
      `${ControllerClass.name}.${methodName} must declare @RateLimit metadata with a configurable profile`,
    );
  };

  // Auth endpoints (including logout from TSK-11-005A)
  for (const method of ['login', 'activateParent', 'linkChild', 'changePassword', 'logout', 'me']) {
    assertRouteRateLimit(AuthController, method, 1);
  }

  // Authenticated auth endpoints must place RateLimitGuard AFTER JwtAuthGuard
  for (const method of ['linkChild', 'changePassword', 'logout', 'me']) {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      AuthController.prototype[method],
    ) as unknown[];
    assert.ok(Array.isArray(guards));
    const jwtIdx = guards.indexOf(JwtAuthGuard);
    const rlIdx = guards.indexOf(RateLimitGuard);
    assert.ok(jwtIdx >= 0 && rlIdx > jwtIdx, `AuthController.${method} must run RateLimitGuard after JwtAuthGuard`);
  }

  // CustomRoles endpoints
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

  // SchoolAdmin export/import & sensitive endpoints (including import-template)
  for (const method of [
    'exportStudentsCsv',
    'getImportTemplate',
    'previewBulkImportStudents',
    'resetStudentPassword',
    'bulkImportStudents',
  ]) {
    assertRouteRateLimit(SchoolAdminController, method, 1);
  }
});

test('Standalone RateLimitGuard: enforces limits directly on real controller handlers without RateLimitModule (no fail-open bypass)', () => {
  const isolatedStore = new InMemoryRateLimitStore();
  const guard = new RateLimitGuard(new Reflector(), isolatedStore);
  const prevLimit = process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
  process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = '2';

  try {
    const makeCtx = () =>
      ({
        getType: () => 'http',
        getHandler: () => AuthController.prototype.login,
        getClass: () => AuthController,
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'POST',
            path: '/api/auth/login',
            socket: { remoteAddress: '::FFFF:10.0.0.5' },
            headers: {},
          }),
          getResponse: () => ({ setHeader: () => undefined }),
        }),
      }) as unknown as ExecutionContext;

    assert.equal(guard.canActivate(makeCtx()), true);
    assert.equal(guard.canActivate(makeCtx()), true);
    assert.throws(() => guard.canActivate(makeCtx()));
  } finally {
    if (prevLimit === undefined) delete process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
    else process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = prevLimit;
  }
});

test('AC-005C-02 (TRUST_PROXY=2 with short chain): fails closed to socket remoteAddress when X-Forwarded-For has fewer hops than configured', async () => {
  const prevLimit = process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
  const prevTrust = process.env.TRUST_PROXY;
  process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = '2';
  process.env.TRUST_PROXY = '2';
  rateLimitGuard.resetStore();

  try {
    // Only 1 IP in X-Forwarded-For when TRUST_PROXY=2 -> must ignore spoofed header and use socket remoteAddress
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '1.1.1.1' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '2.2.2.2' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '3.3.3.3' })).status,
      429,
      'Short X-Forwarded-For chain (< hops) must fail closed to socket remoteAddress',
    );
  } finally {
    if (prevLimit === undefined) delete process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
    else process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = prevLimit;
    if (prevTrust === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrust;
  }
});

test('InMemoryRateLimitStore: preserves active unexpired counters at MAX_BUCKETS without resetting quota early', () => {
  const store = new InMemoryRateLimitStore();
  const baseNow = 1_000_000;

  // Fill active bucket to 2 requests
  store.increment('victim:active:bucket', 60_000, baseNow);
  const activeEntry = store.increment('victim:active:bucket', 60_000, baseNow);
  assert.equal(activeEntry.count, 2);

  // Flood store past MAX_BUCKETS with distinct keys in the same active window
  for (let i = 0; i < MAX_BUCKETS + 200; i++) {
    store.increment(`flood:${i}`, 60_000, baseNow);
  }

  // Memory remains bounded (<= MAX_BUCKETS + 1 overflow bucket) AND active counter is NEVER evicted
  assert.ok(store.size <= MAX_BUCKETS + 1, `Store size (${store.size}) must stay bounded`);
  assert.equal(store.hasActiveKey('victim:active:bucket', baseNow), true);
  const nextVictimHit = store.increment('victim:active:bucket', 60_000, baseNow + 100);
  assert.equal(nextVictimHit.count, 3, 'Active bucket must NOT be reset before TTL expires');
});

test('Pre-Auth IP Gate: blocks 401/403 floods with 429 before DB lookup without double-counting valid JWT traffic', async () => {
  const prevPreAuthLimit = process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT;
  const prevSensitiveReadLimit = process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT;
  process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT = '3';
  process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT = '2';
  rateLimitGuard.resetStore();
  jwtDbLookupCount = 0;

  try {
    // 3 unauthenticated requests fail with 401 from JwtAuthGuard
    for (let i = 0; i < 3; i++) {
      const res = await http('GET', '/api/auth/me');
      assert.equal(res.status, 401);
    }
    // 4th unauthenticated request is blocked with 429 BEFORE JwtAuthGuard/RolesGuard runs
    const lookupsBefore429 = jwtDbLookupCount;
    const blocked = await http('GET', '/api/auth/me');
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
    assert.equal(jwtDbLookupCount, lookupsBefore429, 'Pre-auth 429 must short-circuit before DB lookup');

    // Reset and verify legitimate JWT request is NOT double-counted against SENSITIVE_READ (limit=2)
    rateLimitGuard.resetStore();
    const ok1 = await http('GET', '/api/auth/me', { Authorization: `Bearer ${jwtUserAToken}` });
    const ok2 = await http('GET', '/api/auth/me', { Authorization: `Bearer ${jwtUserAToken}` });
    const over = await http('GET', '/api/auth/me', { Authorization: `Bearer ${jwtUserAToken}` });
    assert.equal(ok1.status, 200);
    assert.equal(ok1.headers.get('x-ratelimit-remaining'), '1');
    assert.equal(ok2.status, 200);
    assert.equal(ok2.headers.get('x-ratelimit-remaining'), '0');
    assert.equal(over.status, 429);
  } finally {
    if (prevPreAuthLimit === undefined) delete process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT;
    else process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT = prevPreAuthLimit;
    if (prevSensitiveReadLimit === undefined) delete process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT;
    else process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT = prevSensitiveReadLimit;
  }
});

test('Real JWT + RolesGuard Regression: isolates users on same school NAT IP, isolates schools, and handles concurrent requests', async () => {
  const prevSensitiveReadLimit = process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT;
  const prevPreAuthLimit = process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT;
  process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT = '2';
  process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT = '50';
  rateLimitGuard.resetStore();

  try {
    // User A exhausts quota on GET /api/roles for school-A
    const a1 = await http('GET', '/api/roles', {
      Authorization: `Bearer ${jwtUserAToken}`,
      'x-school-id': 'school-A',
    });
    const a2 = await http('GET', '/api/roles', {
      Authorization: `Bearer ${jwtUserAToken}`,
      'x-school-id': 'school-A',
    });
    const a3 = await http('GET', '/api/roles', {
      Authorization: `Bearer ${jwtUserAToken}`,
      'x-school-id': 'school-A',
    });
    assert.equal(a1.status, 200);
    assert.equal(a2.status, 200);
    assert.equal(a3.status, 429);

    // Same User A in school-B has an independent tenant bucket
    const aSchoolB = await http('GET', '/api/roles', {
      Authorization: `Bearer ${jwtUserAToken}`,
      'x-school-id': 'school-B',
    });
    assert.equal(aSchoolB.status, 200, 'Different verified schoolId must have independent bucket');

    // User B on the exact same school-A and same loopback NAT IP keeps full quota (concurrent burst)
    const concurrentB = await Promise.all(
      Array.from({ length: 4 }, () =>
        http('GET', '/api/roles', {
          Authorization: `Bearer ${jwtUserBToken}`,
          'x-school-id': 'school-A',
        }),
      ),
    );
    const b200 = concurrentB.filter((r) => r.status === 200).length;
    const b429 = concurrentB.filter((r) => r.status === 429).length;
    assert.equal(b200, 2, 'User B must get full 2-request quota concurrently on same NAT IP');
    assert.equal(b429, 2, 'User B excess concurrent requests must return 429');
  } finally {
    if (prevSensitiveReadLimit === undefined) delete process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT;
    else process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT = prevSensitiveReadLimit;
    if (prevPreAuthLimit === undefined) delete process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT;
    else process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT = prevPreAuthLimit;
  }
});

test('AC-005C-02 (TRUSTED_PROXY_IPS & IP Validation): direct untrusted peer and malformed X-Forwarded-For fail closed', async () => {
  const prevLimit = process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
  const prevTrust = process.env.TRUST_PROXY;
  const prevTrustedIps = process.env.TRUSTED_PROXY_IPS;
  process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = '2';
  process.env.TRUST_PROXY = 'true';
  rateLimitGuard.resetStore();

  try {
    // 1. Direct connection from 127.0.0.1 when TRUSTED_PROXY_IPS only trusts 10.0.0.10 -> ignores X-Forwarded-For
    process.env.TRUSTED_PROXY_IPS = '10.0.0.10';
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '198.51.100.1' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '198.51.100.2' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '198.51.100.3' })).status,
      429,
      'Untrusted peer must not spoof X-Forwarded-For even when TRUST_PROXY=true',
    );

    // 2. Trusted peer (127.0.0.1) with malformed X-Forwarded-For fails closed to direct IP
    rateLimitGuard.resetStore();
    process.env.TRUSTED_PROXY_IPS = '127.0.0.1,::1';
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': 'not-an-ip-1' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': 'not-an-ip-2' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': 'not-an-ip-3' })).status,
      429,
      'Malformed X-Forwarded-For must fail closed to socket remoteAddress',
    );

    // 3. TRUST_PROXY=true WITHOUT TRUSTED_PROXY_IPS fails closed and ignores X-Forwarded-For
    rateLimitGuard.resetStore();
    delete process.env.TRUSTED_PROXY_IPS;
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '198.51.100.10' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '198.51.100.11' })).status,
      201,
    );
    assert.equal(
      (await http('POST', '/api/auth/login', { 'x-forwarded-for': '198.51.100.12' })).status,
      429,
      'TRUST_PROXY=true without TRUSTED_PROXY_IPS must fail closed to direct IP',
    );
  } finally {
    if (prevLimit === undefined) delete process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT;
    else process.env.RATE_LIMIT_AUTH_LOGIN_LIMIT = prevLimit;
    if (prevTrust === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrust;
    if (prevTrustedIps === undefined) delete process.env.TRUSTED_PROXY_IPS;
    else process.env.TRUSTED_PROXY_IPS = prevTrustedIps;
  }
});

test('Shared School NAT + Pre-Auth IP Gate: valid JWT users never increment PRE_AUTH_IP, while invalid JWT 401 floods are blocked before DB lookup', async () => {
  const prevPreAuthLimit = process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT;
  const prevSensitiveReadLimit = process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT;
  process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT = '1';
  process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT = '5';
  rateLimitGuard.resetStore();
  jwtDbLookupCount = 0;

  try {
    // 1. Multiple valid JWT users on the SAME school NAT IP exceed PRE_AUTH_IP_LIMIT=1 in total requests
    //    and ALL succeed because valid 200 responses never increment PRE_AUTH_IP.
    for (let i = 0; i < 3; i++) {
      const resA = await http('GET', '/api/auth/me', { Authorization: `Bearer ${jwtUserAToken}` });
      assert.equal(resA.status, 200);
      const resB = await http('GET', '/api/auth/me', { Authorization: `Bearer ${jwtUserBToken}` });
      assert.equal(resB.status, 200);
    }

    // 2. Now send 1 invalid Bearer token (401 from JwtAuthGuard) -> increments PRE_AUTH_IP to 1
    const bad1 = await http('GET', '/api/auth/me', { Authorization: 'Bearer invalid.jwt.token' });
    assert.equal(bad1.status, 401);

    // Give finish listener a tick to record the 401
    await new Promise((r) => setTimeout(r, 20));

    // 3. Next invalid Bearer token is blocked with 429 BEFORE JwtAuthGuard / DB lookup
    const lookupsBefore = jwtDbLookupCount;
    const bad2 = await http('GET', '/api/auth/me', { Authorization: 'Bearer invalid.jwt.token' });
    assert.equal(bad2.status, 429);
    assert.equal(jwtDbLookupCount, lookupsBefore);
  } finally {
    if (prevPreAuthLimit === undefined) delete process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT;
    else process.env.RATE_LIMIT_PRE_AUTH_IP_LIMIT = prevPreAuthLimit;
    if (prevSensitiveReadLimit === undefined) delete process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT;
    else process.env.RATE_LIMIT_SENSITIVE_READ_LIMIT = prevSensitiveReadLimit;
  }
});

test('InMemoryRateLimitStore: anonymous/pre-auth flood saturating MAX_ANON_BUCKETS never affects unrelated authenticated users', () => {
  const store = new InMemoryRateLimitStore();
  const baseNow = 1_000_000;

  // Flood anonymous/pre-auth pool past MAX_ANON_BUCKETS
  for (let i = 0; i < MAX_ANON_BUCKETS + 500; i++) {
    store.increment(`PRE_AUTH:GET:/api/auth/me:198.51.100.${i}`, 60_000, baseNow);
  }

  // Unrelated authenticated user gets their own clean bucket (count === 1), completely unaffected
  const authUser1 = store.increment('GET:/api/roles:user-1:school-A:10.0.0.1', 60_000, baseNow);
  const authUser2 = store.increment('GET:/api/roles:user-2:school-B:10.0.0.2', 60_000, baseNow);
  assert.equal(authUser1.count, 1, 'Authenticated user 1 must not be affected by anon overflow');
  assert.equal(authUser2.count, 1, 'Authenticated user 2 must not be affected by anon overflow');
  assert.ok(store.size <= MAX_BUCKETS + 128, 'Total store size must remain bounded');
});
