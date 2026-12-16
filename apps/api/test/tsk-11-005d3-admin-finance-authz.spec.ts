import { after, before, test } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { NestFactory } from '@nestjs/core';
import { BusEventType, ModuleKey, PledgeStatus, PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/school_saas_test?schema=public';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'isolated-test-jwt-secret-key';

import { AppModule } from '../src/app.module';
import { AuditLogController } from '../src/core/audit-log/audit-log.controller';
import { PERMISSIONS_KEY, ROLES_KEY } from '../src/core/decorators/roles.decorator';
import { SchoolAdminController } from '../src/core/school-admin/school-admin.controller';
import { FinanceController } from '../src/modules/finance/finance.controller';
import { TransportController } from '../src/modules/transport/transport.controller';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

let app: INestApplication;
let baseUrl = '';

interface AuthzFixture {
  schoolAId: string;
  schoolBId: string;
  classroomA1Id: string;
  subjectA1Id: string;
  studentA1ProfileId: string;
  studentA2ProfileId: string;
  busA1Id: string;
  pledgeA1Id: string;
  slotA1Id: string;
  slotA2Id: string;
  adminAToken: string;
  accountantAToken: string;
  transportSupAToken: string;
  auditReaderAToken: string;
  restrictedTeacherAToken: string;
  parentA1Token: string;
  studentA1Token: string;
  adminBToken: string;
}

let fx: AuthzFixture;

async function http(
  method: string,
  reqPath: string,
  token?: string,
  schoolId?: string,
  body?: unknown,
) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (schoolId) headers['x-school-id'] = schoolId;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${reqPath}`, {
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
  assert.equal(res.status, 201, `Login failed for ${username}`);
  return res.body.accessToken;
}

test('Metadata check: all TSK-11-005D-3 routes enforce @RequirePermission without staff @Roles bypass', () => {
  const staffRoles = new Set<SchoolRole>([
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  ]);

  const assertRouteProtected = (Ctrl: any, methodName: string) => {
    const handler = Ctrl.prototype[methodName];
    assert.equal(typeof handler, 'function', `Missing handler ${Ctrl.name}.${methodName}`);
    const routePath = Reflect.getMetadata(PATH_METADATA, handler);
    const reqMethod = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
    assert.ok(routePath !== undefined && reqMethod !== undefined, `Not a route: ${Ctrl.name}.${methodName}`);

    const perms = (Reflect.getMetadata(PERMISSIONS_KEY, handler) as string[] | undefined) ?? [];
    assert.ok(perms.length > 0, `${Ctrl.name}.${methodName} must declare @RequirePermission`);

    const roles = (Reflect.getMetadata(ROLES_KEY, handler) as SchoolRole[] | undefined) ?? [];
    const overlappingStaff = roles.filter((r) => staffRoles.has(r));
    assert.deepEqual(
      overlappingStaff,
      [],
      `${Ctrl.name}.${methodName} must not combine staff @Roles with @RequirePermission`,
    );
  };

  // 1. FinanceController (5 remaining routes)
  for (const m of [
    'createInstallments',
    'listPledges',
    'createPledge',
    'fulfillPledge',
    'checkDuePledgeAlerts',
  ]) {
    assertRouteProtected(FinanceController, m);
  }

  // 2. TransportController (all 8 routes, no class-level @Roles)
  const transportClassRoles =
    (Reflect.getMetadata(ROLES_KEY, TransportController) as SchoolRole[] | undefined) ?? [];
  assert.equal(transportClassRoles.length, 0, 'TransportController must not have class-level @Roles');
  for (const m of [
    'listBuses',
    'createBus',
    'updateBus',
    'deleteBus',
    'assignStudent',
    'unassignStudent',
    'recordTripEvent',
    'getStudentEvents',
  ]) {
    assertRouteProtected(TransportController, m);
  }

  // 3. AuditLogController (class-level @RequirePermission('audit_logs.view'), no staff @Roles bypass)
  const auditClassRoles =
    (Reflect.getMetadata(ROLES_KEY, AuditLogController) as SchoolRole[] | undefined) ?? [];
  assert.equal(auditClassRoles.length, 0, 'AuditLogController must not combine @Roles with @RequirePermission');
  const auditPerms =
    (Reflect.getMetadata(PERMISSIONS_KEY, AuditLogController) as string[] | undefined) ?? [];
  assert.ok(auditPerms.includes('audit_logs.view'), 'AuditLogController must require audit_logs.view');

  // 4. SchoolAdminController (25 academic/timetable/dashboard routes in scope)
  for (const m of [
    'getDashboardLayout',
    'saveDashboardLayout',
    'resetDashboardLayout',
    'getSmartAlerts',
    'createAcademicYear',
    'activateAcademicYear',
    'rolloverAcademicYear',
    'previewRolloverByGrades',
    'autoAssignUnassignedStudents',
    'createGrade',
    'createClassroom',
    'updateClassroom',
    'deleteClassroom',
    'listSubjects',
    'createSubject',
    'deleteSubject',
    'updateClassroomPeriods',
    'listTimetable',
    'createTimetableSlot',
    'updateTimetableSlot',
    'swapTimetableSlots',
    'deleteTimetableSlot',
    'listTeacherAssignments',
    'createTeacherAssignment',
    'deleteTeacherAssignment',
  ]) {
    assertRouteProtected(SchoolAdminController, m);
  }
});

before(async () => {
  await prisma.$connect();

  for (const key of [ModuleKey.FINANCE, ModuleKey.TRANSPORT]) {
    await prisma.moduleDefinition.upsert({
      where: { key },
      update: {},
      create: { key, nameAr: key, nameEn: key, monthlyPrice: 0 },
    });
  }

  const passwordHash = await bcrypt.hash('TestPass123!', 4);
  const tag = `005d3-${Date.now()}`;

  const schoolA = await prisma.school.create({
    data: { name: `School A ${tag}`, slug: `sa-${tag}`, code: `SA-${tag}`, isActive: true },
  });
  const schoolB = await prisma.school.create({
    data: { name: `School B ${tag}`, slug: `sb-${tag}`, code: `SB-${tag}`, isActive: true },
  });

  await prisma.schoolModule.createMany({
    data: [
      { schoolId: schoolA.id, moduleKey: ModuleKey.FINANCE, isActive: true },
      { schoolId: schoolA.id, moduleKey: ModuleKey.TRANSPORT, isActive: true },
      { schoolId: schoolB.id, moduleKey: ModuleKey.FINANCE, isActive: true },
      { schoolId: schoolB.id, moduleKey: ModuleKey.TRANSPORT, isActive: true },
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
  const classroomA1 = await prisma.classroom.create({
    data: {
      schoolId: schoolA.id,
      academicYearId: yearA.id,
      gradeId: gradeA1.id,
      name: 'Class A1',
    },
  });
  const classroomA2 = await prisma.classroom.create({
    data: {
      schoolId: schoolA.id,
      academicYearId: yearA.id,
      gradeId: gradeA2.id,
      name: 'Class A2',
    },
  });
  const subjectA1 = await prisma.subject.create({
    data: { schoolId: schoolA.id, name: `Physics-${tag}` },
  });

  const createMember = async (
    username: string,
    fullName: string,
    schoolId: string,
    role: SchoolRole,
  ) => {
    const user = await prisma.user.create({
      data: { username: `${username}_${tag}`, fullName, passwordHash },
    });
    const membership = await prisma.schoolMembership.create({
      data: {
        schoolId,
        userId: user.id,
        roles: { create: [{ role }] },
      },
    });
    return { user, membership };
  };

  const assignCustomRole = async (
    schoolId: string,
    membershipId: string,
    roleName: string,
    permissions: string[],
  ) => {
    const role = await prisma.customRole.create({
      data: {
        schoolId,
        nameAr: roleName,
        nameEn: roleName,
        permissions,
        isActive: true,
      },
    });
    await prisma.schoolMembershipCustomRole.create({
      data: { membershipId, customRoleId: role.id },
    });
  };

  const adminA = await createMember('admin_a', 'Admin A', schoolA.id, SchoolRole.SCHOOL_ADMIN);
  const accountantA = await createMember('acc_a', 'Accountant A', schoolA.id, SchoolRole.TEACHER);
  const transportSupA = await createMember(
    'tsup_a',
    'Transport Sup A',
    schoolA.id,
    SchoolRole.SUPERVISOR,
  );
  const auditReaderA = await createMember('audit_a', 'Audit A', schoolA.id, SchoolRole.TEACHER);
  const restrictedTeacherA = await createMember(
    'rteach_a',
    'Restricted Teacher A',
    schoolA.id,
    SchoolRole.TEACHER,
  );
  const stuA1 = await createMember('stu_a1', 'Student A1', schoolA.id, SchoolRole.STUDENT);
  const stuA2 = await createMember('stu_a2', 'Student A2', schoolA.id, SchoolRole.STUDENT);
  const parentA1 = await createMember('parent_a1', 'Parent A1', schoolA.id, SchoolRole.PARENT);
  const adminB = await createMember('admin_b', 'Admin B', schoolB.id, SchoolRole.SCHOOL_ADMIN);

  await assignCustomRole(schoolA.id, accountantA.membership.id, `Accountant-${tag}`, [
    'finance.view',
    'finance.invoices.manage',
    'finance.payments.record',
    'transport.view',
    'overview.view',
  ]);
  await assignCustomRole(schoolA.id, auditReaderA.membership.id, `Auditor-${tag}`, [
    'audit_logs.view',
  ]);
  await assignCustomRole(schoolA.id, restrictedTeacherA.membership.id, `Restricted-${tag}`, [
    'academic.view',
    'timetable.view',
  ]);

  await prisma.supervisorScope.create({
    data: { membershipId: transportSupA.membership.id, gradeId: gradeA1.id },
  });

  const stuProfileA1 = await prisma.studentProfile.create({
    data: {
      schoolId: schoolA.id,
      userId: stuA1.user.id,
      classroomId: classroomA1.id,
      academicCode: `STU-A1-${tag}`,
      parentInviteCode: `PAR-A1-${tag}`,
      birthDate: '2015-01-01',
    },
  });
  const stuProfileA2 = await prisma.studentProfile.create({
    data: {
      schoolId: schoolA.id,
      userId: stuA2.user.id,
      classroomId: classroomA2.id,
      academicCode: `STU-A2-${tag}`,
      parentInviteCode: `PAR-A2-${tag}`,
      birthDate: '2015-01-01',
    },
  });
  await prisma.parentStudentLink.create({
    data: {
      schoolId: schoolA.id,
      parentUserId: parentA1.user.id,
      studentProfileId: stuProfileA1.id,
    },
  });

  const busA1 = await prisma.bus.create({
    data: {
      schoolId: schoolA.id,
      plateNumber: `BUS-${tag}`,
      routeName: 'North Route',
      driverName: 'Driver A',
    },
  });
  await prisma.busAssignment.createMany({
    data: [
      { busId: busA1.id, studentProfileId: stuProfileA1.id, stopName: 'Stop 1' },
      { busId: busA1.id, studentProfileId: stuProfileA2.id, stopName: 'Stop 2' },
    ],
  });

  const pledgeA1 = await prisma.exitPledge.create({
    data: {
      schoolId: schoolA.id,
      studentProfileId: stuProfileA1.id,
      remainingAmount: 500,
      dueDate: new Date(Date.now() + 86_400_000),
      status: PledgeStatus.OPEN,
    },
  });

  const slotA1 = await prisma.timetableSlot.create({
    data: {
      schoolId: schoolA.id,
      classroomId: classroomA1.id,
      subjectId: subjectA1.id,
      dayOfWeek: 0,
      startTime: '08:00',
      endTime: '08:45',
    },
  });
  const slotA2 = await prisma.timetableSlot.create({
    data: {
      schoolId: schoolA.id,
      classroomId: classroomA1.id,
      subjectId: subjectA1.id,
      dayOfWeek: 0,
      startTime: '09:00',
      endTime: '09:45',
    },
  });

  app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.listen(0);
  const addr = app.getHttpServer().address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;

  fx = {
    schoolAId: schoolA.id,
    schoolBId: schoolB.id,
    classroomA1Id: classroomA1.id,
    subjectA1Id: subjectA1.id,
    studentA1ProfileId: stuProfileA1.id,
    studentA2ProfileId: stuProfileA2.id,
    busA1Id: busA1.id,
    pledgeA1Id: pledgeA1.id,
    slotA1Id: slotA1.id,
    slotA2Id: slotA2.id,
    adminAToken: await login(adminA.user.username, 'TestPass123!'),
    accountantAToken: await login(accountantA.user.username, 'TestPass123!'),
    transportSupAToken: await login(transportSupA.user.username, 'TestPass123!'),
    auditReaderAToken: await login(auditReaderA.user.username, 'TestPass123!'),
    restrictedTeacherAToken: await login(restrictedTeacherA.user.username, 'TestPass123!'),
    parentA1Token: await login(parentA1.user.username, 'TestPass123!'),
    studentA1Token: await login(stuA1.user.username, 'TestPass123!'),
    adminBToken: await login(adminB.user.username, 'TestPass123!'),
  };
});

after(async () => {
  await app?.close();
  if (fx?.schoolAId || fx?.schoolBId) {
    const ids = [fx.schoolAId, fx.schoolBId].filter(Boolean);
    await prisma.school.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

test('AC-005D3-01 (Negative): Missing permissions and CustomRole bypass attempts return 403', async () => {
  const denied = [
    // Restricted TEACHER (only academic.view + timetable.view) cannot bypass via TEACHER role
    http('PUT', '/api/school-admin/dashboard-layout', fx.restrictedTeacherAToken, fx.schoolAId, {
      widgets: [],
    }),
    http('GET', '/api/school-admin/alerts', fx.restrictedTeacherAToken, fx.schoolAId),
    http('POST', '/api/school-admin/subjects', fx.restrictedTeacherAToken, fx.schoolAId, {
      name: 'Blocked Subject',
    }),
    http('POST', '/api/school-admin/timetable/swap', fx.restrictedTeacherAToken, fx.schoolAId, {
      slotAId: fx.slotA1Id,
      slotBId: fx.slotA2Id,
    }),
    // Supervisor without finance / audit / transport.manage denied
    http('GET', '/api/audit-logs', fx.transportSupAToken, fx.schoolAId),
    http('GET', '/api/finance/pledges', fx.transportSupAToken, fx.schoolAId),
    http('PATCH', `/api/finance/pledges/${fx.pledgeA1Id}/fulfill`, fx.transportSupAToken, fx.schoolAId),
    http('POST', '/api/transport/buses', fx.transportSupAToken, fx.schoolAId, {
      plateNumber: 'X-999',
      routeName: 'Blocked',
      driverName: 'Nobody',
    }),
    // Accountant without audit / transport.events / timetable.manage denied
    http('GET', '/api/audit-logs', fx.accountantAToken, fx.schoolAId),
    http('POST', `/api/transport/buses/${fx.busA1Id}/events`, fx.accountantAToken, fx.schoolAId, {
      studentProfileId: fx.studentA1ProfileId,
      eventType: BusEventType.BOARDED,
    }),
    http('POST', '/api/school-admin/timetable/swap', fx.accountantAToken, fx.schoolAId, {
      slotAId: fx.slotA1Id,
      slotBId: fx.slotA2Id,
    }),
    // Parent & Student denied on staff-only endpoints
    http('POST', '/api/finance/invoices/installments', fx.parentA1Token, fx.schoolAId, {
      studentProfileId: fx.studentA1ProfileId,
      installments: [{ title: 'Term 1', amount: 100, dueDate: new Date().toISOString() }],
    }),
    http('GET', '/api/finance/pledges', fx.parentA1Token, fx.schoolAId),
    http('POST', `/api/transport/buses/${fx.busA1Id}/events`, fx.studentA1Token, fx.schoolAId, {
      studentProfileId: fx.studentA1ProfileId,
      eventType: BusEventType.BOARDED,
    }),
    http('GET', '/api/audit-logs', fx.parentA1Token, fx.schoolAId),
    http('POST', '/api/school-admin/subjects', fx.studentA1Token, fx.schoolAId, {
      name: 'Student Subject',
    }),
  ];

  const results = await Promise.all(denied);
  for (const res of results) {
    assert.equal(res.status, 403, `Expected 403, got ${res.status}: ${JSON.stringify(res.body)}`);
  }
});

test('AC-005D3-02 (Positive): Authorized finance, transport, audit, academic, and PARENT/STUDENT flows succeed', async () => {
  const instRes = await http('POST', '/api/finance/invoices/installments', fx.accountantAToken, fx.schoolAId, {
    studentProfileId: fx.studentA1ProfileId,
    installments: [{ title: 'Q1 Fee', amount: 250, dueDate: new Date(Date.now() + 86_400_000).toISOString() }],
  });
  assert.equal(instRes.status, 201);

  const listPledges = await http('GET', '/api/finance/pledges', fx.accountantAToken, fx.schoolAId);
  assert.equal(listPledges.status, 200);

  const fulfillRes = await http(
    'PATCH',
    `/api/finance/pledges/${fx.pledgeA1Id}/fulfill`,
    fx.accountantAToken,
    fx.schoolAId,
  );
  assert.equal(fulfillRes.status, 200);

  const busEvent = await http(
    'POST',
    `/api/transport/buses/${fx.busA1Id}/events`,
    fx.transportSupAToken,
    fx.schoolAId,
    { studentProfileId: fx.studentA1ProfileId, eventType: BusEventType.BOARDED },
  );
  assert.equal(busEvent.status, 201);

  const swapRes = await http('POST', '/api/school-admin/timetable/swap', fx.transportSupAToken, fx.schoolAId, {
    slotAId: fx.slotA1Id,
    slotBId: fx.slotA2Id,
  });
  assert.equal(swapRes.status, 201);

  const auditRes = await http('GET', '/api/audit-logs', fx.auditReaderAToken, fx.schoolAId);
  assert.equal(auditRes.status, 200);

  const layoutSave = await http('PUT', '/api/school-admin/dashboard-layout', fx.adminAToken, fx.schoolAId, {
    widgets: [],
  });
  assert.equal(layoutSave.status, 200);

  // PARENT & STUDENT legitimate transport & timetable reads
  const parentBuses = await http('GET', '/api/transport/buses', fx.parentA1Token, fx.schoolAId);
  assert.equal(parentBuses.status, 200);
  assert.ok(Array.isArray(parentBuses.body) && parentBuses.body.length === 1);
  // Parent only sees linked child (studentA1), NOT unlinked studentA2
  const assignments = parentBuses.body[0].assignments as Array<{ studentProfileId: string }>;
  assert.ok(assignments.some((a) => a.studentProfileId === fx.studentA1ProfileId));
  assert.ok(!assignments.some((a) => a.studentProfileId === fx.studentA2ProfileId));

  const parentEvents = await http(
    'GET',
    `/api/transport/student/${fx.studentA1ProfileId}/events`,
    fx.parentA1Token,
    fx.schoolAId,
  );
  assert.equal(parentEvents.status, 200);

  const stuTimetable = await http('GET', '/api/school-admin/timetable', fx.studentA1Token, fx.schoolAId);
  assert.equal(stuTimetable.status, 200);
});

test('AC-005D3-03 (Resource Scope & Tenant Isolation): Unlinked child and cross-school access denied with zero mutations', async () => {
  const unlinkedBusEvents = await http(
    'GET',
    `/api/transport/student/${fx.studentA2ProfileId}/events`,
    fx.parentA1Token,
    fx.schoolAId,
  );
  assert.equal(unlinkedBusEvents.status, 403);

  const forgedHeader = await http('GET', '/api/finance/pledges', fx.adminBToken, fx.schoolAId);
  assert.equal(forgedHeader.status, 403);

  const crossSchool = [
    http('GET', `/api/transport/student/${fx.studentA1ProfileId}/events`, fx.adminBToken, fx.schoolBId),
    http('PATCH', `/api/finance/pledges/${fx.pledgeA1Id}/fulfill`, fx.adminBToken, fx.schoolBId),
    http('PATCH', `/api/transport/buses/${fx.busA1Id}`, fx.adminBToken, fx.schoolBId, {
      routeName: 'Hacked Route',
    }),
    http('PATCH', `/api/school-admin/classrooms/${fx.classroomA1Id}`, fx.adminBToken, fx.schoolBId, {
      name: 'Hacked Class',
    }),
  ];

  const results = await Promise.all(crossSchool);
  for (const res of results) {
    assert.ok(
      res.status === 403 || res.status === 404,
      `Expected 403 or 404 for cross-school access, got ${res.status}`,
    );
  }

  // deleteMany-based deleteSubject returns 200 but must delete 0 rows across schools
  await http('DELETE', `/api/school-admin/subjects/${fx.subjectA1Id}`, fx.adminBToken, fx.schoolBId);
  const subjectAfter = await prisma.subject.findUnique({ where: { id: fx.subjectA1Id } });
  assert.ok(subjectAfter, 'Cross-school DELETE /subjects must not delete School A subject');

  const busAfter = await prisma.bus.findUnique({ where: { id: fx.busA1Id } });
  assert.equal(busAfter?.routeName, 'North Route', 'Cross-school PATCH must not mutate Bus');
});
