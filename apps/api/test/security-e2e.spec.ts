import { test, after, before } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

// Ensure tests always target the isolated test DB, never the dev DB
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

interface TenantFixture {
  schoolA: { id: string; classroomId: string };
  schoolB: { id: string; classroomId: string; studentId: string };
  adminAToken: string;
  teacherAToken: string;
  supervisorAToken: string;
  studentA1Token: string;
  parentAToken: string;
  adminBToken: string;
  studentA1Id: string;
  studentA1Version: number;
}

let fx: TenantFixture;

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

  // Clean isolated test database tables in reverse FK order
  await prisma.auditLog.deleteMany();
  await prisma.schoolFieldOverride.deleteMany();
  await prisma.customFieldDefinition.deleteMany();
  await prisma.parentStudentLink.deleteMany();
  await prisma.studentEnrollment.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.supervisorScope.deleteMany();
  await prisma.schoolMembershipRole.deleteMany();
  await prisma.schoolMembership.deleteMany();
  await prisma.classroom.deleteMany();
  await prisma.grade.deleteMany();
  await prisma.academicYear.deleteMany();
  await prisma.schoolModule.deleteMany();
  await prisma.school.deleteMany();
  await prisma.user.deleteMany();

  const pwdHash = await bcrypt.hash('TestPass123!', 10);

  // Create School A & School B
  const schoolA = await prisma.school.create({
    data: { name: 'Test School A', slug: 'test-school-a', code: 'TSA' },
  });
  const schoolB = await prisma.school.create({
    data: { name: 'Test School B', slug: 'test-school-b', code: 'TSB' },
  });

  const yearA = await prisma.academicYear.create({
    data: { schoolId: schoolA.id, name: '2026', isCurrent: true },
  });
  const gradeA = await prisma.grade.create({
    data: { schoolId: schoolA.id, name: 'Grade 1', order: 1 },
  });
  const classA = await prisma.classroom.create({
    data: {
      schoolId: schoolA.id,
      academicYearId: yearA.id,
      gradeId: gradeA.id,
      name: '1-A',
    },
  });

  const yearB = await prisma.academicYear.create({
    data: { schoolId: schoolB.id, name: '2026', isCurrent: true },
  });
  const gradeB = await prisma.grade.create({
    data: { schoolId: schoolB.id, name: 'Grade 1', order: 1 },
  });
  const classB = await prisma.classroom.create({
    data: {
      schoolId: schoolB.id,
      academicYearId: yearB.id,
      gradeId: gradeB.id,
      name: '1-B',
    },
  });

  async function createUserWithRole(
    username: string,
    fullName: string,
    schoolId: string,
    role: SchoolRole,
  ) {
    const user = await prisma.user.create({
      data: { username, fullName, passwordHash: pwdHash },
    });
    const mem = await prisma.schoolMembership.create({
      data: { userId: user.id, schoolId },
    });
    await prisma.schoolMembershipRole.create({
      data: { membershipId: mem.id, role },
    });
    if (role === SchoolRole.TEACHER) {
      await prisma.classroom.update({
        where: { id: classA.id },
        data: { homeroomTeacherId: user.id },
      });
    }
    if (role === SchoolRole.SUPERVISOR) {
      await prisma.supervisorScope.create({
        data: { membershipId: mem.id, allClassrooms: true },
      });
    }
    return user;
  }

  await createUserWithRole('admin_a', 'Admin A', schoolA.id, SchoolRole.SCHOOL_ADMIN);
  await createUserWithRole('teacher_a', 'Teacher A', schoolA.id, SchoolRole.TEACHER);
  await createUserWithRole('sup_a', 'Supervisor A', schoolA.id, SchoolRole.SUPERVISOR);
  const stuA1User = await createUserWithRole(
    'stu_a1',
    'Student A1',
    schoolA.id,
    SchoolRole.STUDENT,
  );
  const stuA1 = await prisma.studentProfile.create({
    data: {
      schoolId: schoolA.id,
      userId: stuA1User.id,
      academicCode: 'A-101',
      classroomId: classA.id,
      parentInviteCode: 'PAR-A101',
    },
  });

  const parentAUser = await createUserWithRole(
    'parent_a',
    'Parent A',
    schoolA.id,
    SchoolRole.PARENT,
  );
  await prisma.parentStudentLink.create({
    data: {
      schoolId: schoolA.id,
      parentUserId: parentAUser.id,
      studentProfileId: stuA1.id,
    },
  });

  await createUserWithRole('admin_b', 'Admin B', schoolB.id, SchoolRole.SCHOOL_ADMIN);
  const stuB1User = await createUserWithRole(
    'stu_b1',
    'Student B1',
    schoolB.id,
    SchoolRole.STUDENT,
  );
  const stuB1 = await prisma.studentProfile.create({
    data: {
      schoolId: schoolB.id,
      userId: stuB1User.id,
      academicCode: 'B-101',
      classroomId: classB.id,
      parentInviteCode: 'PAR-B101',
    },
  });

  app = await NestFactory.create(AppModule, { logger: ['error'] });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  await app.listen(0);
  const addr = app.getHttpServer().address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  fx = {
    schoolA: { id: schoolA.id, classroomId: classA.id },
    schoolB: { id: schoolB.id, classroomId: classB.id, studentId: stuB1.id },
    adminAToken: await login('admin_a', 'TestPass123!'),
    teacherAToken: await login('teacher_a', 'TestPass123!'),
    supervisorAToken: await login('sup_a', 'TestPass123!'),
    studentA1Token: await login('stu_a1', 'TestPass123!'),
    parentAToken: await login('parent_a', 'TestPass123!'),
    adminBToken: await login('admin_b', 'TestPass123!'),
    studentA1Id: stuA1.id,
    studentA1Version: stuA1.version,
  };
});

after(async () => {
  await app?.close();
  await prisma.$disconnect();
});

test('1. Unsupported entity rejection & deny-by-default field creation', async () => {
  const unsupported = await http(
    'POST',
    '/api/custom-fields',
    fx.adminAToken,
    fx.schoolA.id,
    { entityType: 'BUS', labelAr: 'سعة الباص', fieldType: 'NUMBER' },
  );
  assert.equal(unsupported.status, 400);

  // Create field without specifying visibility or showInExport -> must default to ADMIN_ONLY & false
  const created = await http(
    'POST',
    '/api/custom-fields',
    fx.adminAToken,
    fx.schoolA.id,
    { entityType: 'STUDENT', labelAr: 'ملاحظة إدارية سرية', labelEn: 'admin_note', fieldType: 'TEXT' },
  );
  assert.equal(created.status, 201);
  assert.equal(created.body.visibility, 'ADMIN_ONLY');
  assert.equal(created.body.showInExport, false);
});

test('2. Cross-tenant isolation with valid foreign IDs (School A vs School B)', async () => {
  const listA = await http(
    'GET',
    '/api/custom-fields?entityType=STUDENT',
    fx.adminAToken,
    fx.schoolA.id,
  );
  assert.equal(listA.status, 200);
  const fieldAId = listA.body.definitions[0].id;

  // Admin B (valid user in School B) tries to mutate School A's valid field ID using School B header
  const patchForeign = await http(
    'PATCH',
    `/api/custom-fields/${fieldAId}`,
    fx.adminBToken,
    fx.schoolB.id,
    { labelAr: 'Hacked' },
  );
  assert.equal(patchForeign.status, 404);

  const delForeign = await http(
    'DELETE',
    `/api/custom-fields/${fieldAId}`,
    fx.adminBToken,
    fx.schoolB.id,
  );
  assert.equal(delForeign.status, 404);

  // Admin B tries to use School A's header directly -> 403 Forbidden
  const crossHeader = await http(
    'GET',
    '/api/custom-fields?entityType=STUDENT',
    fx.adminBToken,
    fx.schoolA.id,
  );
  assert.equal(crossHeader.status, 403);

  // Admin B tries to update Student A1 using School B header -> 404
  const crossStudent = await http(
    'PATCH',
    `/api/school-admin/students/${fx.studentA1Id}`,
    fx.adminBToken,
    fx.schoolB.id,
    { fullName: 'Hacked' },
  );
  assert.equal(crossStudent.status, 404);
});

test('3. Role-based authorization on schema management & audit logs', async () => {
  for (const tok of [
    fx.teacherAToken,
    fx.supervisorAToken,
    fx.studentA1Token,
    fx.parentAToken,
  ]) {
    const postRes = await http('POST', '/api/custom-fields', tok, fx.schoolA.id, {
      entityType: 'STUDENT',
      labelAr: 'Unauthorized',
      fieldType: 'TEXT',
    });
    assert.equal(postRes.status, 403);

    const ovRes = await http(
      'PUT',
      '/api/custom-fields/overrides',
      tok,
      fx.schoolA.id,
      { entityType: 'STUDENT', overrides: [] },
    );
    assert.equal(ovRes.status, 403);

    const auditRes = await http('GET', '/api/audit-logs', tok, fx.schoolA.id);
    assert.equal(auditRes.status, 403);
  }
});

test('4. Field-level read sanitization & zero plaintext password exposure (/auth/me, /auth/login, listStudents)', async () => {
  // Create STAFF and PARENT_AND_STUDENT fields
  await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolA.id, {
    entityType: 'STUDENT',
    labelAr: 'ملاحظة طبية',
    labelEn: 'medical_note',
    fieldType: 'TEXT',
    visibility: 'STAFF',
  });
  await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolA.id, {
    entityType: 'STUDENT',
    labelAr: 'مقاس الزي',
    labelEn: 'uniform_size',
    fieldType: 'TEXT',
    visibility: 'PARENT_AND_STUDENT',
  });

  // Admin sets all 3 fields on Student A1
  const patch = await http(
    'PATCH',
    `/api/school-admin/students/${fx.studentA1Id}`,
    fx.adminAToken,
    fx.schoolA.id,
    {
      customFields: {
        admin_note: 'SECRET_ADMIN_ONLY',
        medical_note: 'ASTHMA_STAFF_ONLY',
        uniform_size: 'L',
      },
    },
  );
  assert.equal(patch.status, 200);
  fx.studentA1Version = patch.body.version;

  // Teacher A reads listStudents -> sees medical_note & uniform_size, NEVER admin_note, NEVER initialPassword
  const teacherStudents = await http(
    'GET',
    '/api/school-admin/students',
    fx.teacherAToken,
    fx.schoolA.id,
  );
  assert.equal(teacherStudents.status, 200);
  const sTeacher = teacherStudents.body.find((s: any) => s.id === fx.studentA1Id);
  assert.equal(sTeacher.customFields.admin_note, undefined);
  assert.equal(sTeacher.customFields.medical_note, 'ASTHMA_STAFF_ONLY');
  assert.equal(sTeacher.customFields.uniform_size, 'L');
  assert.equal('initialPassword' in sTeacher, false);

  // Student A1 calls /auth/me -> sees ONLY uniform_size, NEVER admin_note/medical_note/initialPassword
  const meRes = await http('GET', '/api/auth/me', fx.studentA1Token);
  assert.equal(meRes.status, 200);
  assert.deepEqual(meRes.body.studentProfile.customFields, { uniform_size: 'L' });
  assert.equal('initialPassword' in meRes.body.studentProfile, false);
  assert.equal('passwordHash' in meRes.body.user, false);
});

test('5. Protected core fields, required policies & bulk import enforcement', async () => {
  // Reject protected core field override
  const badCore = await http(
    'PUT',
    '/api/custom-fields/overrides',
    fx.adminAToken,
    fx.schoolA.id,
    {
      entityType: 'STUDENT',
      overrides: [{ fieldKey: 'academicCode', isVisible: false, isRequired: false }],
    },
  );
  assert.equal(badCore.status, 400);

  // Set district required on School A
  const setReq = await http(
    'PUT',
    '/api/custom-fields/overrides',
    fx.adminAToken,
    fx.schoolA.id,
    {
      entityType: 'STUDENT',
      overrides: [{ fieldKey: 'district', isVisible: true, isRequired: true }],
    },
  );
  assert.equal(setReq.status, 200);

  // Create student without district -> 400
  const missingDistrict = await http(
    'POST',
    '/api/school-admin/students',
    fx.adminAToken,
    fx.schoolA.id,
    { fullName: 'Student Missing District', classroomId: fx.schoolA.classroomId },
  );
  assert.equal(missingDistrict.status, 400);

  // Bulk import without district -> skipped with real validation reason (not fake duplicate username)
  const bulkRes = await http(
    'POST',
    '/api/school-admin/students/bulk',
    fx.adminAToken,
    fx.schoolA.id,
    {
      students: [{ fullName: 'Bulk Missing District', academicCode: 'BLK-1' }],
    },
  );
  assert.equal(bulkRes.status, 201);
  assert.equal(bulkRes.body.importedCount, 0);
  assert.equal(bulkRes.body.skippedCount, 1);
  assert.match(bulkRes.body.skipped[0].reason, /مطلوب/);

  // Create student WITH district -> 201, temporaryPassword returned once, not persisted
  const okCreate = await http(
    'POST',
    '/api/school-admin/students',
    fx.adminAToken,
    fx.schoolA.id,
    {
      fullName: 'Valid Student',
      academicCode: 'VAL-1',
      district: 'Al-Olaya',
      classroomId: fx.schoolA.classroomId,
    },
  );
  assert.equal(okCreate.status, 201);
  assert.ok(okCreate.body.credentials.temporaryPassword);
  const dbStu = await prisma.studentProfile.findUnique({
    where: { id: okCreate.body.studentProfileId },
    include: { user: true },
  });
  assert.equal(dbStu?.initialPassword, null);
  assert.equal(dbStu?.user.initialPassword, null);

  // Relax district override back to optional for remaining tests
  await http('PUT', '/api/custom-fields/overrides', fx.adminAToken, fx.schoolA.id, {
    entityType: 'STUDENT',
    overrides: [{ fieldKey: 'district', isVisible: true, isRequired: false }],
  });
});

test('6. Concurrent JSON updates (no lost updates) & optimistic version check', async () => {
  await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolA.id, {
    entityType: 'STUDENT',
    labelAr: 'حقل 1',
    labelEn: 'conc_a',
    fieldType: 'TEXT',
  });
  await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolA.id, {
    entityType: 'STUDENT',
    labelAr: 'حقل 2',
    labelEn: 'conc_b',
    fieldType: 'TEXT',
  });

  // Fire two concurrent PATCHes updating different keys
  const [r1, r2] = await Promise.all([
    http('PATCH', `/api/school-admin/students/${fx.studentA1Id}`, fx.adminAToken, fx.schoolA.id, {
      customFields: { conc_a: 'VAL_A' },
    }),
    http('PATCH', `/api/school-admin/students/${fx.studentA1Id}`, fx.adminAToken, fx.schoolA.id, {
      customFields: { conc_b: 'VAL_B' },
    }),
  ]);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);

  const afterBoth = await prisma.studentProfile.findUnique({
    where: { id: fx.studentA1Id },
  });
  const cf = afterBoth?.customFields as Record<string, unknown>;
  assert.equal(cf.conc_a, 'VAL_A');
  assert.equal(cf.conc_b, 'VAL_B');

  // Stale expectedVersion returns 409 Conflict
  const stale = await http(
    'PATCH',
    `/api/school-admin/students/${fx.studentA1Id}`,
    fx.adminAToken,
    fx.schoolA.id,
    { expectedVersion: 1, customFields: { conc_a: 'STALE' } },
  );
  assert.equal(stale.status, 409);
});

test('7. Preset idempotency under concurrency + Archive & Restore integrity', async () => {
  const [p1, p2] = await Promise.all([
    http('POST', '/api/custom-fields/apply-preset', fx.adminAToken, fx.schoolA.id, {
      entityType: 'STUDENT',
      presetKey: 'services_uniform',
    }),
    http('POST', '/api/custom-fields/apply-preset', fx.adminAToken, fx.schoolA.id, {
      entityType: 'STUDENT',
      presetKey: 'services_uniform',
    }),
  ]);
  assert.equal(p1.status, 201);
  assert.equal(p2.status, 201);

  const schema = await http(
    'GET',
    '/api/custom-fields?entityType=STUDENT',
    fx.adminAToken,
    fx.schoolA.id,
  );
  const concField = schema.body.definitions.find((d: any) => d.key === 'conc_a');
  assert.ok(concField);

  // Archive conc_a
  const arch = await http(
    'DELETE',
    `/api/custom-fields/${concField.id}`,
    fx.adminAToken,
    fx.schoolA.id,
  );
  assert.equal(arch.status, 200);
  assert.equal(arch.body.archived, true);

  // Student stored value still preserved in DB
  const stuRow = await prisma.studentProfile.findUnique({
    where: { id: fx.studentA1Id },
  });
  assert.equal((stuRow?.customFields as any).conc_a, 'VAL_A');

  // Restore conc_a
  const restore = await http(
    'PATCH',
    `/api/custom-fields/${concField.id}`,
    fx.adminAToken,
    fx.schoolA.id,
    { isActive: true },
  );
  assert.equal(restore.status, 200);
  assert.equal(restore.body.isActive, true);
});

test('8. Audit logs contain actions without exposing sensitive values, plus rate limiting', async () => {
  const logs = await http('GET', '/api/audit-logs', fx.adminAToken, fx.schoolA.id);
  assert.equal(logs.status, 200);
  assert.ok(Array.isArray(logs.body) && logs.body.length >= 4);
  const serialized = JSON.stringify(logs.body);
  assert.equal(serialized.includes('SECRET_ADMIN_ONLY'), false);
  assert.equal(serialized.includes('ASTHMA_STAFF_ONLY'), false);
  assert.equal(serialized.includes('TestPass123!'), false);

  // Trigger rate limit on apply-preset (>10 requests in 60s; 2 already sent in test 7)
  let hit429 = false;
  for (let i = 0; i < 12; i++) {
    const res = await http(
      'POST',
      '/api/custom-fields/apply-preset',
      fx.adminAToken,
      fx.schoolA.id,
      { entityType: 'STUDENT', presetKey: 'services_uniform' },
    );
    if (res.status === 429) {
      hit429 = true;
      break;
    }
  }
  assert.equal(hit429, true);
});
