import { test, after, before } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/school_saas_test?schema=public';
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

test('4. AuditLogController enforces audit_logs.view permission (403 without, 200 with delegated role)', async () => {
  const pwdHash = await bcrypt.hash('TestPass123!', 10);
  const s = Date.now();
  const teacherUser = await prisma.user.create({
    data: { username: `audit_teacher_${s}`, fullName: 'Teacher', passwordHash: pwdHash, mustChangePassword: false, isActive: true },
  });
  await prisma.schoolMembership.create({
    data: { userId: teacherUser.id, schoolId, isActive: true, roles: { create: { role: SchoolRole.TEACHER } } },
  });

  const viewerUser = await prisma.user.create({
    data: { username: `audit_viewer_${s}`, fullName: 'Viewer', passwordHash: pwdHash, mustChangePassword: false, isActive: true },
  });
  const viewerMembership = await prisma.schoolMembership.create({
    data: { userId: viewerUser.id, schoolId, isActive: true, roles: { create: { role: SchoolRole.TEACHER } } },
  });
  const viewerRole = await prisma.customRole.create({
    data: { schoolId, nameAr: 'قارئ التدقيق', nameEn: 'Audit Viewer', permissions: ['audit_logs.view'], isActive: true },
  });
  await prisma.schoolMembershipCustomRole.create({
    data: { membershipId: viewerMembership.id, customRoleId: viewerRole.id },
  });

  const tLogin = await http('POST', '/api/auth/login', undefined, undefined, { username: `audit_teacher_${s}`, password: 'TestPass123!' });
  const vLogin = await http('POST', '/api/auth/login', undefined, undefined, { username: `audit_viewer_${s}`, password: 'TestPass123!' });
  assert.equal(tLogin.status, 201);
  assert.equal(vLogin.status, 201);

  const denied = await http('GET', '/api/audit-logs', tLogin.body.accessToken, schoolId);
  assert.equal(denied.status, 403);

  const allowed = await http('GET', '/api/audit-logs?limit=5', vLogin.body.accessToken, schoolId);
  assert.equal(allowed.status, 200);
  assert.ok(Array.isArray(allowed.body));
});

test('5. GET /roles is read-only; POST /roles/initialize-defaults is authorized, idempotent, and transactional', async () => {
  const s = Date.now();
  const freshSchool = await prisma.school.create({
    data: { name: `Fresh Init ${s}`, slug: `fresh-init-${s}`, code: `FI${String(s).slice(-4)}` },
  });
  await prisma.schoolMembership.create({
    data: { userId: adminUserId, schoolId: freshSchool.id, isActive: true, roles: { create: { role: SchoolRole.SCHOOL_ADMIN } } },
  });

  // GET /api/roles on fresh school must be read-only (0 roles, 0 audit logs)
  const getRes = await http('GET', '/api/roles', adminToken, freshSchool.id);
  assert.equal(getRes.status, 200);
  assert.deepEqual(getRes.body, []);
  assert.equal(await prisma.customRole.count({ where: { schoolId: freshSchool.id } }), 0);
  assert.equal(await prisma.auditLog.count({ where: { schoolId: freshSchool.id } }), 0);

  const customRolesService = app.get(CustomRolesService);
  const auditLogService = app.get(AuditLogService);
  const actor = { actorUserId: adminUserId, ipAddress: '127.0.0.1', userAgent: 'test' };

  // Rollback when AuditLog write fails during initializeDefaultRoles
  const originalLog = auditLogService.log.bind(auditLogService);
  auditLogService.log = async () => {
    throw new Error('Simulated init audit failure');
  };
  try {
    await assert.rejects(
      () => customRolesService.initializeDefaultRoles(freshSchool.id, actor),
      /Simulated init audit failure/,
    );
  } finally {
    auditLogService.log = originalLog;
  }
  assert.equal(await prisma.customRole.count({ where: { schoolId: freshSchool.id } }), 0);

  // Explicit POST /api/roles/initialize-defaults initializes defaults + 1 AuditLog
  const initRes = await http('POST', '/api/roles/initialize-defaults', adminToken, freshSchool.id);
  assert.equal(initRes.status, 201);
  assert.equal(initRes.body.initialized, true);
  assert.ok(initRes.body.count > 0);

  // Second call is idempotent (no duplicate roles or duplicate audit entries)
  const secondRes = await http('POST', '/api/roles/initialize-defaults', adminToken, freshSchool.id);
  assert.equal(secondRes.status, 201);
  assert.equal(secondRes.body.initialized, false);

  const initLogs = await prisma.auditLog.findMany({
    where: { schoolId: freshSchool.id, action: 'DEFAULT_ROLES_INITIALIZED' },
  });
  assert.equal(initLogs.length, 1);
  assert.equal(initLogs[0].actorUserId, adminUserId);
  assert.equal((initLogs[0].metadata as any).before, null);
  assert.equal((initLogs[0].metadata as any).after.length, initRes.body.count);
});

test('6. Complete before/after snapshots, Date serialization, and required actor attribution', async () => {
  const customFieldsService = app.get(CustomFieldsService);
  const customRolesService = app.get(CustomRolesService);
  const auditLogService = app.get(AuditLogService);
  const actor = { actorUserId: adminUserId, ipAddress: '127.0.0.1', userAgent: 'test' };

  // Date serialization check
  const now = new Date('2026-12-14T00:00:00.000Z');
  let capturedDate: any = null;
  const mockAudit = new AuditLogService({
    auditLog: {
      create: async (args: any) => {
        capturedDate = args.data;
        return capturedDate;
      },
    },
  } as any);
  await mockAudit.log({
    schoolId: 's1',
    actorUserId: 'u1',
    action: 'DATE_CHECK',
    entityType: 'CustomFieldDefinition',
    metadata: { before: { updatedAt: now }, after: { updatedAt: now } },
  });
  assert.equal(capturedDate.metadata.before.updatedAt, '2026-12-14T00:00:00.000Z');

  // Missing actor attribution rejected
  await assert.rejects(
    () => customFieldsService.createDefinition(schoolId, { entityType: 'STUDENT', labelAr: 'x', fieldType: 'TEXT' }),
    /Audit actor context is required/,
  );
  await assert.rejects(
    () => customRolesService.createRole(schoolId, { nameAr: 'x', nameEn: 'x', permissions: [] }),
    /Audit actor context is required/,
  );

  // Reorder records both before and after
  const f1 = await customFieldsService.createDefinition(
    schoolId,
    { entityType: 'STUDENT', labelAr: 'ترتيب 1', labelEn: 'Order 1', fieldType: 'TEXT' },
    actor,
  );
  const f2 = await customFieldsService.createDefinition(
    schoolId,
    { entityType: 'STUDENT', labelAr: 'ترتيب 2', labelEn: 'Order 2', fieldType: 'TEXT' },
    actor,
  );
  const allDefs = await prisma.customFieldDefinition.findMany({
    where: { schoolId, entityType: 'STUDENT' },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  const ids = allDefs.map((d) => d.id).reverse();
  await customFieldsService.reorderDefinitions(schoolId, { entityType: 'STUDENT', orderedIds: ids }, actor);
  const reorderLog = await prisma.auditLog.findFirst({
    where: { schoolId, action: 'CUSTOM_FIELDS_REORDERED' },
    orderBy: { createdAt: 'desc' },
  });
  assert.ok(Array.isArray((reorderLog?.metadata as any).before));
  assert.ok(Array.isArray((reorderLog?.metadata as any).after));
  assert.ok(f1.id && f2.id && auditLogService);
});

test('7. migrateLegacyOptionsForSchool is atomic and rolls back options conversion when AuditLog fails', async () => {
  const s = Date.now();
  const migSchool = await prisma.school.create({
    data: { name: `Mig School ${s}`, slug: `mig-${s}`, code: `MG${String(s).slice(-4)}` },
  });
  const def = await prisma.customFieldDefinition.create({
    data: {
      schoolId: migSchool.id,
      entityType: 'STUDENT',
      key: `legacy_sel_${s}`,
      labelAr: 'خيارات قديمة',
      fieldType: 'SELECT',
      optionsJson: ['قديم 1', 'قديم 2'],
      sortOrder: 0,
    },
  });

  const customFieldsService = app.get(CustomFieldsService);
  const auditLogService = app.get(AuditLogService);
  const actor = { actorUserId: adminUserId, ipAddress: '127.0.0.1', userAgent: 'test' };

  const originalLog = auditLogService.log.bind(auditLogService);
  auditLogService.log = async () => {
    throw new Error('Simulated migration audit failure');
  };
  try {
    await assert.rejects(
      () => customFieldsService.migrateLegacyOptionsForSchool(migSchool.id, actor),
      /Simulated migration audit failure/,
    );
  } finally {
    auditLogService.log = originalLog;
  }

  const defAfter = await prisma.customFieldDefinition.findUnique({ where: { id: def.id } });
  assert.deepEqual(defAfter?.optionsJson, ['قديم 1', 'قديم 2']);
});

test('8. Concurrent config updates record consistent sequential before/after snapshots', async () => {
  const s = Date.now();
  const concSchool = await prisma.school.create({
    data: { name: `Conc School ${s}`, slug: `conc-${s}`, code: `CN${String(s).slice(-4)}` },
  });
  await prisma.schoolMembership.create({
    data: { userId: adminUserId, schoolId: concSchool.id, isActive: true, roles: { create: { role: SchoolRole.SCHOOL_ADMIN } } },
  });

  // Initial reservationFeeAmount = 30
  const initRes = await http('PUT', '/api/school-admin/enrollment-config', adminToken, concSchool.id, {
    enableReservationFee: true,
    reservationFeeAmount: 30,
  });
  assert.equal(initRes.status, 200);

  // Two concurrent updates: 41 and 42
  const [r1, r2] = await Promise.all([
    http('PUT', '/api/school-admin/enrollment-config', adminToken, concSchool.id, { reservationFeeAmount: 41 }),
    http('PUT', '/api/school-admin/enrollment-config', adminToken, concSchool.id, { reservationFeeAmount: 42 }),
  ]);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);

  const logs = await prisma.auditLog.findMany({
    where: { schoolId: concSchool.id, action: 'ENROLLMENT_CONFIG_UPDATED' },
  });
  assert.equal(logs.length, 3);
  const concurrentLogs = logs.filter((l) => (l.metadata as any).before.reservationFeeAmount !== 0);
  assert.equal(concurrentLogs.length, 2);

  const first = concurrentLogs.find((l) => (l.metadata as any).before.reservationFeeAmount === 30);
  assert.ok(first, 'One concurrent update must observe before=30');
  const firstAfter = (first!.metadata as any).after.reservationFeeAmount;

  const second = concurrentLogs.find((l) => l.id !== first!.id)!;
  const secondBefore = (second.metadata as any).before.reservationFeeAmount;
  const secondAfter = (second.metadata as any).after.reservationFeeAmount;

  assert.equal(secondBefore, firstAfter, 'Second concurrent update must observe first committed after');
  assert.deepEqual(new Set([firstAfter, secondAfter]), new Set([41, 42]));
});

test('9. Redaction masks exact key pass while preserving reservationFeeAmount and passingScore', async () => {
  const enrRes = await http('PUT', '/api/school-admin/enrollment-config', adminToken, schoolId, {
    enableReservationFee: true,
    reservationFeeAmount: 123,
  });
  assert.equal(enrRes.status, 200);

  const enrLog = await prisma.auditLog.findFirst({
    where: { schoolId, action: 'ENROLLMENT_CONFIG_UPDATED' },
    orderBy: { createdAt: 'desc' },
  });
  assert.equal((enrLog?.metadata as any).after.enableReservationFee, true);
  assert.equal((enrLog?.metadata as any).after.reservationFeeAmount, 123);

  let captured: any = null;
  const mockAudit = new AuditLogService({
    auditLog: {
      create: async (args: any) => {
        captured = args.data;
        return captured;
      },
    },
  } as any);
  await mockAudit.log({
    schoolId: 's1',
    actorUserId: 'u1',
    action: 'REDACTION_PASS_CHECK',
    entityType: 'School',
    metadata: {
      before: { pass: 'old-secret', PASS: 'OLD-SECRET', passingScore: 50, reservationFeeAmount: 100 },
      after: { pass: 'new-secret', PASS: 'NEW-SECRET', passingScore: 60, reservationFeeAmount: 123 },
    },
  });
  assert.equal(captured.metadata.before.pass, '[REDACTED]');
  assert.equal(captured.metadata.before.PASS, '[REDACTED]');
  assert.equal(captured.metadata.before.passingScore, 50);
  assert.equal(captured.metadata.before.reservationFeeAmount, 100);
  assert.equal(captured.metadata.after.pass, '[REDACTED]');
  assert.equal(captured.metadata.after.PASS, '[REDACTED]');
  assert.equal(captured.metadata.after.passingScore, 60);
  assert.equal(captured.metadata.after.reservationFeeAmount, 123);
});

test('10. Concurrent POST /roles/initialize-defaults is concurrency-safe, authorized, and idempotent', async () => {
  const s = Date.now();
  const concInitSchool = await prisma.school.create({
    data: { name: `Conc Init ${s}`, slug: `conc-init-${s}`, code: `CI${String(s).slice(-4)}` },
  });
  await prisma.schoolMembership.create({
    data: { userId: adminUserId, schoolId: concInitSchool.id, isActive: true, roles: { create: { role: SchoolRole.SCHOOL_ADMIN } } },
  });

  // Unauthorized TEACHER cannot initialize defaults (403)
  const pwdHash = await bcrypt.hash('TestPass123!', 10);
  const teacher = await prisma.user.create({
    data: { username: `init_t_${s}`, fullName: 'T', passwordHash: pwdHash, mustChangePassword: false, isActive: true },
  });
  await prisma.schoolMembership.create({
    data: { userId: teacher.id, schoolId: concInitSchool.id, isActive: true, roles: { create: { role: SchoolRole.TEACHER } } },
  });
  const tLogin = await http('POST', '/api/auth/login', undefined, undefined, { username: `init_t_${s}`, password: 'TestPass123!' });
  const deniedInit = await http('POST', '/api/roles/initialize-defaults', tLogin.body.accessToken, concInitSchool.id);
  assert.equal(deniedInit.status, 403);

  // Two simultaneous authorized requests -> both 201, no 500, no duplicate roles, 1 audit log
  const [res1, res2] = await Promise.all([
    http('POST', '/api/roles/initialize-defaults', adminToken, concInitSchool.id),
    http('POST', '/api/roles/initialize-defaults', adminToken, concInitSchool.id),
  ]);
  assert.equal(res1.status, 201);
  assert.equal(res2.status, 201);
  assert.deepEqual(new Set([res1.body.initialized, res2.body.initialized]), new Set([true, false]));

  const createdCount = await prisma.customRole.count({ where: { schoolId: concInitSchool.id } });
  assert.equal(createdCount, res1.body.count);
  assert.equal(res2.body.count, createdCount);

  const auditCount = await prisma.auditLog.count({
    where: { schoolId: concInitSchool.id, action: 'DEFAULT_ROLES_INITIALIZED' },
  });
  assert.equal(auditCount, 1);
});
