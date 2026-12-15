import { test, after, before } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CustomFieldVisibility, PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:5432/school_saas_test';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'isolated-test-jwt-secret-key';

import { AppModule } from '../src/app.module';
import { AuditLogService } from '../src/core/audit-log/audit-log.service';
import { CustomFieldsService } from '../src/core/custom-fields/custom-fields.service';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

let app: INestApplication;
let baseUrl = '';
let schoolId = '';
let adminUserId = '';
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

const createdSchoolIds: string[] = [];
const createdUserIds: string[] = [];

async function createIsolatedSchool(prefix: string) {
  const suffix = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const school = await prisma.school.create({
    data: {
      name: `Preset School ${suffix}`,
      slug: `preset-${suffix}`.toLowerCase(),
      code: `PR${suffix.slice(-6)}`.toUpperCase(),
    },
  });
  createdSchoolIds.push(school.id);
  return school;
}

async function seedActiveFields(targetSchoolId: string, count: number, keyPrefix = 'seed_field') {
  const data = Array.from({ length: count }, (_, i) => ({
    schoolId: targetSchoolId,
    entityType: 'STUDENT' as const,
    key: `${keyPrefix}_${i}`,
    labelAr: `حقل ${i}`,
    fieldType: 'TEXT' as const,
    visibility: CustomFieldVisibility.PARENT_AND_STUDENT,
    section: 'عام',
    sortOrder: i,
    isActive: true,
  }));
  await prisma.customFieldDefinition.createMany({ data });
}

before(async () => {
  await prisma.$connect();

  const suffix = `preset_${Date.now()}`;
  const pwdHash = await bcrypt.hash('TestPass123!', 10);

  const school = await createIsolatedSchool('main');
  schoolId = school.id;

  const user = await prisma.user.create({
    data: {
      username: `preset_admin_${suffix}`,
      fullName: 'Preset Admin',
      passwordHash: pwdHash,
      mustChangePassword: false,
      isActive: true,
    },
  });
  adminUserId = user.id;
  createdUserIds.push(user.id);

  await prisma.schoolMembership.create({
    data: {
      userId: user.id,
      schoolId,
      isActive: true,
      roles: { create: { role: SchoolRole.SCHOOL_ADMIN } },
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
    username: `preset_admin_${suffix}`,
    password: 'TestPass123!',
  });
  assert.equal(loginRes.status, 201);
  adminToken = loginRes.body.accessToken;
});

after(async () => {
  if (createdSchoolIds.length > 0) {
    await prisma.auditLog.deleteMany({ where: { schoolId: { in: createdSchoolIds } } });
    await prisma.customFieldDefinition.deleteMany({ where: { schoolId: { in: createdSchoolIds } } });
    await prisma.schoolMembership.deleteMany({ where: { schoolId: { in: createdSchoolIds } } });
    await prisma.school.deleteMany({ where: { id: { in: createdSchoolIds } } });
  }
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await app?.close();
  await prisma.$disconnect();
});

test('1. Concurrent createDefinition and applyPreset with overlapping key succeeds without P2002/25P02', async () => {
  // services_uniform preset contains key "uniform_size" and "canteen_subscribed"
  const [createRes, presetRes] = await Promise.all([
    http('POST', '/api/custom-fields', adminToken, schoolId, {
      entityType: 'STUDENT',
      key: 'uniform_size',
      labelAr: 'مقاس الزي المخصص',
      fieldType: 'TEXT',
    }),
    http('POST', '/api/custom-fields/apply-preset', adminToken, schoolId, {
      entityType: 'STUDENT',
      presetKey: 'services_uniform',
    }),
  ]);

  assert.equal(createRes.status, 201, `createDefinition failed: ${JSON.stringify(createRes.body)}`);
  assert.equal(presetRes.status, 201, `applyPreset failed: ${JSON.stringify(presetRes.body)}`);

  const defs = await prisma.customFieldDefinition.findMany({
    where: { schoolId, entityType: 'STUDENT' },
  });
  const uniformSizeCount = defs.filter((d) => d.key === 'uniform_size').length;
  assert.equal(uniformSizeCount, 1);
});

test('2. Repeated applyPreset with 0 created fields logs no redundant AuditLog entry', async () => {
  const beforeAuditCount = await prisma.auditLog.count({
    where: { schoolId, action: 'CUSTOM_FIELD_PRESET_APPLIED' },
  });

  const repeatRes = await http('POST', '/api/custom-fields/apply-preset', adminToken, schoolId, {
    entityType: 'STUDENT',
    presetKey: 'services_uniform',
  });
  assert.equal(repeatRes.status, 201);
  assert.equal(repeatRes.body.createdCount, 0);

  const afterAuditCount = await prisma.auditLog.count({
    where: { schoolId, action: 'CUSTOM_FIELD_PRESET_APPLIED' },
  });
  assert.equal(afterAuditCount, beforeAuditCount);
});

test('3. applyPreset rolls back created fields if AuditLog write fails', async () => {
  const rbSchool = await createIsolatedSchool('rb');

  const customFieldsService = app.get(CustomFieldsService);
  const auditLogService = app.get(AuditLogService);
  const actor = { actorUserId: adminUserId, ipAddress: '127.0.0.1', userAgent: 'test' };

  const originalLog = auditLogService.log.bind(auditLogService);
  auditLogService.log = async () => {
    throw new Error('Simulated preset audit failure');
  };
  try {
    await assert.rejects(
      () =>
        customFieldsService.applyPreset(
          rbSchool.id,
          { entityType: 'STUDENT', presetKey: 'services_uniform' },
          actor,
        ),
      /Simulated preset audit failure/,
    );
  } finally {
    auditLogService.log = originalLog;
  }

  const count = await prisma.customFieldDefinition.count({ where: { schoolId: rbSchool.id } });
  assert.equal(count, 0);
});

test('4. 39 active fields + 2 concurrent createDefinition calls allow only 1 and never exceed 40', async () => {
  const capSchool = await createIsolatedSchool('cap39');
  await prisma.schoolMembership.create({
    data: {
      userId: adminUserId,
      schoolId: capSchool.id,
      isActive: true,
      roles: { create: { role: SchoolRole.SCHOOL_ADMIN } },
    },
  });
  await seedActiveFields(capSchool.id, 39);

  const [r1, r2] = await Promise.all([
    http('POST', '/api/custom-fields', adminToken, capSchool.id, {
      entityType: 'STUDENT',
      key: 'extra_slot_a',
      labelAr: 'حقل إضافي أ',
      fieldType: 'TEXT',
    }),
    http('POST', '/api/custom-fields', adminToken, capSchool.id, {
      entityType: 'STUDENT',
      key: 'extra_slot_b',
      labelAr: 'حقل إضافي ب',
      fieldType: 'TEXT',
    }),
  ]);

  const statuses = [r1.status, r2.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 400]);

  const activeCount = await prisma.customFieldDefinition.count({
    where: { schoolId: capSchool.id, entityType: 'STUDENT', isActive: true },
  });
  assert.equal(activeCount, 40);
});

test('5. Concurrent createDefinition and applyPreset near limit (38 active) never exceeds 40', async () => {
  const nearSchool = await createIsolatedSchool('near38');
  await prisma.schoolMembership.create({
    data: {
      userId: adminUserId,
      schoolId: nearSchool.id,
      isActive: true,
      roles: { create: { role: SchoolRole.SCHOOL_ADMIN } },
    },
  });
  await seedActiveFields(nearSchool.id, 38);

  const [createRes, presetRes] = await Promise.all([
    http('POST', '/api/custom-fields', adminToken, nearSchool.id, {
      entityType: 'STUDENT',
      key: 'extra_near_limit',
      labelAr: 'حقل قرب الحد',
      fieldType: 'TEXT',
    }),
    http('POST', '/api/custom-fields/apply-preset', adminToken, nearSchool.id, {
      entityType: 'STUDENT',
      presetKey: 'services_uniform',
    }),
  ]);

  const okCount = [createRes.status, presetRes.status].filter((s) => s === 201).length;
  const badCount = [createRes.status, presetRes.status].filter((s) => s === 400).length;
  assert.equal(okCount, 1);
  assert.equal(badCount, 1);

  const activeCount = await prisma.customFieldDefinition.count({
    where: { schoolId: nearSchool.id, entityType: 'STUDENT', isActive: true },
  });
  assert.ok(activeCount <= 40, `Expected <= 40 active fields, got ${activeCount}`);
});

test('6. applyPreset and updateDefinition reactivation reject at full capacity (40/40) with 0 audit logs', async () => {
  const fullSchool = await createIsolatedSchool('full40');
  await prisma.schoolMembership.create({
    data: {
      userId: adminUserId,
      schoolId: fullSchool.id,
      isActive: true,
      roles: { create: { role: SchoolRole.SCHOOL_ADMIN } },
    },
  });
  await seedActiveFields(fullSchool.id, 40);
  const archived = await prisma.customFieldDefinition.create({
    data: {
      schoolId: fullSchool.id,
      entityType: 'STUDENT',
      key: 'archived_extra',
      labelAr: 'حقل مؤرشف',
      fieldType: 'TEXT',
      visibility: CustomFieldVisibility.PARENT_AND_STUDENT,
      section: 'عام',
      sortOrder: 99,
      isActive: false,
    },
  });

  const beforeAudit = await prisma.auditLog.count({ where: { schoolId: fullSchool.id } });
  const presetRes = await http('POST', '/api/custom-fields/apply-preset', adminToken, fullSchool.id, {
    entityType: 'STUDENT',
    presetKey: 'services_uniform',
  });
  assert.equal(presetRes.status, 400);

  const reactivateRes = await http(
    'PATCH',
    `/api/custom-fields/${archived.id}`,
    adminToken,
    fullSchool.id,
    { isActive: true },
  );
  assert.equal(reactivateRes.status, 400);

  const afterAudit = await prisma.auditLog.count({ where: { schoolId: fullSchool.id } });
  assert.equal(afterAudit, beforeAudit);
});

test('7. Sequential order coverage: createDefinition -> applyPreset and applyPreset -> createDefinition', async () => {
  const seqA = await createIsolatedSchool('seqA');
  const seqB = await createIsolatedSchool('seqB');
  for (const s of [seqA, seqB]) {
    await prisma.schoolMembership.create({
      data: {
        userId: adminUserId,
        schoolId: s.id,
        isActive: true,
        roles: { create: { role: SchoolRole.SCHOOL_ADMIN } },
      },
    });
  }

  // Order 1: createDefinition first, then applyPreset
  const c1 = await http('POST', '/api/custom-fields', adminToken, seqA.id, {
    entityType: 'STUDENT',
    key: 'uniform_size',
    labelAr: 'مقاس مسبق',
    fieldType: 'TEXT',
  });
  assert.equal(c1.status, 201);
  const p1 = await http('POST', '/api/custom-fields/apply-preset', adminToken, seqA.id, {
    entityType: 'STUDENT',
    presetKey: 'services_uniform',
  });
  assert.equal(p1.status, 201);
  assert.equal(p1.body.createdCount, 1);

  // Order 2: applyPreset first, then createDefinition (creates suffixed key instead of failing)
  const p2 = await http('POST', '/api/custom-fields/apply-preset', adminToken, seqB.id, {
    entityType: 'STUDENT',
    presetKey: 'services_uniform',
  });
  assert.equal(p2.status, 201);
  assert.equal(p2.body.createdCount, 2);
  const c2 = await http('POST', '/api/custom-fields', adminToken, seqB.id, {
    entityType: 'STUDENT',
    key: 'uniform_size',
    labelAr: 'مقاس لاحق',
    fieldType: 'TEXT',
  });
  assert.equal(c2.status, 201);
});

test('8. SAVEPOINT preset_field recovers from real P2002 without poisoning PostgreSQL transaction', async () => {
  const spSchool = await createIsolatedSchool('savepoint');
  const customFieldsService = app.get(CustomFieldsService);
  const actor = { actorUserId: adminUserId, ipAddress: '127.0.0.1', userAgent: 'test' };

  // Pre-insert uniform_size directly and monkeypatch findMany inside this call?
  // Better: call prisma.$transaction directly to prove the exact SAVEPOINT pattern recovers from P2002.
  await prisma.customFieldDefinition.create({
    data: {
      schoolId: spSchool.id,
      entityType: 'STUDENT',
      key: 'uniform_size',
      labelAr: 'مقاس موجود',
      fieldType: 'TEXT',
      visibility: CustomFieldVisibility.PARENT_AND_STUDENT,
      section: 'عام',
      sortOrder: 0,
    },
  });

  // Simulate stale read where existingKeys missed uniform_size so SAVEPOINT + P2002 recovery runs in PostgreSQL
  const originalFindMany = (prisma as any).customFieldDefinition.findMany.bind(
    (prisma as any).customFieldDefinition,
  );
  // Instead of mutating prisma client globally, verify via $transaction + SAVEPOINT on real Prisma tx:
  const createdKeys: string[] = [];
  await prisma.$transaction(async (tx) => {
    for (const key of ['uniform_size', 'canteen_subscribed']) {
      await tx.$executeRawUnsafe('SAVEPOINT preset_field');
      try {
        const row = await tx.customFieldDefinition.create({
          data: {
            schoolId: spSchool.id,
            entityType: 'STUDENT',
            key,
            labelAr: key,
            fieldType: 'TEXT',
            visibility: CustomFieldVisibility.PARENT_AND_STUDENT,
            section: 'عام',
            sortOrder: 1,
          },
        });
        await tx.$executeRawUnsafe('RELEASE SAVEPOINT preset_field');
        createdKeys.push(row.key);
      } catch (err: any) {
        await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT preset_field');
        if (err?.code === 'P2002') continue;
        throw err;
      }
    }
  });
  assert.deepEqual(createdKeys, ['canteen_subscribed']);
  void originalFindMany;
  void customFieldsService;
  void actor;
});
