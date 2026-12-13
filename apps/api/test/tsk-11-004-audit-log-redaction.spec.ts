import { test, after, before } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'mysql://root@localhost:3306/school_saas_test';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'isolated-test-jwt-secret-key';

import { AppModule } from '../src/app.module';
import { AuditLogService } from '../src/core/audit-log/audit-log.service';
import { CustomFieldsService } from '../src/core/custom-fields/custom-fields.service';
import { CustomRolesService } from '../src/core/roles/custom-roles.service';
import { SchoolAdminService } from '../src/core/school-admin/school-admin.service';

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

  const suffix = `t11004_${Date.now()}`;
  const pwdHash = await bcrypt.hash('TestPass123!', 10);

  const school = await prisma.school.create({
    data: { name: `Audit School ${suffix}`, slug: `audit-${suffix}`, code: `AU${suffix.slice(-4)}` },
  });
  schoolId = school.id;

  await prisma.moduleDefinition.upsert({
    where: { key: 'HOMEWORK' },
    update: {},
    create: { key: 'HOMEWORK', nameAr: 'الواجبات', nameEn: 'Homework', monthlyPrice: 0 },
  });
  await prisma.schoolModule.create({
    data: { schoolId, moduleKey: 'HOMEWORK', isActive: true },
  });

  const user = await prisma.user.create({
    data: {
      username: `audit_admin_${suffix}`,
      fullName: 'Audit Admin',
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
    username: `audit_admin_${suffix}`,
    password: 'TestPass123!',
  });
  assert.equal(loginRes.status, 201);
  adminToken = loginRes.body.accessToken;
});

after(async () => {
  await app?.close();
  await prisma.$disconnect();
});

test('1. AuditLogService: recursively redacts nested secrets, apiKeys, and sensitive dynamic fields in before/after', async () => {
  let captured: any = null;
  const mockPrisma = {
    auditLog: {
      create: async (args: any) => {
        captured = args.data;
        return captured;
      },
    },
  } as any;
  const audit = new AuditLogService(mockPrisma);

  await audit.log({
    schoolId: 's1',
    actorUserId: 'u1',
    action: 'POLICY_UPDATED',
    entityType: 'School',
    entityId: 's1',
    sensitiveKeys: ['secretDynamicField'],
    metadata: {
      before: {
        mode: 'STRICT',
        integration: {
          apiKey: 'ak_old_123',
          nested: [{ webhookSecret: 'whsec_old', label: 'Primary' }],
        },
        dynamicFields: [
          { key: 'gov_code', sensitive: true, value: 'GOV-999' },
          { key: 'grade_level', sensitive: false, value: '10' },
        ],
        secretDynamicField: 'top-secret-val',
      },
      after: {
        mode: 'FLEX',
        integration: {
          apiKey: 'ak_new_456',
          token: 'tok_new_789',
          nested: [{ password: 'pw_new', label: 'Secondary' }],
        },
        dynamicFields: [
          { key: 'gov_code', isSensitive: true, defaultValue: 'GOV-000' },
        ],
        secretDynamicField: 'new-secret-val',
      },
    },
  });

  assert.equal(captured.metadata.before.mode, 'STRICT');
  assert.equal(captured.metadata.before.integration.apiKey, '[REDACTED]');
  assert.equal(captured.metadata.before.integration.nested[0].webhookSecret, '[REDACTED]');
  assert.equal(captured.metadata.before.integration.nested[0].label, 'Primary');
  assert.equal(captured.metadata.before.dynamicFields[0].value, '[REDACTED]');
  assert.equal(captured.metadata.before.dynamicFields[1].value, '10');
  assert.equal(captured.metadata.before.secretDynamicField, '[REDACTED]');

  assert.equal(captured.metadata.after.mode, 'FLEX');
  assert.equal(captured.metadata.after.integration.apiKey, '[REDACTED]');
  assert.equal(captured.metadata.after.integration.token, '[REDACTED]');
  assert.equal(captured.metadata.after.integration.nested[0].password, '[REDACTED]');
  assert.equal(captured.metadata.after.dynamicFields[0].defaultValue, '[REDACTED]');
  assert.equal(captured.metadata.after.secretDynamicField, '[REDACTED]');
});

test('2. AuditLog records before/after on CustomField, CustomRole, and School policy/config mutations', async () => {
  // CustomField create & update
  const cfCreate = await http('POST', '/api/custom-fields', adminToken, schoolId, {
    entityType: 'STUDENT',
    labelAr: 'حقل تدقيق أولي',
    fieldType: 'TEXT',
  });
  assert.equal(cfCreate.status, 201);
  const fieldId = cfCreate.body.id;

  const cfUpdate = await http('PATCH', `/api/custom-fields/${fieldId}`, adminToken, schoolId, {
    labelAr: 'حقل تدقيق محدث',
  });
  assert.equal(cfUpdate.status, 200);

  const cfLogs = await prisma.auditLog.findMany({
    where: { schoolId, entityType: 'CustomFieldDefinition', entityId: fieldId },
    orderBy: { createdAt: 'asc' },
  });
  assert.equal(cfLogs.length, 2);
  assert.equal(cfLogs[0].action, 'CUSTOM_FIELD_CREATED');
  assert.equal((cfLogs[0].metadata as any).before, null);
  assert.equal((cfLogs[0].metadata as any).after.labelAr, 'حقل تدقيق أولي');
  assert.equal(cfLogs[1].action, 'CUSTOM_FIELD_UPDATED');
  assert.equal((cfLogs[1].metadata as any).before.labelAr, 'حقل تدقيق أولي');
  assert.equal((cfLogs[1].metadata as any).after.labelAr, 'حقل تدقيق محدث');

  // CustomRole create, update, delete
  const roleCreate = await http('POST', '/api/roles', adminToken, schoolId, {
    nameAr: 'دور تدقيق',
    nameEn: 'Audit Role',
    permissions: ['students.view'],
  });
  assert.equal(roleCreate.status, 201);
  const roleId = roleCreate.body.id;

  const roleUpdate = await http('PATCH', `/api/roles/${roleId}`, adminToken, schoolId, {
    nameAr: 'دور تدقيق محدث',
    permissions: ['students.view', 'students.manage'],
  });
  assert.equal(roleUpdate.status, 200);

  const roleDelete = await http('DELETE', `/api/roles/${roleId}`, adminToken, schoolId);
  assert.equal(roleDelete.status, 200);

  const roleLogs = await prisma.auditLog.findMany({
    where: { schoolId, entityType: 'CustomRole', entityId: roleId },
    orderBy: { createdAt: 'asc' },
  });
  assert.equal(roleLogs.length, 3);
  assert.equal(roleLogs[0].action, 'CUSTOM_ROLE_CREATED');
  assert.equal((roleLogs[0].metadata as any).before, null);
  assert.equal((roleLogs[1].metadata as any).before.nameAr, 'دور تدقيق');
  assert.equal((roleLogs[1].metadata as any).after.nameAr, 'دور تدقيق محدث');
  assert.equal(roleLogs[2].action, 'CUSTOM_ROLE_DELETED');
  assert.equal((roleLogs[2].metadata as any).after, null);

  // School configs: enrollmentConfig, studentPolicyConfig, gradingConfig
  const enrRes = await http('PUT', '/api/school-admin/enrollment-config', adminToken, schoolId, {
    enableReservationFee: true,
  });
  assert.equal(enrRes.status, 200);

  const polRes = await http('PUT', '/api/school-admin/student-policy', adminToken, schoolId, {
    enableGenderTrack: true,
  });
  assert.equal(polRes.status, 200);

  const grdRes = await http('PUT', '/api/homework/grading-config', adminToken, schoolId, {
    passingScore: 50,
  });
  assert.equal(grdRes.status, 200);

  const schoolLogs = await prisma.auditLog.findMany({
    where: { schoolId, entityType: 'School', entityId: schoolId },
    orderBy: { createdAt: 'asc' },
  });
  const actions = schoolLogs.map((l) => l.action);
  assert.ok(actions.includes('ENROLLMENT_CONFIG_UPDATED'));
  assert.ok(actions.includes('STUDENT_POLICY_UPDATED'));
  assert.ok(actions.includes('GRADING_CONFIG_UPDATED'));
  for (const l of schoolLogs) {
    assert.ok((l.metadata as any).before !== undefined);
    assert.ok((l.metadata as any).after !== undefined);
  }
});

test('3. Transaction rollback: mutation is rolled back if AuditLog write fails', async () => {
  const customFieldsService = app.get(CustomFieldsService);
  const customRolesService = app.get(CustomRolesService);
  const schoolAdminService = app.get(SchoolAdminService);
  const auditLogService = app.get(AuditLogService);

  const actor = { actorUserId: adminUserId, ipAddress: '127.0.0.1', userAgent: 'test' };

  const field = await customFieldsService.createDefinition(
    schoolId,
    { entityType: 'STUDENT', labelAr: 'قبل الفشل', fieldType: 'TEXT' },
    actor,
  );
  const role = await customRolesService.createRole(
    schoolId,
    { nameAr: 'دور قبل الفشل', nameEn: 'Role Before Fail', permissions: ['students.view'] },
    actor,
  );
  const beforePolicy = await schoolAdminService.getStudentPolicy(schoolId);

  const originalLog = auditLogService.log.bind(auditLogService);
  auditLogService.log = async () => {
    throw new Error('Simulated AuditLog DB failure');
  };

  try {
    await assert.rejects(
      () => customFieldsService.updateDefinition(schoolId, field.id, { labelAr: 'يجب التراجع' }, actor),
      /Simulated AuditLog DB failure/,
    );
    await assert.rejects(
      () => customRolesService.updateRole(schoolId, role.id, { nameAr: 'يجب التراجع' }, actor),
      /Simulated AuditLog DB failure/,
    );
    await assert.rejects(
      () =>
        schoolAdminService.updateStudentPolicy(
          schoolId,
          { enableGenderTrack: !beforePolicy.config.enableGenderTrack },
          actor,
        ),
      /Simulated AuditLog DB failure/,
    );
  } finally {
    auditLogService.log = originalLog;
  }

  const fieldAfter = await prisma.customFieldDefinition.findUnique({ where: { id: field.id } });
  const roleAfter = await prisma.customRole.findUnique({ where: { id: role.id } });
  const policyAfter = await schoolAdminService.getStudentPolicy(schoolId);

  assert.equal(fieldAfter?.labelAr, 'قبل الفشل');
  assert.equal(roleAfter?.nameAr, 'دور قبل الفشل');
  assert.equal(policyAfter.config.enableGenderTrack, beforePolicy.config.enableGenderTrack);
});
