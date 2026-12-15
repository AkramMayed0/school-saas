import { test, after, before } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:5432/school_saas_test';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'isolated-test-jwt-secret-key';

import { AppModule } from '../src/app.module';
import { normalizeArabicText } from '../src/core/common/arabic-search.util';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

let app: INestApplication;
let baseUrl = '';
let schoolId = '';
let adminToken = '';

async function http(
  method: string,
  path: string,
  token?: string,
  hdrSchoolId?: string,
  body?: unknown,
) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (hdrSchoolId) headers['x-school-id'] = hdrSchoolId;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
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
  await prisma.$connect();

  const suffix = `pg_${Date.now()}`;
  const pwdHash = await bcrypt.hash('TestPass123!', 10);

  const school = await prisma.school.create({
    data: { name: `PG School ${suffix}`, slug: `pg-${suffix}`, code: `PG${suffix.slice(-4)}` },
  });
  schoolId = school.id;

  const admin = await prisma.user.create({
    data: {
      username: `pg_admin_${suffix}`,
      fullName: 'PG Admin',
      passwordHash: pwdHash,
      mustChangePassword: false,
      isActive: true,
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: admin.id,
      schoolId,
      isActive: true,
      roles: { create: { role: SchoolRole.SCHOOL_ADMIN } },
    },
  });

  const stuUser = await prisma.user.create({
    data: {
      username: `pg_stu_${suffix}`,
      fullName: 'أَحْمَد إِبْرَاهِيم فاطمة',
      passwordHash: pwdHash,
      mustChangePassword: false,
      isActive: true,
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: stuUser.id,
      schoolId,
      isActive: true,
      roles: { create: { role: SchoolRole.STUDENT } },
    },
  });
  await prisma.studentProfile.create({
    data: {
      schoolId,
      userId: stuUser.id,
      academicCode: `STU-${suffix}`,
      parentInviteCode: `INV-${suffix}`,
      status: 'ACTIVE',
    },
  });

  app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  await app.listen(0);
  const address = app.getHttpServer().address() as { port: number };
  baseUrl = `http://127.0.0.1:${address.port}`;

  const loginRes = await http('POST', '/api/auth/login', undefined, undefined, {
    username: `PG_ADMIN_${suffix.toUpperCase()}`,
    password: 'TestPass123!',
  });
  assert.equal(loginRes.status, 201, 'Case-insensitive login must succeed');
  adminToken = loginRes.body.accessToken;
});

after(async () => {
  await app?.close();
  await prisma.$disconnect();
});

test('1. normalizeArabicText folds hamza, alef-maksura, ta-marbuta, and strips tashkeel', () => {
  assert.equal(normalizeArabicText('أَحْمَد'), 'احمد');
  assert.equal(normalizeArabicText('إِبْرَاهِيم'), 'ابراهيم');
  assert.equal(normalizeArabicText('آلاء'), 'الاء');
  assert.equal(normalizeArabicText('مُصْطَفَى'), 'مصطفي');
  assert.equal(normalizeArabicText('فاطمة'), 'فاطمه');
});

test('2. PostgreSQL Arabic search matches hamza and diacritics variants in listStudents', async () => {
  for (const term of ['احمد', 'ابراهيم', 'فاطمه', 'أحمد']) {
    const res = await http(
      'GET',
      `/api/school-admin/students?search=${encodeURIComponent(term)}`,
      adminToken,
      schoolId,
    );
    assert.equal(res.status, 200);
    const list = Array.isArray(res.body) ? res.body : res.body.items ?? [];
    assert.ok(
      list.some((s: any) => s.user?.fullName?.includes('أَحْمَد')),
      `Expected search "${term}" to match student "أَحْمَد إِبْرَاهِيم فاطمة"`,
    );
  }
});

test('3. PostgreSQL enforces case-insensitive uniqueness on User.username and School.code/slug', async () => {
  const s = Date.now();
  await prisma.user.create({
    data: {
      username: `MixedCase_${s}`,
      fullName: 'Case User',
      passwordHash: 'hash',
      isActive: true,
    },
  });

  await assert.rejects(() =>
    prisma.user.create({
      data: {
        username: `mixedcase_${s}`,
        fullName: 'Dup User',
        passwordHash: 'hash',
        isActive: true,
      },
    }),
  );

  await prisma.school.create({
    data: {
      name: `Case School ${s}`,
      code: `Code_${s}`,
      slug: `Slug-${s}`,
    },
  });

  await assert.rejects(() =>
    prisma.school.create({
      data: {
        name: `Dup School ${s}`,
        code: `code_${s}`,
        slug: `other-${s}`,
      },
    }),
  );
});

test('4. Data migration helper detects case collisions and verifies row counts', async () => {
  const scriptUrl = pathToFileURL(
    path.resolve(__dirname, '..', '..', 'scripts', 'migrate-mysql-to-pg.mjs'),
  ).href;
  const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
  const mod = await dynamicImport(scriptUrl);
  const collisions = mod.findCaseInsensitiveCollisions(
    [{ username: 'Admin' }, { username: 'admin' }, { username: 'user1' }],
    'username',
  );
  assert.equal(collisions.length, 1);
  assert.equal(collisions[0].normalized, 'admin');

  const okVerify = mod.verifyRowCounts({ User: 10, School: 2 }, { User: 10, School: 2 });
  assert.equal(okVerify.ok, true);

  const badVerify = mod.verifyRowCounts({ User: 10, School: 2 }, { User: 9, School: 2 });
  assert.equal(badVerify.ok, false);
  assert.equal(badVerify.mismatches[0].table, 'User');
});

test('5. Concurrent case-insensitive User.username and School.code inserts allow only 1 winner', async () => {
  const s = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const [u1, u2] = await Promise.allSettled([
    prisma.user.create({
      data: {
        username: `ConcurrentUser_${s}`,
        fullName: 'Concurrent A',
        passwordHash: 'hash',
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        username: `concurrentuser_${s}`,
        fullName: 'Concurrent B',
        passwordHash: 'hash',
        isActive: true,
      },
    }),
  ]);
  const userFulfilled = [u1, u2].filter((r) => r.status === 'fulfilled').length;
  const userRejected = [u1, u2].filter((r) => r.status === 'rejected').length;
  assert.equal(userFulfilled, 1);
  assert.equal(userRejected, 1);

  const [s1, s2] = await Promise.allSettled([
    prisma.school.create({
      data: { name: `Conc S1 ${s}`, code: `ConcCode_${s}`, slug: `conc-slug-1-${s}` },
    }),
    prisma.school.create({
      data: { name: `Conc S2 ${s}`, code: `conccode_${s}`, slug: `conc-slug-2-${s}` },
    }),
  ]);
  assert.equal([s1, s2].filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal([s1, s2].filter((r) => r.status === 'rejected').length, 1);
});

test('6. Arabic search paginates in PostgreSQL SQL without fetching all student IDs', async () => {
  const s = Date.now();
  const pwdHash = await bcrypt.hash('TestPass123!', 10);
  for (const [idx, name] of ['طَالِب الاختبار ١', 'طالب الاختبار ٢', 'طالِب الاختبار ٣'].entries()) {
    const u = await prisma.user.create({
      data: {
        username: `pg_page_${s}_${idx}`,
        fullName: name,
        passwordHash: pwdHash,
        isActive: true,
      },
    });
    await prisma.studentProfile.create({
      data: {
        schoolId,
        userId: u.id,
        academicCode: `PGP-${s}-${idx}`,
        parentInviteCode: `PGPI-${s}-${idx}`,
        status: 'ACTIVE',
      },
    });
  }

  const page2 = await http(
    'GET',
    `/api/school-admin/students?search=${encodeURIComponent('طالب الاختبار')}&paginated=true&page=2&limit=2`,
    adminToken,
    schoolId,
  );
  assert.equal(page2.status, 200);
  assert.equal(page2.body.total, 3);
  assert.equal(page2.body.items.length, 1);
});

test('7. Migration covers all Prisma models, transfers Enum/JSON/DateTime/FKs, verifies content pre-commit, and rolls back on mismatch', async () => {
  const fs = await import('node:fs');
  const schemaPath = path.resolve(__dirname, '..', '..', 'prisma', 'schema.prisma');
  const schemaText = fs.readFileSync(schemaPath, 'utf8');
  const schemaModels = Array.from(schemaText.matchAll(/^model\s+(\w+)\s+\{/gm)).map((m) => m[1]);

  const scriptPath = path.resolve(__dirname, '..', '..', 'scripts', 'migrate-mysql-to-pg.mjs');
  const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
  const mod = await dynamicImport(pathToFileURL(scriptPath).href);

  // Every model in schema.prisma must be present in MIGRATION_TABLE_ORDER
  assert.deepEqual(
    [...mod.MIGRATION_TABLE_ORDER].sort(),
    [...schemaModels].sort(),
    'MIGRATION_TABLE_ORDER must match all models in prisma/schema.prisma',
  );

  // Verify migrate-mysql-to-pg.mjs never falls back to DATABASE_URL for TARGET_PG_URL
  const scriptSrc = fs.readFileSync(scriptPath, 'utf8');
  assert.equal(scriptSrc.includes('ON CONFLICT DO NOTHING'), false);
  assert.equal(scriptSrc.includes('TARGET_PG_URL || process.env.DATABASE_URL'), false);

  // Test pre-commit rollback when content digest mismatches
  const s = Date.now();
  const mockSchoolId = `mig_sch_${s}`;
  const mockData: Record<string, any[]> = {
    School: [
      {
        id: mockSchoolId,
        name: `Migrated School ${s}`,
        slug: `mig-slug-${s}`,
        code: `MIG_${s}`,
        isActive: true,
        createdAt: new Date('2026-01-15T10:00:00.000Z'),
        updatedAt: new Date('2026-01-15T10:00:00.000Z'),
      },
    ],
  };

  await assert.rejects(
    () =>
      mod.migrateMysqlToPostgres({
        tables: ['School'],
        querySource: async (_sql: string, table: string) => mockData[table] ?? [],
        pg: prisma,
        verifyInsertedIdsOnly: true,
        tamperDigestForTest: () => 'tampered-digest',
      }),
    /Pre-commit content digest mismatch/,
  );

  // Rolled-back school must NOT exist in PostgreSQL
  const rolledBack = await prisma.school.findUnique({ where: { id: mockSchoolId } });
  assert.equal(rolledBack, null, 'Failed pre-commit verification must roll back inserted rows');

  // Positive real PostgreSQL transfer with Enum, JSONB, DateTime, and FK relations
  const migUserId = `mig_usr_${s}`;
  const migFieldId = `mig_fld_${s}`;
  const migStuId = `mig_stu_${s}`;
  const fullData: Record<string, any[]> = {
    School: mockData.School,
    User: [
      {
        id: migUserId,
        username: `mig_user_${s}`,
        fullName: 'طالب منقول',
        passwordHash: 'hash',
        isSuperAdmin: false,
        isMinistryAdmin: false,
        mustChangePassword: false,
        isActive: true,
        tokenVersion: 0,
        createdAt: new Date('2026-01-15T10:00:00.000Z'),
        updatedAt: new Date('2026-01-15T10:00:00.000Z'),
      },
    ],
    CustomFieldDefinition: [
      {
        id: migFieldId,
        schoolId: mockSchoolId,
        entityType: 'STUDENT',
        key: 'blood_type',
        labelAr: 'فصيلة الدم',
        fieldType: 'SELECT',
        optionsJson: [{ id: 'o1', labelAr: 'O+', sortOrder: 0, isActive: true }],
        isRequired: false,
        showInTable: false,
        showInExport: false,
        visibility: 'PARENT_AND_STUDENT',
        section: 'صحي',
        sortOrder: 0,
        isActive: true,
        createdAt: new Date('2026-01-15T10:00:00.000Z'),
        updatedAt: new Date('2026-01-15T10:00:00.000Z'),
      },
    ],
    StudentProfile: [
      {
        id: migStuId,
        schoolId: mockSchoolId,
        userId: migUserId,
        academicCode: `MIG-STU-${s}`,
        parentInviteCode: `MIG-INV-${s}`,
        status: 'ACTIVE',
        genderTrack: 'GENERAL',
        studyMode: 'REGULAR',
        enrollmentType: 'NEW',
        seatBookedPaid: false,
        customFields: { blood_type: 'O+' },
      },
    ],
  };

  try {
    const okRes = await mod.migrateMysqlToPostgres({
      tables: ['School', 'User', 'CustomFieldDefinition', 'StudentProfile'],
      querySource: async (_sql: string, table: string) => fullData[table] ?? [],
      pg: prisma,
      verifyInsertedIdsOnly: true,
    });
    assert.equal(okRes.targetCounts.School >= 1, true);
    const savedStu = await prisma.studentProfile.findUnique({ where: { id: migStuId } });
    assert.ok(savedStu);
    assert.deepEqual(savedStu.customFields, { blood_type: 'O+' });
  } finally {
    await prisma.studentProfile.deleteMany({ where: { id: migStuId } });
    await prisma.customFieldDefinition.deleteMany({ where: { id: migFieldId } });
    await prisma.user.deleteMany({ where: { id: migUserId } });
    await prisma.school.deleteMany({ where: { id: mockSchoolId } });
  }
});

test('8. Type-aware conversion & content digest: tinyint(1) -> boolean, and JSON-like TEXT is not parsed as JSON', async () => {
  const scriptPath = path.resolve(__dirname, '..', '..', 'scripts', 'migrate-mysql-to-pg.mjs');
  const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
  const mod = await dynamicImport(pathToFileURL(scriptPath).href);

  // Boolean conversion strictly by column type
  assert.equal(mod.convertValueForPgColumn(1, { dataType: 'boolean' }), true);
  assert.equal(mod.convertValueForPgColumn(0, { dataType: 'boolean' }), false);
  // Plain text "1" stays "1" when column type is text
  assert.equal(mod.convertValueForPgColumn('1', { dataType: 'text' }), '1');

  // Content digest: JSON-like text in a TEXT column must NOT be parsed/reordered as JSON
  const colTypes = new Map([
    ['noteText', { dataType: 'text' }],
    ['payloadJson', { dataType: 'jsonb' }],
  ]);
  const d1 = mod.computeTableContentDigest(
    [{ noteText: '{"b":2,"a":1}', payloadJson: '{"b":2,"a":1}' }],
    ['noteText', 'payloadJson'],
    colTypes,
  );
  const d2 = mod.computeTableContentDigest(
    [{ noteText: '{"b":2,"a":1}', payloadJson: { a: 1, b: 2 } }],
    ['noteText', 'payloadJson'],
    colTypes,
  );
  const d3 = mod.computeTableContentDigest(
    [{ noteText: '{"a":1,"b":2}', payloadJson: { a: 1, b: 2 } }],
    ['noteText', 'payloadJson'],
    colTypes,
  );
  assert.equal(d1, d2, 'JSONB key reordering must produce identical digest');
  assert.notEqual(d1, d3, 'TEXT column with different raw string must NOT match as JSON');
});

test('9. MIGRATION_TABLE_ORDER satisfies all foreign-key dependencies in schema.prisma', async () => {
  const fs = await import('node:fs');
  const schemaPath = path.resolve(__dirname, '..', '..', 'prisma', 'schema.prisma');
  const schemaText = fs.readFileSync(schemaPath, 'utf8');

  const scriptPath = path.resolve(__dirname, '..', '..', 'scripts', 'migrate-mysql-to-pg.mjs');
  const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
  const mod = await dynamicImport(pathToFileURL(scriptPath).href);

  const indexMap = new Map<string, number>(
    mod.MIGRATION_TABLE_ORDER.map((t: string, idx: number) => [t, idx]),
  );

  // Parse each model block and check every @relation(fields: ...) parent model appears earlier
  const modelBlocks = schemaText.split(/^model\s+/m).slice(1);
  for (const block of modelBlocks) {
    const modelName = block.match(/^(\w+)\s+\{/)?.[1];
    if (!modelName) continue;
    const body = block.split(/\n\}/)[0];
    for (const line of body.split('\n')) {
      if (!line.includes('@relation(') || !line.includes('fields:')) continue;
      const parentType = line.trim().split(/\s+/)[1]?.replace(/[?\[\]]/g, '');
      if (!parentType || parentType === modelName) continue; // ignore self-relations
      const parentIdx = indexMap.get(parentType);
      const childIdx = indexMap.get(modelName);
      assert.ok(parentIdx !== undefined, `Missing parent model ${parentType} in MIGRATION_TABLE_ORDER`);
      assert.ok(childIdx !== undefined, `Missing child model ${modelName} in MIGRATION_TABLE_ORDER`);
      assert.ok(
        parentIdx < childIdx,
        `Topological order violation: parent ${parentType} (${parentIdx}) must precede child ${modelName} (${childIdx})`,
      );
    }
  }
});

test('10. Advisory-locked CI triggers serialize concurrent READ COMMITTED transactions', async () => {
  const s = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const [r1, r2] = await Promise.allSettled([
    prisma.$transaction(
      async (tx) =>
        tx.user.create({
          data: {
            username: `AdvLock_${s}`,
            fullName: 'Adv A',
            passwordHash: 'hash',
            isActive: true,
          },
        }),
      { isolationLevel: 'ReadCommitted' },
    ),
    prisma.$transaction(
      async (tx) =>
        tx.user.create({
          data: {
            username: `advlock_${s}`,
            fullName: 'Adv B',
            passwordHash: 'hash',
            isActive: true,
          },
        }),
      { isolationLevel: 'ReadCommitted' },
    ),
  ]);
  assert.equal([r1, r2].filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal([r1, r2].filter((r) => r.status === 'rejected').length, 1);

  // Non-ReadCommitted isolation levels (e.g. RepeatableRead) must be rejected explicitly, never silently bypass
  await assert.rejects(
    () =>
      prisma.$transaction(
        async (tx) =>
          tx.user.create({
            data: {
              username: `AdvRR_${s}`,
              fullName: 'Adv RR',
              passwordHash: 'hash',
              isActive: true,
            },
          }),
        { isolationLevel: 'RepeatableRead' },
      ),
    /READ COMMITTED/i,
  );
});
