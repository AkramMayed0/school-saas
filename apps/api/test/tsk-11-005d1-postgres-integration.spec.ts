import { after, before, test } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  CustomFieldEntity,
  CustomFieldType,
  CustomFieldVisibility,
  PrismaClient,
  SchoolRole,
  StudentStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/school_saas_test?schema=public';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'isolated-test-jwt-secret-key-minimum-32';

import { AppModule } from '../src/app.module';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

let app: INestApplication;
let baseUrl = '';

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

const fx: {
  schoolAId: string;
  schoolBId: string;
  gradeA1Id: string;
  roomA1Id: string;
  roomA2Id: string;
  adminAToken: string;
  vpAToken: string;
  staffMgrToken: string;
  scopedEditorToken: string;
  subsetViewerRoleId: string;
  financeRoleId: string;
  schoolBRoleId: string;
  stuA1Id: string;
  stuA2Id: string;
  stuB1Id: string;
} = {} as any;

before(async () => {
  await prisma.$connect();

  await prisma.auditLog.deleteMany();
  await prisma.schoolFieldOverride.deleteMany();
  await prisma.customFieldDefinition.deleteMany();
  await prisma.homeworkSubmission.deleteMany();
  await prisma.homework.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.parentStudentLink.deleteMany();
  await prisma.studentEnrollment.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.supervisorScope.deleteMany();
  await prisma.schoolMembershipCustomRole.deleteMany();
  await prisma.schoolMembershipRole.deleteMany();
  await prisma.schoolMembership.deleteMany();
  await prisma.customRole.deleteMany();
  await prisma.classroom.deleteMany();
  await prisma.grade.deleteMany();
  await prisma.academicYear.deleteMany();
  await prisma.schoolModule.deleteMany();
  await prisma.school.deleteMany();
  await prisma.user.deleteMany();

  const pwdHash = await bcrypt.hash('TestPass123!', 10);

  const schoolA = await prisma.school.create({
    data: { name: '005D1 PG School A', slug: 'pg-005d1-a', code: 'PG5D1A' },
  });
  const schoolB = await prisma.school.create({
    data: { name: '005D1 PG School B', slug: 'pg-005d1-b', code: 'PG5D1B' },
  });
  fx.schoolAId = schoolA.id;
  fx.schoolBId = schoolB.id;

  const yearA = await prisma.academicYear.create({
    data: { schoolId: schoolA.id, name: '2026-2027', isCurrent: true },
  });
  const yearB = await prisma.academicYear.create({
    data: { schoolId: schoolB.id, name: '2026-2027', isCurrent: true },
  });
  const gradeA1 = await prisma.grade.create({
    data: { schoolId: schoolA.id, name: 'Grade 1' },
  });
  const gradeB1 = await prisma.grade.create({
    data: { schoolId: schoolB.id, name: 'Grade 1' },
  });
  fx.gradeA1Id = gradeA1.id;

  const adminA = await prisma.user.create({
    data: { username: 'pg5d1_admin_a', passwordHash: pwdHash, fullName: 'Admin A' },
  });
  const vpA = await prisma.user.create({
    data: { username: 'pg5d1_vp_a', passwordHash: pwdHash, fullName: 'VP A' },
  });
  const staffMgr = await prisma.user.create({
    data: { username: 'pg5d1_mgr_a', passwordHash: pwdHash, fullName: 'Staff Mgr A' },
  });
  const scopedEditor = await prisma.user.create({
    data: { username: 'pg5d1_editor_a', passwordHash: pwdHash, fullName: 'Scoped Editor A' },
  });

  const roomA1 = await prisma.classroom.create({
    data: {
      schoolId: schoolA.id,
      academicYearId: yearA.id,
      gradeId: gradeA1.id,
      name: '1A',
      homeroomTeacherId: scopedEditor.id,
    },
  });
  const roomA2 = await prisma.classroom.create({
    data: { schoolId: schoolA.id, academicYearId: yearA.id, gradeId: gradeA1.id, name: '1B' },
  });
  const roomB1 = await prisma.classroom.create({
    data: { schoolId: schoolB.id, academicYearId: yearB.id, gradeId: gradeB1.id, name: '1A' },
  });
  fx.roomA1Id = roomA1.id;
  fx.roomA2Id = roomA2.id;

  await prisma.classroom.update({
    where: { id: roomA1.id },
    data: { homeroomTeacherId: scopedEditor.id },
  });

  const [staffMgrRole, subsetViewerRole, financeRole, editorRole, schoolBRole] =
    await Promise.all([
      prisma.customRole.create({
        data: {
          schoolId: schoolA.id,
          nameAr: 'إدارة الموظفين',
          nameEn: 'Staff Manager',
          permissions: ['staff.manage', 'students.view'],
        },
      }),
      prisma.customRole.create({
        data: {
          schoolId: schoolA.id,
          nameAr: 'عرض الطلاب',
          nameEn: 'Student Viewer',
          permissions: ['students.view'],
        },
      }),
      prisma.customRole.create({
        data: {
          schoolId: schoolA.id,
          nameAr: 'مالية',
          nameEn: 'Finance',
          permissions: ['finance.view'],
        },
      }),
      prisma.customRole.create({
        data: {
          schoolId: schoolA.id,
          nameAr: 'محرر طلاب',
          nameEn: 'Student Editor',
          permissions: ['students.view', 'students.edit'],
        },
      }),
      prisma.customRole.create({
        data: {
          schoolId: schoolB.id,
          nameAr: 'دور ب',
          nameEn: 'School B Role',
          permissions: ['students.view'],
        },
      }),
    ]);

  fx.subsetViewerRoleId = subsetViewerRole.id;
  fx.financeRoleId = financeRole.id;
  fx.schoolBRoleId = schoolBRole.id;

  await prisma.schoolMembership.create({
    data: {
      userId: adminA.id,
      schoolId: schoolA.id,
      roles: { create: [{ role: SchoolRole.SCHOOL_ADMIN }] },
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: vpA.id,
      schoolId: schoolA.id,
      roles: { create: [{ role: SchoolRole.VICE_PRINCIPAL }] },
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: staffMgr.id,
      schoolId: schoolA.id,
      roles: { create: [{ role: SchoolRole.TEACHER }] },
      customRoles: { create: [{ customRoleId: staffMgrRole.id }] },
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: scopedEditor.id,
      schoolId: schoolA.id,
      roles: { create: [{ role: SchoolRole.TEACHER }] },
      customRoles: { create: [{ customRoleId: editorRole.id }] },
    },
  });

  await prisma.customFieldDefinition.createMany({
    data: [
      {
        schoolId: schoolA.id,
        entityType: CustomFieldEntity.STUDENT,
        key: 'pg_admin_secret',
        labelAr: 'سري',
        labelEn: 'Secret',
        fieldType: CustomFieldType.TEXT,
        visibility: CustomFieldVisibility.ADMIN_ONLY,
      },
      {
        schoolId: schoolA.id,
        entityType: CustomFieldEntity.STUDENT,
        key: 'pg_staff_note',
        labelAr: 'ملاحظة',
        labelEn: 'Note',
        fieldType: CustomFieldType.TEXT,
        visibility: CustomFieldVisibility.STAFF,
      },
    ],
  });

  const stuA1User = await prisma.user.create({
    data: {
      username: 'pg5d1_stu_a1',
      passwordHash: pwdHash,
      initialPassword: 'PLAIN_INIT_A1',
      fullName: 'PG Student A1',
    },
  });
  const stuA2User = await prisma.user.create({
    data: {
      username: 'pg5d1_stu_a2',
      passwordHash: pwdHash,
      initialPassword: 'PLAIN_INIT_A2',
      fullName: 'PG Student A2',
    },
  });
  const stuB1User = await prisma.user.create({
    data: {
      username: 'pg5d1_stu_b1',
      passwordHash: pwdHash,
      initialPassword: 'PLAIN_INIT_B1',
      fullName: 'PG Student B1',
    },
  });

  const stuA1 = await prisma.studentProfile.create({
    data: {
      schoolId: schoolA.id,
      userId: stuA1User.id,
      classroomId: roomA1.id,
      academicCode: 'PG-A1',
      parentInviteCode: 'PAR-PGA1',
      status: StudentStatus.ACTIVE,
      birthDate: '2013-01-01',
      district: 'Olaya',
      address: 'Street 1',
      guardianPhone: '0501111111',
      studentPhone: '0502222222',
      initialPassword: 'PLAIN_INIT_A1',
      customFields: { pg_admin_secret: 'ADMIN_ONLY_VAL', pg_staff_note: 'STAFF_VAL' },
    },
  });
  const stuA2 = await prisma.studentProfile.create({
    data: {
      schoolId: schoolA.id,
      userId: stuA2User.id,
      classroomId: roomA2.id,
      academicCode: 'PG-A2',
      parentInviteCode: 'PAR-PGA2',
      status: StudentStatus.ACTIVE,
    },
  });
  const stuB1 = await prisma.studentProfile.create({
    data: {
      schoolId: schoolB.id,
      userId: stuB1User.id,
      classroomId: roomB1.id,
      academicCode: 'PG-B1',
      parentInviteCode: 'PAR-PGB1',
      status: StudentStatus.ACTIVE,
    },
  });
  fx.stuA1Id = stuA1.id;
  fx.stuA2Id = stuA2.id;
  fx.stuB1Id = stuB1.id;

  await prisma.studentEnrollment.create({
    data: {
      schoolId: schoolA.id,
      studentProfileId: stuA1.id,
      academicYearId: yearA.id,
      classroomId: roomA1.id,
      status: StudentStatus.ACTIVE,
    },
  });

  app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  const addr = app.getHttpServer().address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  fx.adminAToken = await login('pg5d1_admin_a', 'TestPass123!');
  fx.vpAToken = await login('pg5d1_vp_a', 'TestPass123!');
  fx.staffMgrToken = await login('pg5d1_mgr_a', 'TestPass123!');
  fx.scopedEditorToken = await login('pg5d1_editor_a', 'TestPass123!');
});

after(async () => {
  if (app) await app.close();
  await prisma.$disconnect();
});

test('PG Integration: staff delegation, cross-school IDs, legacy fallback, and concurrent updates', async () => {
  const userCountBefore = await prisma.user.count();

  // Restricted staff cannot assign legacy TEACHER without CustomRole
  const legacyRes = await http('POST', '/api/school-admin/staff', fx.staffMgrToken, fx.schoolAId, {
    username: 'pg_legacy_esc',
    password: 'Password123!',
    fullName: 'Legacy Esc',
    roles: [SchoolRole.TEACHER],
  });
  assert.equal(legacyRes.status, 403);
  assert.equal(await prisma.user.count(), userCountBefore);

  // Cross-school customRoleIds rejected with zero partial writes
  const crossSchoolRes = await http('POST', '/api/school-admin/staff', fx.adminAToken, fx.schoolAId, {
    username: 'pg_cross_role',
    password: 'Password123!',
    fullName: 'Cross Role',
    roles: [],
    customRoleIds: [fx.schoolBRoleId],
  });
  assert.equal(crossSchoolRes.status, 400);
  assert.equal(await prisma.user.count(), userCountBefore);

  // Restricted staff creates TEACHER + subset CustomRole, then concurrent removal of CustomRole is blocked
  const validRes = await http('POST', '/api/school-admin/staff', fx.staffMgrToken, fx.schoolAId, {
    username: 'pg_valid_teacher',
    password: 'Password123!',
    fullName: 'Valid Teacher',
    roles: [SchoolRole.TEACHER],
    customRoleIds: [fx.subsetViewerRoleId],
  });
  assert.equal(validRes.status, 201);
  const memId = validRes.body.membershipId;

  const [c1, c2] = await Promise.all([
    http('PATCH', `/api/school-admin/staff/${memId}`, fx.staffMgrToken, fx.schoolAId, {
      customRoleIds: [],
    }),
    http('PATCH', `/api/school-admin/staff/${memId}`, fx.staffMgrToken, fx.schoolAId, {
      roles: [SchoolRole.TEACHER],
      customRoleIds: [],
    }),
  ]);
  assert.equal(c1.status, 403);
  assert.equal(c2.status, 403);

  const persistedCustomRoles = await prisma.schoolMembershipCustomRole.findMany({
    where: { membershipId: memId },
  });
  assert.equal(persistedCustomRoles.length, 1);
  assert.equal(persistedCustomRoles[0].customRoleId, fx.subsetViewerRoleId);
});

test('PG Integration: student lifecycle redaction, sensitive write guard, and cross-school/classroom scope', async () => {
  const lcRes = await http(
    'PATCH',
    `/api/school-admin/students/${fx.stuA1Id}/lifecycle`,
    fx.scopedEditorToken,
    fx.schoolAId,
    { status: StudentStatus.ACTIVE },
  );
  assert.equal(lcRes.status, 200);
  assert.equal(lcRes.body.initialPassword, undefined);
  assert.equal(lcRes.body.birthDate, undefined);
  assert.equal(lcRes.body.guardianPhone, undefined);
  assert.equal(lcRes.body.studentPhone, undefined);
  assert.equal(lcRes.body.customFields?.pg_admin_secret, undefined);
  assert.equal(lcRes.body.customFields?.pg_staff_note, 'STAFF_VAL');

  const sensitiveWrite = await http(
    'PATCH',
    `/api/school-admin/students/${fx.stuA1Id}`,
    fx.scopedEditorToken,
    fx.schoolAId,
    { guardianPhone: '0509999999' },
  );
  assert.equal(sensitiveWrite.status, 403);

  const outOfScope = await http(
    'PATCH',
    `/api/school-admin/students/${fx.stuA2Id}/lifecycle`,
    fx.scopedEditorToken,
    fx.schoolAId,
    { status: StudentStatus.ACTIVE },
  );
  assert.equal(outOfScope.status, 403);

  const crossSchool = await http(
    'PATCH',
    `/api/school-admin/students/${fx.stuB1Id}/lifecycle`,
    fx.adminAToken,
    fx.schoolAId,
    { status: StudentStatus.ACTIVE },
  );
  assert.equal(crossSchool.status, 404);
});
