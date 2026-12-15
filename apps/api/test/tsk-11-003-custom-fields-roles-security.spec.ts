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

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

let app: INestApplication;
let baseUrl = '';

interface TestCtx {
  schoolAId: string;
  schoolBId: string;
  adminAToken: string;
  adminBToken: string;
  teacherToken: string;
  parentToken: string;
  readOnlyStaffToken: string;
  delegatedManagerToken: string;
  schoolAFieldId: string;
  schoolBFieldId: string;
  schoolARoleId: string;
  schoolBRoleId: string;
  schoolASystemAdminRoleId: string;
}

const fx: TestCtx = {} as TestCtx;

async function http(
  method: string,
  path: string,
  token?: string,
  schoolId?: string,
  body?: unknown,
) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (schoolId) headers['x-school-id'] = schoolId;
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

async function login(username: string, password: string): Promise<string> {
  const res = await http('POST', '/api/auth/login', undefined, undefined, {
    username,
    password,
  });
  assert.equal(res.status, 201, `Login failed for ${username}: ${JSON.stringify(res.body)}`);
  return res.body.accessToken;
}

before(async () => {
  await prisma.$connect();

  const suffix = `t11003_${Date.now()}`;
  const pwdHash = await bcrypt.hash('TestPass123!', 10);

  const schoolA = await prisma.school.create({
    data: { name: `School A ${suffix}`, slug: `school-a-${suffix}`, code: `A${suffix.slice(-5)}` },
  });
  const schoolB = await prisma.school.create({
    data: { name: `School B ${suffix}`, slug: `school-b-${suffix}`, code: `B${suffix.slice(-5)}` },
  });
  fx.schoolAId = schoolA.id;
  fx.schoolBId = schoolB.id;

  async function createMember(
    username: string,
    schoolId: string,
    role: SchoolRole,
    customRolePermissions?: string[],
  ) {
    const user = await prisma.user.create({
      data: {
        username,
        fullName: username,
        passwordHash: pwdHash,
        mustChangePassword: false,
        isActive: true,
      },
    });
    const membership = await prisma.schoolMembership.create({
      data: {
        userId: user.id,
        schoolId,
        isActive: true,
        roles: { create: { role } },
      },
    });
    if (customRolePermissions) {
      const cr = await prisma.customRole.create({
        data: {
          schoolId,
          nameAr: `دور ${username}`,
          nameEn: `Role ${username}`,
          permissions: customRolePermissions,
          isActive: true,
        },
      });
      await prisma.schoolMembershipCustomRole.create({
        data: { membershipId: membership.id, customRoleId: cr.id },
      });
    }
    return user;
  }

  await createMember(`admin_a_${suffix}`, fx.schoolAId, SchoolRole.SCHOOL_ADMIN);
  await createMember(`admin_b_${suffix}`, fx.schoolBId, SchoolRole.SCHOOL_ADMIN);
  await createMember(`teacher_a_${suffix}`, fx.schoolAId, SchoolRole.TEACHER);
  await createMember(`parent_a_${suffix}`, fx.schoolAId, SchoolRole.PARENT);
  await createMember(`readonly_a_${suffix}`, fx.schoolAId, SchoolRole.TEACHER, ['staff.view']);
  await createMember(`manager_a_${suffix}`, fx.schoolAId, SchoolRole.TEACHER, [
    'roles.manage',
    'custom_fields.manage',
    'students.view',
  ]);

  const fieldA = await prisma.customFieldDefinition.create({
    data: {
      schoolId: fx.schoolAId,
      entityType: 'STUDENT',
      key: `field_a_${suffix}`,
      labelAr: 'حقل أ',
      fieldType: 'TEXT',
      sortOrder: 1,
    },
  });
  const fieldB = await prisma.customFieldDefinition.create({
    data: {
      schoolId: fx.schoolBId,
      entityType: 'STUDENT',
      key: `field_b_${suffix}`,
      labelAr: 'حقل ب',
      fieldType: 'TEXT',
      sortOrder: 1,
    },
  });
  fx.schoolAFieldId = fieldA.id;
  fx.schoolBFieldId = fieldB.id;

  const roleA = await prisma.customRole.create({
    data: {
      schoolId: fx.schoolAId,
      nameAr: 'دور مدرسة أ',
      nameEn: 'School A Role',
      permissions: ['staff.view'],
    },
  });
  const roleB = await prisma.customRole.create({
    data: {
      schoolId: fx.schoolBId,
      nameAr: 'دور مدرسة ب',
      nameEn: 'School B Role',
      permissions: ['staff.view'],
    },
  });
  const sysAdminA = await prisma.customRole.create({
    data: {
      schoolId: fx.schoolAId,
      key: 'SCHOOL_ADMIN',
      nameAr: 'مدير المدرسة',
      nameEn: 'School Admin',
      permissions: ['roles.manage'],
      isSystem: true,
    },
  });
  fx.schoolARoleId = roleA.id;
  fx.schoolBRoleId = roleB.id;
  fx.schoolASystemAdminRoleId = sysAdminA.id;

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

  fx.adminAToken = await login(`admin_a_${suffix}`, 'TestPass123!');
  fx.adminBToken = await login(`admin_b_${suffix}`, 'TestPass123!');
  fx.teacherToken = await login(`teacher_a_${suffix}`, 'TestPass123!');
  fx.parentToken = await login(`parent_a_${suffix}`, 'TestPass123!');
  fx.readOnlyStaffToken = await login(`readonly_a_${suffix}`, 'TestPass123!');
  fx.delegatedManagerToken = await login(`manager_a_${suffix}`, 'TestPass123!');
});

after(async () => {
  await app?.close();
  await prisma.$disconnect();
});

test('1. Guard & @RequirePermission: rejects unprivileged roles with 403 on custom-fields & roles', async () => {
  for (const tok of [fx.teacherToken, fx.parentToken]) {
    const cfCreate = await http('POST', '/api/custom-fields', tok, fx.schoolAId, {
      entityType: 'STUDENT',
      labelAr: 'اختبار',
      fieldType: 'TEXT',
    });
    assert.equal(cfCreate.status, 403);

    const cfPatch = await http('PATCH', `/api/custom-fields/${fx.schoolAFieldId}`, tok, fx.schoolAId, {
      labelAr: 'تعديل',
    });
    assert.equal(cfPatch.status, 403);

    const cfDelete = await http('DELETE', `/api/custom-fields/${fx.schoolAFieldId}`, tok, fx.schoolAId);
    assert.equal(cfDelete.status, 403);

    const cfOverrides = await http('PUT', '/api/custom-fields/overrides', tok, fx.schoolAId, {
      entityType: 'STUDENT',
      overrides: [],
    });
    assert.equal(cfOverrides.status, 403);

    const roleCatalog = await http('GET', '/api/roles/tree-catalog', tok, fx.schoolAId);
    assert.equal(roleCatalog.status, 403);

    const roleList = await http('GET', '/api/roles', tok, fx.schoolAId);
    assert.equal(roleList.status, 403);

    const roleCreate = await http('POST', '/api/roles', tok, fx.schoolAId, {
      nameAr: 'دور مرفوض',
      nameEn: 'Denied Role',
      permissions: ['staff.view'],
    });
    assert.equal(roleCreate.status, 403);
  }
});

test('2. Read-only CustomRole can view roles but cannot mutate roles or custom-fields (403)', async () => {
  const listRes = await http('GET', '/api/roles', fx.readOnlyStaffToken, fx.schoolAId);
  assert.equal(listRes.status, 200);

  const catalogRes = await http('GET', '/api/roles/tree-catalog', fx.readOnlyStaffToken, fx.schoolAId);
  assert.equal(catalogRes.status, 200);

  const createRoleRes = await http('POST', '/api/roles', fx.readOnlyStaffToken, fx.schoolAId, {
    nameAr: 'محاولة إنشاء',
    nameEn: 'Attempt Create',
    permissions: ['staff.view'],
  });
  assert.equal(createRoleRes.status, 403);

  const patchRoleRes = await http('PATCH', `/api/roles/${fx.schoolARoleId}`, fx.readOnlyStaffToken, fx.schoolAId, {
    nameAr: 'تعديل غير مصرح',
  });
  assert.equal(patchRoleRes.status, 403);

  const deleteRoleRes = await http('DELETE', `/api/roles/${fx.schoolARoleId}`, fx.readOnlyStaffToken, fx.schoolAId);
  assert.equal(deleteRoleRes.status, 403);

  const createCfRes = await http('POST', '/api/custom-fields', fx.readOnlyStaffToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'حقل غير مصرح',
    fieldType: 'TEXT',
  });
  assert.equal(createCfRes.status, 403);
});

test('3. Delegated CustomRole with roles.manage & custom_fields.manage succeeds', async () => {
  const createRoleRes = await http('POST', '/api/roles', fx.delegatedManagerToken, fx.schoolAId, {
    nameAr: 'دور مفوض',
    nameEn: 'Delegated Role',
    permissions: ['students.view'],
  });
  assert.equal(createRoleRes.status, 201);

  const createCfRes = await http('POST', '/api/custom-fields', fx.delegatedManagerToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'حقل مفوض',
    fieldType: 'TEXT',
  });
  assert.equal(createCfRes.status, 201);
});

test('4. Cross-school IDOR isolation on custom-fields and custom-roles', async () => {
  // School A admin trying to mutate School B role or field with School A x-school-id -> 404
  const patchRoleB = await http('PATCH', `/api/roles/${fx.schoolBRoleId}`, fx.adminAToken, fx.schoolAId, {
    nameAr: 'اختراق',
  });
  assert.equal(patchRoleB.status, 404);

  const deleteRoleB = await http('DELETE', `/api/roles/${fx.schoolBRoleId}`, fx.adminAToken, fx.schoolAId);
  assert.equal(deleteRoleB.status, 404);

  const linkParentB = await http('POST', '/api/roles', fx.adminAToken, fx.schoolAId, {
    nameAr: 'ربط خارجي',
    nameEn: 'Cross Parent',
    parentRoleId: fx.schoolBRoleId,
    permissions: ['staff.view'],
  });
  assert.equal(linkParentB.status, 404);

  const patchFieldB = await http('PATCH', `/api/custom-fields/${fx.schoolBFieldId}`, fx.adminAToken, fx.schoolAId, {
    labelAr: 'اختراق حقل',
  });
  assert.equal(patchFieldB.status, 404);

  const deleteFieldB = await http('DELETE', `/api/custom-fields/${fx.schoolBFieldId}`, fx.adminAToken, fx.schoolAId);
  assert.equal(deleteFieldB.status, 404);

  // School A admin passing School B x-school-id -> 403
  const crossHeader = await http('GET', '/api/roles', fx.adminAToken, fx.schoolBId);
  assert.equal(crossHeader.status, 403);
});

test('5. Mass assignment, schoolId spoofing, and system role deactivation are rejected (400)', async () => {
  const spoofRole = await http('POST', '/api/roles', fx.adminAToken, fx.schoolAId, {
    nameAr: 'دور مزور',
    nameEn: 'Spoofed Role',
    permissions: ['staff.view'],
    schoolId: fx.schoolBId,
    isSystem: true,
    key: 'SCHOOL_ADMIN',
  });
  assert.equal(spoofRole.status, 400);

  const spoofField = await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'حقل مزور',
    fieldType: 'TEXT',
    schoolId: fx.schoolBId,
  });
  assert.equal(spoofField.status, 400);

  const deactivateSysAdmin = await http(
    'PATCH',
    `/api/roles/${fx.schoolASystemAdminRoleId}`,
    fx.adminAToken,
    fx.schoolAId,
    { isActive: false },
  );
  assert.equal(deactivateSysAdmin.status, 400);
});

test('6. Privilege escalation & unauthorized permission delegation are blocked (403)', async () => {
  // Delegated manager holds roles.manage + custom_fields.manage + students.view, NOT audit_logs.view or staff.manage
  const escalateCreate = await http('POST', '/api/roles', fx.delegatedManagerToken, fx.schoolAId, {
    nameAr: 'تصعيد صلاحيات',
    nameEn: 'Escalated Role',
    permissions: ['students.view', 'audit_logs.view'],
  });
  assert.equal(escalateCreate.status, 403);

  // Create a role within own permissions, then try to escalate it via PATCH
  const okRole = await http('POST', '/api/roles', fx.delegatedManagerToken, fx.schoolAId, {
    nameAr: 'دور محدود',
    nameEn: 'Scoped Role',
    permissions: ['students.view'],
  });
  assert.equal(okRole.status, 201);

  const escalatePatch = await http(
    'PATCH',
    `/api/roles/${okRole.body.id}`,
    fx.delegatedManagerToken,
    fx.schoolAId,
    { permissions: ['students.view', 'staff.manage'] },
  );
  assert.equal(escalatePatch.status, 403);

  // Cannot edit or delete a role (schoolARoleId) that has permissions the caller does not hold (staff.view)
  const editHigherRole = await http(
    'PATCH',
    `/api/roles/${fx.schoolARoleId}`,
    fx.delegatedManagerToken,
    fx.schoolAId,
    { nameAr: 'تعديل دور أعلى' },
  );
  assert.equal(editHigherRole.status, 403);

  const deleteHigherRole = await http(
    'DELETE',
    `/api/roles/${fx.schoolARoleId}`,
    fx.delegatedManagerToken,
    fx.schoolAId,
  );
  assert.equal(deleteHigherRole.status, 403);
});

test('7. Protected system role metadata (permissions, name, parentRoleId) cannot be modified, while UI save with unchanged fields succeeds', async () => {
  // Real RolesTreePanel save payload: sends unchanged nameAr, nameEn, color, parentRoleId, permissions + updated description
  const sysBefore = await prisma.customRole.findUnique({
    where: { id: fx.schoolASystemAdminRoleId },
  });
  assert.ok(sysBefore);

  const uiSaveRes = await http(
    'PATCH',
    `/api/roles/${fx.schoolASystemAdminRoleId}`,
    fx.adminAToken,
    fx.schoolAId,
    {
      nameAr: sysBefore.nameAr,
      nameEn: sysBefore.nameEn,
      description: 'وصف محدث من واجهة الشجرة',
      color: sysBefore.color,
      parentRoleId: sysBefore.parentRoleId ?? null,
      permissions: sysBefore.permissions,
    },
  );
  assert.equal(uiSaveRes.status, 200);
  assert.equal(uiSaveRes.body.description, 'وصف محدث من واجهة الشجرة');

  // Changing even one permission in the same UI payload must still be rejected (403)
  const modPerms = await http(
    'PATCH',
    `/api/roles/${fx.schoolASystemAdminRoleId}`,
    fx.adminAToken,
    fx.schoolAId,
    {
      nameAr: sysBefore.nameAr,
      nameEn: sysBefore.nameEn,
      description: 'محاولة تغيير الصلاحيات',
      color: sysBefore.color,
      parentRoleId: sysBefore.parentRoleId ?? null,
      permissions: ['students.view'],
    },
  );
  assert.equal(modPerms.status, 403);

  const modName = await http(
    'PATCH',
    `/api/roles/${fx.schoolASystemAdminRoleId}`,
    fx.adminAToken,
    fx.schoolAId,
    { nameAr: 'اسم معدل' },
  );
  assert.equal(modName.status, 400);

  const modParent = await http(
    'PATCH',
    `/api/roles/${fx.schoolASystemAdminRoleId}`,
    fx.adminAToken,
    fx.schoolAId,
    { parentRoleId: fx.schoolARoleId },
  );
  assert.equal(modParent.status, 400);
});

test('8. Delegated custom_fields.manage sees ADMIN_ONLY & presets; unprivileged roles do not', async () => {
  // schoolAFieldId was created with default visibility ADMIN_ONLY
  const mgrSchema = await http(
    'GET',
    '/api/custom-fields?entityType=STUDENT&includeInactive=true',
    fx.delegatedManagerToken,
    fx.schoolAId,
  );
  assert.equal(mgrSchema.status, 200);
  assert.ok(mgrSchema.body.definitions.some((d: any) => d.id === fx.schoolAFieldId));
  assert.ok(Array.isArray(mgrSchema.body.presets) && mgrSchema.body.presets.length > 0);

  const teacherSchema = await http(
    'GET',
    '/api/custom-fields?entityType=STUDENT&includeInactive=true',
    fx.teacherToken,
    fx.schoolAId,
  );
  assert.equal(teacherSchema.status, 200);
  assert.equal(teacherSchema.body.definitions.some((d: any) => d.id === fx.schoolAFieldId), false);
  assert.deepEqual(teacherSchema.body.presets, []);
});
