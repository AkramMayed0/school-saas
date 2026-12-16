import { test, after, before } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ModuleKey, PrismaClient, SchoolRole } from '@prisma/client';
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
  return { status: res.status, body: json, text, headers: res.headers };
}

async function login(username: string, password: string): Promise<string> {
  const res = await http('POST', '/api/auth/login', undefined, undefined, {
    username,
    password,
  });
  assert.equal(res.status, 201, `Login failed for ${username}: ${JSON.stringify(res.body)}`);
  return res.body.accessToken;
}

let fx: {
  schoolAId: string;
  schoolBId: string;
  classAId: string;
  classBId: string;
  stuAId: string;
  stuBInClassBId: string;
  stuOtherInClassBId: string;
  stuSchoolBId: string;
  adminAToken: string;
  teacherParentToken: string;
  supervisorParentToken: string;
  pureParentToken: string;
  revokedUserId: string;
  revokedToken: string;
  multiSchoolToken: string;
};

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

  // Ensure ModuleDefinitions exist for ATTENDANCE & HOMEWORK
  for (const key of [ModuleKey.ATTENDANCE, ModuleKey.HOMEWORK]) {
    await prisma.moduleDefinition.upsert({
      where: { key },
      update: {},
      create: {
        key,
        nameAr: key,
        nameEn: key,
        monthlyPrice: 0,
      },
    });
  }

  const schoolA = await prisma.school.create({
    data: { name: 'Phase 1.1 School A', slug: 'p11-school-a', code: 'P11A' },
  });
  const schoolB = await prisma.school.create({
    data: { name: 'Phase 1.1 School B', slug: 'p11-school-b', code: 'P11B' },
  });

  await prisma.schoolModule.createMany({
    data: [
      { schoolId: schoolA.id, moduleKey: ModuleKey.ATTENDANCE, isActive: true },
      { schoolId: schoolA.id, moduleKey: ModuleKey.HOMEWORK, isActive: true },
    ],
  });

  const yearA = await prisma.academicYear.create({
    data: { schoolId: schoolA.id, name: '2026', isCurrent: true },
  });
  const gradeA1 = await prisma.grade.create({
    data: { schoolId: schoolA.id, name: 'Grade 1', order: 1 },
  });
  const gradeA2 = await prisma.grade.create({
    data: { schoolId: schoolA.id, name: 'Grade 2', order: 2 },
  });
  const classA = await prisma.classroom.create({
    data: {
      schoolId: schoolA.id,
      academicYearId: yearA.id,
      gradeId: gradeA1.id,
      name: '1-A',
    },
  });
  const classB = await prisma.classroom.create({
    data: {
      schoolId: schoolA.id,
      academicYearId: yearA.id,
      gradeId: gradeA2.id,
      name: '2-B',
    },
  });

  const yearB = await prisma.academicYear.create({
    data: { schoolId: schoolB.id, name: '2026', isCurrent: true },
  });
  const gradeB1 = await prisma.grade.create({
    data: { schoolId: schoolB.id, name: 'Grade 1', order: 1 },
  });
  const classSB = await prisma.classroom.create({
    data: {
      schoolId: schoolB.id,
      academicYearId: yearB.id,
      gradeId: gradeB1.id,
      name: 'B-1',
    },
  });

  // Admin A
  const adminA = await prisma.user.create({
    data: { username: 'p11_admin_a', fullName: 'Admin A', passwordHash: pwdHash },
  });
  const memAdminA = await prisma.schoolMembership.create({
    data: { userId: adminA.id, schoolId: schoolA.id },
  });
  await prisma.schoolMembershipRole.create({
    data: { membershipId: memAdminA.id, role: SchoolRole.SCHOOL_ADMIN },
  });

  // Students in School A: stuA in classA, stuBInClassB + stuOtherInClassB in classB
  const createStu = async (
    username: string,
    fullName: string,
    schoolId: string,
    classroomId: string,
    code: string,
  ) => {
    const u = await prisma.user.create({
      data: { username, fullName, passwordHash: pwdHash },
    });
    const m = await prisma.schoolMembership.create({
      data: { userId: u.id, schoolId },
    });
    await prisma.schoolMembershipRole.create({
      data: { membershipId: m.id, role: SchoolRole.STUDENT },
    });
    return prisma.studentProfile.create({
      data: {
        schoolId,
        userId: u.id,
        academicCode: code,
        classroomId,
        parentInviteCode: `PAR-${code}`,
        birthDate: '2015-01-01',
      },
    });
  };

  const stuA = await createStu('p11_stu_a', '=1+1 EvilName', schoolA.id, classA.id, 'P11-A1');
  const stuBInClassB = await createStu('p11_stu_b1', 'Child In B', schoolA.id, classB.id, 'P11-B1');
  const stuOtherInClassB = await createStu('p11_stu_b2', 'Other In B', schoolA.id, classB.id, 'P11-B2');
  const stuSchoolB = await createStu('p11_stu_sb', 'School B Stu', schoolB.id, classSB.id, 'P11-SB1');

  // TEACHER (homeroom classA) + PARENT (linked to stuBInClassB in classB)
  const tpUser = await prisma.user.create({
    data: { username: 'p11_tp', fullName: 'Teacher Parent', passwordHash: pwdHash },
  });
  const tpMem = await prisma.schoolMembership.create({
    data: { userId: tpUser.id, schoolId: schoolA.id },
  });
  await prisma.schoolMembershipRole.createMany({
    data: [
      { membershipId: tpMem.id, role: SchoolRole.TEACHER },
      { membershipId: tpMem.id, role: SchoolRole.PARENT },
    ],
  });
  await prisma.classroom.update({
    where: { id: classA.id },
    data: { homeroomTeacherId: tpUser.id },
  });
  await prisma.parentStudentLink.create({
    data: {
      schoolId: schoolA.id,
      parentUserId: tpUser.id,
      studentProfileId: stuBInClassB.id,
    },
  });

  // SUPERVISOR (scoped to gradeA1 only) + PARENT (linked to stuBInClassB in classB)
  const spUser = await prisma.user.create({
    data: { username: 'p11_sp', fullName: 'Supervisor Parent', passwordHash: pwdHash },
  });
  const spMem = await prisma.schoolMembership.create({
    data: { userId: spUser.id, schoolId: schoolA.id },
  });
  await prisma.schoolMembershipRole.createMany({
    data: [
      { membershipId: spMem.id, role: SchoolRole.SUPERVISOR },
      { membershipId: spMem.id, role: SchoolRole.PARENT },
    ],
  });
  await prisma.supervisorScope.create({
    data: { membershipId: spMem.id, gradeId: gradeA1.id },
  });
  await prisma.parentStudentLink.create({
    data: {
      schoolId: schoolA.id,
      parentUserId: spUser.id,
      studentProfileId: stuBInClassB.id,
    },
  });

  // Pure PARENT (linked to stuBInClassB)
  const pUser = await prisma.user.create({
    data: { username: 'p11_parent', fullName: 'Pure Parent', passwordHash: pwdHash },
  });
  const pMem = await prisma.schoolMembership.create({
    data: { userId: pUser.id, schoolId: schoolA.id },
  });
  await prisma.schoolMembershipRole.create({
    data: { membershipId: pMem.id, role: SchoolRole.PARENT },
  });
  await prisma.parentStudentLink.create({
    data: {
      schoolId: schoolA.id,
      parentUserId: pUser.id,
      studentProfileId: stuBInClassB.id,
    },
  });

  // Homework in classB with submissions from both stuBInClassB and stuOtherInClassB
  const hwB = await prisma.homework.create({
    data: {
      schoolId: schoolA.id,
      classroomId: classB.id,
      teacherId: adminA.id,
      title: 'Class B Math',
      description: 'Solve Q1',
    },
  });
  await prisma.homeworkSubmission.createMany({
    data: [
      { homeworkId: hwB.id, studentProfileId: stuBInClassB.id, content: 'CHILD_SUBMISSION' },
      { homeworkId: hwB.id, studentProfileId: stuOtherInClassB.id, content: 'OTHER_STUDENT_SECRET_SUBMISSION' },
    ],
  });

  // Multi-school user: active in School A, inactive in School B
  const multiUser = await prisma.user.create({
    data: { username: 'p11_multi', fullName: 'Multi School', passwordHash: pwdHash },
  });
  const mA = await prisma.schoolMembership.create({
    data: { userId: multiUser.id, schoolId: schoolA.id, isActive: true },
  });
  await prisma.schoolMembershipRole.create({
    data: { membershipId: mA.id, role: SchoolRole.TEACHER },
  });
  const mB = await prisma.schoolMembership.create({
    data: { userId: multiUser.id, schoolId: schoolB.id, isActive: false },
  });
  await prisma.schoolMembershipRole.create({
    data: { membershipId: mB.id, role: SchoolRole.SCHOOL_ADMIN },
  });

  // Revoked user in School A
  const revUser = await prisma.user.create({
    data: { username: 'p11_revoked', fullName: 'Revoked User', passwordHash: pwdHash },
  });
  const revMem = await prisma.schoolMembership.create({
    data: { userId: revUser.id, schoolId: schoolA.id, isActive: false },
  });
  await prisma.schoolMembershipRole.create({
    data: { membershipId: revMem.id, role: SchoolRole.TEACHER },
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
    schoolAId: schoolA.id,
    schoolBId: schoolB.id,
    classAId: classA.id,
    classBId: classB.id,
    stuAId: stuA.id,
    stuBInClassBId: stuBInClassB.id,
    stuOtherInClassBId: stuOtherInClassB.id,
    stuSchoolBId: stuSchoolB.id,
    adminAToken: await login('p11_admin_a', 'TestPass123!'),
    teacherParentToken: await login('p11_tp', 'TestPass123!'),
    supervisorParentToken: await login('p11_sp', 'TestPass123!'),
    pureParentToken: await login('p11_parent', 'TestPass123!'),
    revokedUserId: revUser.id,
    revokedToken: await login('p11_revoked', 'TestPass123!'),
    multiSchoolToken: await login('p11_multi', 'TestPass123!'),
  };
});

after(async () => {
  await app?.close();
  await prisma.$disconnect();
});

test('1. Multi-role TEACHER+PARENT & SUPERVISOR+PARENT cannot escalate into child classroom', async () => {
  for (const tok of [fx.teacherParentToken, fx.supervisorParentToken]) {
    // Cannot view attendance of unlinked student in child's classroom -> 403
    const attOther = await http(
      'GET',
      `/api/attendance/student/${fx.stuOtherInClassBId}`,
      tok,
      fx.schoolAId,
    );
    assert.equal(attOther.status, 403);

    // CAN view attendance of own linked child -> 200
    const attOwn = await http(
      'GET',
      `/api/attendance/student/${fx.stuBInClassBId}`,
      tok,
      fx.schoolAId,
    );
    assert.equal(attOwn.status, 200);

    // Cannot record attendance in child's classroom -> 403
    const recAtt = await http(
      'POST',
      '/api/attendance/record',
      tok,
      fx.schoolAId,
      {
        classroomId: fx.classBId,
        date: '2026-12-05',
        records: [{ studentProfileId: fx.stuOtherInClassBId, status: 'PRESENT' }],
      },
    );
    assert.equal(recAtt.status, 403);

    // Cannot create homework in child's classroom -> 403
    const createHw = await http(
      'POST',
      '/api/homework',
      tok,
      fx.schoolAId,
      {
        classroomId: fx.classBId,
        title: 'Unauthorized HW',
        description: 'Should fail',
      },
    );
    assert.equal(createHw.status, 403);

    // In listClassroomHomework for child's classroom, sees ONLY own child's submission
    const hwList = await http(
      'GET',
      `/api/homework/classroom/${fx.classBId}`,
      tok,
      fx.schoolAId,
    );
    assert.equal(hwList.status, 200);
    const serialized = JSON.stringify(hwList.body);
    assert.equal(serialized.includes('CHILD_SUBMISSION'), true);
    assert.equal(serialized.includes('OTHER_STUDENT_SECRET_SUBMISSION'), false);
  }

  // TEACHER+PARENT listStudents returns ONLY assigned classA students, NOT classB
  const stuList = await http(
    'GET',
    '/api/school-admin/students',
    fx.teacherParentToken,
    fx.schoolAId,
  );
  assert.equal(stuList.status, 200);
  const ids = stuList.body.map((s: any) => s.id);
  assert.ok(ids.includes(fx.stuAId));
  assert.equal(ids.includes(fx.stuBInClassBId), false);
  assert.equal(ids.includes(fx.stuOtherInClassBId), false);
});

test('2. Revoked, multi-school, and unlinked student access checks', async () => {
  // Revoked membership -> 403
  const revRes = await http(
    'GET',
    '/api/school-admin/students',
    fx.revokedToken,
    fx.schoolAId,
  );
  assert.equal(revRes.status, 403);

  // Multi-school: active in A (200), inactive in B (403)
  const mA = await http(
    'GET',
    '/api/custom-fields?entityType=STUDENT',
    fx.multiSchoolToken,
    fx.schoolAId,
  );
  assert.equal(mA.status, 200);
  const mB = await http(
    'GET',
    '/api/custom-fields?entityType=STUDENT',
    fx.multiSchoolToken,
    fx.schoolBId,
  );
  assert.equal(mB.status, 403);

  // Pure parent cannot access unlinked student
  const unlinked = await http(
    'GET',
    `/api/attendance/student/${fx.stuOtherInClassBId}`,
    fx.pureParentToken,
    fx.schoolAId,
  );
  assert.equal(unlinked.status, 403);
});

test('3. Credential security: mustChangePassword enforcement & session invalidation on rotation', async () => {
  // Admin creates student -> mustChangePassword=true
  const created = await http(
    'POST',
    '/api/school-admin/students',
    fx.adminAToken,
    fx.schoolAId,
    { fullName: 'Temp Cred Student', classroomId: fx.classAId },
  );
  assert.equal(created.status, 201);
  const username = created.body.credentials.username;
  const tempPwd = created.body.credentials.temporaryPassword;
  const studentId = created.body.studentProfileId;

  const tempToken = await login(username, tempPwd);

  // While mustChangePassword=true, /auth/me works (200) but other APIs are blocked (403)
  const meBlockedCheck = await http('GET', '/api/auth/me', tempToken);
  assert.equal(meBlockedCheck.status, 200);
  assert.equal(meBlockedCheck.body.user.mustChangePassword, true);

  const blockedApi = await http(
    'GET',
    '/api/custom-fields?entityType=STUDENT',
    tempToken,
    fx.schoolAId,
  );
  assert.equal(blockedApi.status, 403);

  // User changes password -> returns new token & invalidates old tempToken
  const chg = await http('POST', '/api/auth/change-password', tempToken, undefined, {
    currentPassword: tempPwd,
    newPassword: 'NewSecurePassword!99',
  });
  assert.equal(chg.status, 201);
  assert.ok(chg.body.accessToken);

  // Old token is now invalidated (401)
  const oldMe = await http('GET', '/api/auth/me', tempToken);
  assert.equal(oldMe.status, 401);

  // Temp password can no longer be used to login
  const badLogin = await http('POST', '/api/auth/login', undefined, undefined, {
    username,
    password: tempPwd,
  });
  assert.equal(badLogin.status, 401);

  // New token works for API calls
  const newToken = chg.body.accessToken;
  const allowedApi = await http(
    'GET',
    '/api/custom-fields?entityType=STUDENT',
    newToken,
    fx.schoolAId,
  );
  assert.equal(allowedApi.status, 200);

  // Admin resets student password -> invalidates newToken & nulls initialPassword
  const reset = await http(
    'POST',
    `/api/school-admin/students/${studentId}/reset-password`,
    fx.adminAToken,
    fx.schoolAId,
    {},
  );
  assert.equal(reset.status, 201);
  assert.ok(reset.body.newPassword);

  const afterResetMe = await http('GET', '/api/auth/me', newToken);
  assert.equal(afterResetMe.status, 401);

  const dbStu = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    include: { user: true },
  });
  assert.equal(dbStu?.initialPassword, null);
  assert.equal(dbStu?.user.initialPassword, null);
  assert.equal(dbStu?.user.mustChangePassword, true);
});

test('4. Server-side student CSV export: authorization, showInExport, formula escaping & audit log', async () => {
  // Create ADMIN_ONLY exportable field, STAFF exportable field, and non-exportable field
  await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'هوية سرية',
    labelEn: 'admin_export_id',
    fieldType: 'TEXT',
    visibility: 'ADMIN_ONLY',
    showInExport: true,
  });
  await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'فصيلة',
    labelEn: 'staff_export_blood',
    fieldType: 'TEXT',
    visibility: 'STAFF',
    showInExport: true,
  });
  await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'ملاحظة غير مصدرة',
    labelEn: 'hidden_no_export',
    fieldType: 'TEXT',
    visibility: 'STAFF',
    showInExport: false,
  });

  await http('PATCH', `/api/school-admin/students/${fx.stuAId}`, fx.adminAToken, fx.schoolAId, {
    customFields: {
      admin_export_id: 'NAT-9999',
      staff_export_blood: '  +O_POS',
      hidden_no_export: 'NEVER_EXPORT_ME',
    },
  });

  // Parent cannot export -> 403
  const parentExp = await http(
    'GET',
    '/api/school-admin/students/export',
    fx.pureParentToken,
    fx.schoolAId,
  );
  assert.equal(parentExp.status, 403);

  // Teacher without students.export permission cannot export -> 403 (TSK-11-005D-1)
  const unpermittedTeacherExp = await http(
    'GET',
    '/api/school-admin/students/export',
    fx.teacherParentToken,
    fx.schoolAId,
  );
  assert.equal(unpermittedTeacherExp.status, 403);

  // Grant scoped teacher-parent a CustomRole with students.view + students.export, then re-login
  const exportRoleRes = await http('POST', '/api/custom-roles', fx.adminAToken, fx.schoolAId, {
    nameAr: 'تصدير الطلاب',
    nameEn: 'Student Exporter',
    permissions: ['students.view', 'students.export'],
  });
  assert.equal(exportRoleRes.status, 201);
  const teacherUser = await prisma.user.findUnique({
    where: { username: 'p11-tp' },
    select: { id: true },
  });
  const teacherMembership = await prisma.schoolMembership.findUnique({
    where: {
      userId_schoolId: {
        userId: teacherUser!.id,
        schoolId: fx.schoolAId,
      },
    },
    select: { id: true },
  });
  const grantExportRes = await http(
    'PATCH',
    `/api/school-admin/staff/${teacherMembership!.id}`,
    fx.adminAToken,
    fx.schoolAId,
    { customRoleIds: [exportRoleRes.body.id] },
  );
  assert.equal(grantExportRes.status, 200);
  const permittedTeacherToken = await login('p11-tp', 'TestPass123!');

  // Scoped Teacher+Parent with students.export exports -> sees ONLY classA student, STAFF exportable field, NOT admin_export_id, NOT hidden_no_export
  const teacherExp = await http(
    'GET',
    '/api/school-admin/students/export',
    permittedTeacherToken,
    fx.schoolAId,
  );
  assert.equal(teacherExp.status, 200);
  assert.equal(teacherExp.text.includes('P11-A1'), true);
  assert.equal(teacherExp.text.includes('P11-B1'), false);
  assert.equal(teacherExp.text.includes('NAT-9999'), false);
  assert.equal(teacherExp.text.includes('NEVER_EXPORT_ME'), false);
  // Formula injection neutralized on both fullName (=1+1 EvilName) and staff_export_blood (+O_POS)
  assert.equal(teacherExp.text.includes('"\'=1+1 EvilName"'), true);
  assert.equal(teacherExp.text.includes('"\'+O_POS"'), true);

  // Audit log recorded STUDENT_EXPORT_CSV
  const logs = await http('GET', '/api/audit-logs', fx.adminAToken, fx.schoolAId);
  assert.equal(logs.status, 200);
  const expLog = logs.body.find((l: any) => l.action === 'STUDENT_EXPORT_CSV');
  assert.ok(expLog);
  assert.equal(JSON.stringify(expLog).includes('NAT-9999'), false);
});

test('5. Concurrent custom field definition creation handles duplicate key race cleanly', async () => {
  const [c1, c2] = await Promise.all([
    http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
      entityType: 'STUDENT',
      labelAr: 'حقل متزامن',
      labelEn: 'concurrent_def',
      fieldType: 'TEXT',
    }),
    http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
      entityType: 'STUDENT',
      labelAr: 'حقل متزامن',
      labelEn: 'concurrent_def',
      fieldType: 'TEXT',
    }),
  ]);
  assert.equal(c1.status, 201);
  assert.equal(c2.status, 201);
  assert.notEqual(c1.body.key, c2.body.key);
});
