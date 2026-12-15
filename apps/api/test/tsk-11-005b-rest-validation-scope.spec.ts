import { after, before, test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import 'reflect-metadata';
import {
  Controller,
  Get,
  INestApplication,
  Module,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { JwtStrategy } from '../src/core/auth/jwt.strategy';
import { getJwtSecret } from '../src/core/config/security-config';
import {
  AUTHENTICATED_ONLY_KEY,
  MINISTRY_KEY,
  PERMISSIONS_KEY,
  ROLES_KEY,
  SUPER_ADMIN_KEY,
} from '../src/core/decorators/roles.decorator';
import { JwtAuthGuard } from '../src/core/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../src/core/guards/module-access.guard';
import { RolesGuard, resolveSchoolIdFromRequest } from '../src/core/guards/roles.guard';
import { TenantsController } from '../src/core/tenants/tenants.controller';
import { TenantsService } from '../src/core/tenants/tenants.service';
import { AttendanceController } from '../src/modules/attendance/attendance.controller';
import { CommunicationController } from '../src/modules/communication/communication.controller';
import { CommunicationService } from '../src/modules/communication/communication.service';
import { FinanceController } from '../src/modules/finance/finance.controller';
import { GroupsController } from '../src/modules/groups/groups.controller';
import { GroupsService } from '../src/modules/groups/groups.service';
import { HomeworkController } from '../src/modules/homework/homework.controller';
import { TransportController } from '../src/modules/transport/transport.controller';
import { PrismaService } from '../src/prisma/prisma.service';

const writeTracker = {
  updateMessage: 0,
  updateMemberPermission: 0,
  updateGroup: 0,
  updatePost: 0,
  unprotectedLeak: 0,
};

function resetWriteTracker() {
  writeTracker.updateMessage = 0;
  writeTracker.updateMemberPermission = 0;
  writeTracker.updateGroup = 0;
  writeTracker.updatePost = 0;
  writeTracker.unprotectedLeak = 0;
}

const mockPrismaService = {
  user: {
    findUnique: async ({ where }: any) => {
      if (where.id === 'admin-a') {
        return {
          id: 'admin-a',
          username: 'admin-a',
          fullName: 'Admin A',
          isSuperAdmin: false,
          isMinistryAdmin: false,
          ministryPermissions: [],
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
        };
      }
      if (where.id === 'super-1') {
        return {
          id: 'super-1',
          username: 'super-1',
          fullName: 'Super Admin',
          isSuperAdmin: true,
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
      if (userId === 'admin-a' && schoolId === 'school-A') {
        return {
          id: 'mem-admin-a',
          isActive: true,
          school: { isActive: true },
          roles: [{ role: SchoolRole.SCHOOL_ADMIN }],
          customRoles: [],
        };
      }
      return null;
    },
  },
  schoolModule: {
    findUnique: async ({ where }: any) => {
      const { schoolId, moduleKey } = where.schoolId_moduleKey;
      if (
        schoolId === 'school-A' &&
        (moduleKey === ModuleKey.COMMUNICATION || moduleKey === ModuleKey.GROUPS)
      ) {
        return {
          isActive: true,
          expiresAt: null,
          school: { isActive: true },
        };
      }
      return null;
    },
  },
};

const stubCommunicationService = {
  updateMessage: async (schoolId: string, messageId: string, userId: string, content: string) => {
    writeTracker.updateMessage += 1;
    return { schoolId, messageId, userId, content };
  },
};

const stubGroupsService = {
  updateMemberPermission: async (
    schoolId: string,
    groupId: string,
    userId: string,
    canPost: boolean,
  ) => {
    writeTracker.updateMemberPermission += 1;
    return { schoolId, groupId, userId, canPost };
  },
  updateGroup: async (
    schoolId: string,
    groupId: string,
    dto: { name?: string; description?: string },
  ) => {
    writeTracker.updateGroup += 1;
    return { schoolId, groupId, ...dto };
  },
  updatePost: async (
    schoolId: string,
    postId: string,
    userId: string,
    _roles: SchoolRole[],
    content: string,
  ) => {
    writeTracker.updatePost += 1;
    return { schoolId, postId, userId, content };
  },
};

const stubTenantsService = {
  listModuleCatalog: async () => [{ key: 'COMMUNICATION' }, { key: 'GROUPS' }],
  listSchools: async () => [{ id: 'school-A', name: 'School A' }],
};

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('test-unprotected')
class UnprotectedRolesGuardController {
  // Intentionally lacks @Roles, @RequirePermission, @SuperAdminOnly, @MinistryOnly, @AuthenticatedOnly
  @Get('leak')
  leak() {
    writeTracker.unprotectedLeak += 1;
    return { leaked: true };
  }
}

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: getJwtSecret(), signOptions: { expiresIn: '1h' } }),
  ],
  controllers: [
    CommunicationController,
    GroupsController,
    TenantsController,
    UnprotectedRolesGuardController,
  ],
  providers: [
    { provide: PrismaService, useValue: mockPrismaService },
    { provide: CommunicationService, useValue: stubCommunicationService },
    { provide: GroupsService, useValue: stubGroupsService },
    { provide: TenantsService, useValue: stubTenantsService },
    JwtStrategy,
    RolesGuard,
    ModuleAccessGuard,
  ],
})
class RestValidationTestModule {}

let app: INestApplication;
let baseUrl = '';
let adminAToken = '';
let superAdminToken = '';

async function http(
  method: string,
  reqPath: string,
  headers: Record<string, string> = {},
  body?: unknown,
) {
  const reqHeaders: Record<string, string> = { ...headers };
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${reqPath}`, {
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
  return { status: res.status, body: json };
}

before(async () => {
  app = await NestFactory.create(RestValidationTestModule, { logger: false });
  app.setGlobalPrefix('api');
  // Mirror apps/api/src/main.ts ValidationPipe exactly
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  await app.listen(0);
  const addr = app.getHttpServer().address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  baseUrl = `http://127.0.0.1:${port}`;
  const jwtService = app.get(JwtService);
  adminAToken = jwtService.sign({
    sub: 'admin-a',
    username: 'admin-a',
    fullName: 'Admin A',
    isSuperAdmin: false,
    tv: 1,
  });
  superAdminToken = jwtService.sign({
    sub: 'super-1',
    username: 'super-1',
    fullName: 'Super Admin',
    isSuperAdmin: true,
    tv: 1,
  });
});

after(async () => {
  if (app) {
    await app.close();
  }
});

test('AC-005B-01: PATCH /api/communication/messages/:id accepts valid UpdateMessageDto and rejects extra/invalid fields with 400 and zero writes', async () => {
  resetWriteTracker();
  const authHeaders = {
    Authorization: `Bearer ${adminAToken}`,
    'x-school-id': 'school-A',
  };

  // Positive client payload
  const ok = await http('PATCH', '/api/communication/messages/msg-1', authHeaders, {
    content: 'Updated message content',
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.content, 'Updated message content');
  assert.equal(writeTracker.updateMessage, 1);

  // Extra mass-assignment fields rejected with 400 and no write
  const extra = await http('PATCH', '/api/communication/messages/msg-1', authHeaders, {
    content: 'Updated',
    schoolId: 'school-B',
    isAdmin: true,
  });
  assert.equal(extra.status, 400);
  assert.equal(writeTracker.updateMessage, 1);

  // Empty / whitespace-only / wrong type rejected with 400 and no write
  const empty = await http('PATCH', '/api/communication/messages/msg-1', authHeaders, {
    content: '',
  });
  assert.equal(empty.status, 400);
  const whitespace = await http('PATCH', '/api/communication/messages/msg-1', authHeaders, {
    content: '   ',
  });
  assert.equal(whitespace.status, 400);
  const wrongType = await http('PATCH', '/api/communication/messages/msg-1', authHeaders, {
    content: 123,
  });
  assert.equal(wrongType.status, 400);
  assert.equal(writeTracker.updateMessage, 1);
});

test('AC-005B-01: PATCH /api/groups/:groupId/members/:userId accepts valid boolean canPost and rejects extra/invalid fields with 400 and zero writes', async () => {
  resetWriteTracker();
  const authHeaders = {
    Authorization: `Bearer ${adminAToken}`,
    'x-school-id': 'school-A',
  };

  const ok = await http('PATCH', '/api/groups/grp-1/members/u-2', authHeaders, {
    canPost: true,
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.canPost, true);
  assert.equal(writeTracker.updateMemberPermission, 1);

  const extra = await http('PATCH', '/api/groups/grp-1/members/u-2', authHeaders, {
    canPost: true,
    schoolId: 'school-B',
    role: 'SCHOOL_ADMIN',
  });
  assert.equal(extra.status, 400);
  assert.equal(writeTracker.updateMemberPermission, 1);

  const missing = await http('PATCH', '/api/groups/grp-1/members/u-2', authHeaders, {});
  assert.equal(missing.status, 400);
  const wrongType = await http('PATCH', '/api/groups/grp-1/members/u-2', authHeaders, {
    canPost: 'true',
  });
  assert.equal(wrongType.status, 400);
  assert.equal(writeTracker.updateMemberPermission, 1);
});

test('AC-005B-01: PATCH /api/groups/:groupId accepts valid UpdateGroupDto and rejects extra/invalid fields with 400 and zero writes', async () => {
  resetWriteTracker();
  const authHeaders = {
    Authorization: `Bearer ${adminAToken}`,
    'x-school-id': 'school-A',
  };

  const ok = await http('PATCH', '/api/groups/grp-1', authHeaders, {
    name: 'Robotics Club',
    description: 'Weekly robotics sessions',
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.name, 'Robotics Club');
  assert.equal(writeTracker.updateGroup, 1);

  const extra = await http('PATCH', '/api/groups/grp-1', authHeaders, {
    name: 'Robotics Club',
    schoolId: 'school-B',
    isSuperAdmin: true,
  });
  assert.equal(extra.status, 400);
  assert.equal(writeTracker.updateGroup, 1);

  const emptyName = await http('PATCH', '/api/groups/grp-1', authHeaders, {
    name: '',
  });
  assert.equal(emptyName.status, 400);
  const whitespaceName = await http('PATCH', '/api/groups/grp-1', authHeaders, {
    name: '   ',
  });
  assert.equal(whitespaceName.status, 400);
  const wrongTypeName = await http('PATCH', '/api/groups/grp-1', authHeaders, {
    name: 123,
  });
  assert.equal(wrongTypeName.status, 400);
  const nullName = await http('PATCH', '/api/groups/grp-1', authHeaders, {
    name: null,
  });
  assert.equal(nullName.status, 400, 'name: null must be rejected with 400');
  const nullDesc = await http('PATCH', '/api/groups/grp-1', authHeaders, {
    description: null,
  });
  assert.equal(nullDesc.status, 400, 'description: null must be rejected with 400');
  assert.equal(writeTracker.updateGroup, 1);

  // Approved way to clear description: empty string (trimmed to null in GroupsService)
  const clearDesc = await http('PATCH', '/api/groups/grp-1', authHeaders, {
    description: '',
  });
  assert.equal(clearDesc.status, 200);
  assert.equal(clearDesc.body.description, '');
  assert.equal(writeTracker.updateGroup, 2);
});

test('AC-005B-01: PATCH /api/groups/posts/:postId accepts valid UpdateGroupPostDto and rejects extra/invalid fields with 400 and zero writes', async () => {
  resetWriteTracker();
  const authHeaders = {
    Authorization: `Bearer ${adminAToken}`,
    'x-school-id': 'school-A',
  };

  const ok = await http('PATCH', '/api/groups/posts/post-1', authHeaders, {
    content: 'Updated post body',
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.content, 'Updated post body');
  assert.equal(writeTracker.updatePost, 1);

  const extra = await http('PATCH', '/api/groups/posts/post-1', authHeaders, {
    content: 'Updated post body',
    isPinned: true,
    schoolId: 'school-B',
  });
  assert.equal(extra.status, 400);
  assert.equal(writeTracker.updatePost, 1);

  const empty = await http('PATCH', '/api/groups/posts/post-1', authHeaders, {
    content: '',
  });
  assert.equal(empty.status, 400);
  const whitespace = await http('PATCH', '/api/groups/posts/post-1', authHeaders, {
    content: '   ',
  });
  assert.equal(whitespace.status, 400);
  const wrongType = await http('PATCH', '/api/groups/posts/post-1', authHeaders, {
    content: 456,
  });
  assert.equal(wrongType.status, 400);
  assert.equal(writeTracker.updatePost, 1);
});

test('AC-005B-03: RolesGuard fails closed (403) when a route lacks explicit access policy metadata', async () => {
  resetWriteTracker();
  const res = await http('GET', '/api/test-unprotected/leak', {
    Authorization: `Bearer ${adminAToken}`,
    'x-school-id': 'school-A',
  });
  assert.equal(res.status, 403, 'Route without access policy metadata must fail closed with 403');
  assert.equal(writeTracker.unprotectedLeak, 0, 'Handler must not execute on fail-closed rejection');
});

test('AC-005B-03 & AC-005B-05: GET /api/tenants/modules succeeds for legitimate authenticated users via @AuthenticatedOnly while @SuperAdminOnly stays enforced', async () => {
  // Regular authenticated user without SuperAdmin or x-school-id can read module catalog
  const catalogOk = await http('GET', '/api/tenants/modules', {
    Authorization: `Bearer ${adminAToken}`,
  });
  assert.equal(catalogOk.status, 200);
  assert.ok(Array.isArray(catalogOk.body) && catalogOk.body.length === 2);

  // Unauthenticated caller is denied (401 from JwtAuthGuard)
  const catalogAnon = await http('GET', '/api/tenants/modules');
  assert.equal(catalogAnon.status, 401);

  // Regular authenticated user is denied on @SuperAdminOnly route
  const schoolsDenied = await http('GET', '/api/tenants/schools', {
    Authorization: `Bearer ${adminAToken}`,
  });
  assert.equal(schoolsDenied.status, 403);

  // Super Admin succeeds on @SuperAdminOnly route
  const schoolsOk = await http('GET', '/api/tenants/schools', {
    Authorization: `Bearer ${superAdminToken}`,
  });
  assert.equal(schoolsOk.status, 200);
});

test('AC-005B-04: missing, conflicting, or forged schoolId context is rejected fail-closed', async () => {
  resetWriteTracker();

  // Missing schoolId -> 400
  const missing = await http(
    'PATCH',
    '/api/groups/grp-1',
    { Authorization: `Bearer ${adminAToken}` },
    { name: 'Club' },
  );
  assert.equal(missing.status, 400);

  // Conflicting header vs query schoolId -> 400
  const conflicting = await http(
    'PATCH',
    '/api/groups/grp-1?schoolId=school-B',
    {
      Authorization: `Bearer ${adminAToken}`,
      'x-school-id': 'school-A',
    },
    { name: 'Club' },
  );
  assert.equal(conflicting.status, 400);

  // Forged school-B where admin-a has no membership -> 403
  const forged = await http(
    'PATCH',
    '/api/groups/grp-1',
    {
      Authorization: `Bearer ${adminAToken}`,
      'x-school-id': 'school-B',
    },
    { name: 'Club' },
  );
  assert.equal(forged.status, 403);
  assert.equal(writeTracker.updateGroup, 0);

  // Unit check: conflicting multi-value header array throws BadRequestException
  assert.throws(() =>
    resolveSchoolIdFromRequest({
      headers: { 'x-school-id': ['school-A', 'school-B'] },
    }),
  );
});

test('AC-005B-02 & AC-005B-05: static audit confirms zero inline/untyped @Body() parameters and 100% RolesGuard route policy coverage across apps/api/src', () => {
  const srcRoot = path.resolve(__dirname, '../../src');
  const controllerFiles: string[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.controller.ts')) {
        controllerFiles.push(full);
      }
    }
  };
  walk(srcRoot);
  assert.ok(controllerFiles.length >= 10, 'Expected to scan all API controllers');

  const inlineBodyViolations: string[] = [];
  const missingPolicyViolations: string[] = [];

  for (const file of controllerFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(srcRoot, file);

    // 1. Verify no inline object types or any/unknown in @Body()
    const bodyRegex = /@Body\([^)]*\)\s*([A-Za-z0-9_]+\s*:\s*[^,)]+)/g;
    let m: RegExpExecArray | null;
    while ((m = bodyRegex.exec(content)) !== null) {
      const sig = m[1].replace(/\s+/g, ' ').trim();
      const typePart = sig.split(':').slice(1).join(':').trim();
      if (
        typePart.includes('{') ||
        /\bany\b/.test(typePart) ||
        /\bunknown\b/.test(typePart) ||
        /^Record</.test(typePart)
      ) {
        inlineBodyViolations.push(`${rel} -> ${sig}`);
      }
    }

    // 2. Verify every RolesGuard controller route has an explicit access policy
    if (content.includes('RolesGuard')) {
      const [headerPart, classBody = ''] = content.split('export class');
      const classHasPolicy =
        /@(Roles|RequirePermission|SuperAdminOnly|MinistryOnly|AuthenticatedOnly)\(/.test(
          headerPart,
        );
      if (!classHasPolicy) {
        const lines = classBody.split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (/@(Get|Post|Patch|Put|Delete)\(/.test(lines[i])) {
            const window = lines.slice(Math.max(0, i - 6), i + 1).join('\n');
            if (
              !/@(Roles|RequirePermission|SuperAdminOnly|MinistryOnly|AuthenticatedOnly)\(/.test(
                window,
              )
            ) {
              missingPolicyViolations.push(`${rel}: ${lines[i].trim()}`);
            }
          }
        }
      }
    }
  }

  assert.deepEqual(
    inlineBodyViolations,
    [],
    `Found inline/untyped @Body() parameters: ${inlineBodyViolations.join(', ')}`,
  );
  assert.deepEqual(
    missingPolicyViolations,
    [],
    `Found RolesGuard routes without explicit access policy: ${missingPolicyViolations.join(', ')}`,
  );

  // Runtime metadata verification on TenantsController.listModuleCatalog
  const reflector = new Reflector();
  const isAuthOnly = reflector.getAllAndOverride<boolean>(AUTHENTICATED_ONLY_KEY, [
    TenantsController.prototype.listModuleCatalog,
    TenantsController,
  ]);
  assert.equal(isAuthOnly, true, 'TenantsController.listModuleCatalog must carry @AuthenticatedOnly()');

  // Verify Guard Ordering across all 6 module controllers: JwtAuthGuard -> RolesGuard -> ModuleAccessGuard
  for (const ModCtrl of [
    CommunicationController,
    GroupsController,
    HomeworkController,
    FinanceController,
    TransportController,
    AttendanceController,
  ]) {
    const guards = Reflect.getMetadata(GUARDS_METADATA, ModCtrl) as unknown[];
    assert.ok(Array.isArray(guards), `${ModCtrl.name} must declare @UseGuards`);
    const jwtIdx = guards.indexOf(JwtAuthGuard);
    const rolesIdx = guards.indexOf(RolesGuard);
    const modIdx = guards.indexOf(ModuleAccessGuard);
    assert.ok(
      jwtIdx >= 0 && rolesIdx > jwtIdx && modIdx > rolesIdx,
      `${ModCtrl.name} must order guards as JwtAuthGuard -> RolesGuard -> ModuleAccessGuard`,
    );
  }

  // Verify other metadata constants are wired
  assert.ok(ROLES_KEY && PERMISSIONS_KEY && SUPER_ADMIN_KEY && MINISTRY_KEY);
});
