import { test, after, before } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient, SchoolRole } from '@prisma/client';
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

before(async () => {
  await prisma.$connect();

  const suffix = `preset_${Date.now()}`;
  const pwdHash = await bcrypt.hash('TestPass123!', 10);

  const school = await prisma.school.create({
    data: { name: `Preset School ${suffix}`, slug: `preset-${suffix}`, code: `PR${suffix.slice(-4)}` },
  });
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
  await app?.close();
  await prisma.$disconnect();
});

test('1. Concurrent createDefinition and applyPreset with overlapping key succeeds without P2002/25P02', async () => {
  // services_uniform preset contains key "bus_route"
  const [createRes, presetRes] = await Promise.all([
    http('POST', '/api/custom-fields', adminToken, schoolId, {
      entityType: 'STUDENT',
      key: 'bus_route',
      labelAr: 'مسار الحافلة المخصص',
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
  const busRouteCount = defs.filter((d) => d.key === 'bus_route').length;
  assert.equal(busRouteCount, 1);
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
  const s = Date.now();
  const rbSchool = await prisma.school.create({
    data: { name: `RB Preset ${s}`, slug: `rb-preset-${s}`, code: `RB${String(s).slice(-4)}` },
  });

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
