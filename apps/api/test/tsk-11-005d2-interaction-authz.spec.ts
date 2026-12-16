import { after, before, test } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { NestFactory } from '@nestjs/core';
import { ModuleKey, PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/school_saas_test?schema=public';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'isolated-test-jwt-secret-key';

import { AppModule } from '../src/app.module';
import { PERMISSIONS_KEY, ROLES_KEY } from '../src/core/decorators/roles.decorator';
import { AttendanceController } from '../src/modules/attendance/attendance.controller';
import { CommunicationController } from '../src/modules/communication/communication.controller';
import { GroupsController } from '../src/modules/groups/groups.controller';
import { HomeworkController } from '../src/modules/homework/homework.controller';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

let app: INestApplication;
let baseUrl = '';

interface AuthzFixture {
  schoolAId: string;
  schoolBId: string;
  classroomA1Id: string;
  classroomA2Id: string;
  studentA1ProfileId: string;
  studentA2ProfileId: string;
  homeworkA1Id: string;
  groupA1Id: string;
  postA1Id: string;
  convA1Id: string;
  teacherAUserId: string;
  adminAToken: string;
  teacherAToken: string;
  restrictedTeacherAToken: string;
  supervisorAToken: string;
  studentA1Token: string;
  studentA2Token: string;
  parentA1Token: string;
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

test('Metadata check: all TSK-11-005D-2 routes enforce @RequirePermission without staff @Roles bypass', () => {
  const controllers = [
    AttendanceController,
    HomeworkController,
    GroupsController,
    CommunicationController,
  ];
  const staffRoles = new Set<SchoolRole>([
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  ]);

  let totalRoutes = 0;

  for (const Ctrl of controllers) {
    const classRoles = (Reflect.getMetadata(ROLES_KEY, Ctrl) as SchoolRole[] | undefined) ?? [];
    assert.equal(
      classRoles.length,
      0,
      `${Ctrl.name} must not define class-level @Roles that could bypass @RequirePermission`,
    );

    const proto = Ctrl.prototype;
    for (const key of Object.getOwnPropertyNames(proto)) {
      if (key === 'constructor') continue;
      const handler = proto[key];
      if (typeof handler !== 'function') continue;
      const routePath = Reflect.getMetadata(PATH_METADATA, handler);
      const reqMethod = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
      if (routePath === undefined || reqMethod === undefined) continue;

      totalRoutes += 1;
      const perms = (Reflect.getMetadata(PERMISSIONS_KEY, handler) as string[] | undefined) ?? [];
      const roles = (Reflect.getMetadata(ROLES_KEY, handler) as SchoolRole[] | undefined) ?? [];

      // Either @RequirePermission is declared, or the route is explicitly restricted to STUDENT/TEACHER only
      assert.ok(
        perms.length > 0 ||
          (roles.length > 0 &&
            roles.every((r) => r === SchoolRole.STUDENT || r === SchoolRole.TEACHER)),
        `${Ctrl.name}.${key} must declare @RequirePermission or explicit single-role guard`,
      );

      // Prevent RolesGuard OR-logic bypass: never combine staff @Roles with @RequirePermission
      if (perms.length > 0) {
        const overlappingStaff = roles.filter((r) => staffRoles.has(r));
        assert.deepEqual(
          overlappingStaff,
          [],
          `${Ctrl.name}.${key} must not include staff roles in @Roles alongside @RequirePermission`,
        );
      }
    }
  }

  assert.equal(totalRoutes, 49, 'Expected 49 routes across the 4 controllers');
});

before(async () => {
  await prisma.$connect();

  const passwordHash = await bcrypt.hash('TestPass123!', 4);
  const tag = `005d2-${Date.now()}`;

  const schoolA = await prisma.school.create({
    data: { name: `School A ${tag}`, slug: `sa-${tag}`, code: `SA-${tag}`, isActive: true },
  });
  const schoolB = await prisma.school.create({
    data: { name: `School B ${tag}`, slug: `sb-${tag}`, code: `SB-${tag}`, isActive: true },
  });

  await prisma.schoolModule.createMany({
    data: [
      { schoolId: schoolA.id, moduleKey: ModuleKey.ATTENDANCE, isActive: true },
      { schoolId: schoolA.id, moduleKey: ModuleKey.HOMEWORK, isActive: true },
      { schoolId: schoolA.id, moduleKey: ModuleKey.GROUPS, isActive: true },
      { schoolId: schoolA.id, moduleKey: ModuleKey.COMMUNICATION, isActive: true },
      { schoolId: schoolB.id, moduleKey: ModuleKey.ATTENDANCE, isActive: true },
      { schoolId: schoolB.id, moduleKey: ModuleKey.HOMEWORK, isActive: true },
      { schoolId: schoolB.id, moduleKey: ModuleKey.GROUPS, isActive: true },
      { schoolId: schoolB.id, moduleKey: ModuleKey.COMMUNICATION, isActive: true },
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

  const adminA = await createMember('admin_a', 'Admin A', schoolA.id, SchoolRole.SCHOOL_ADMIN);
  const teacherA = await createMember('teacher_a', 'Teacher A', schoolA.id, SchoolRole.TEACHER);
  const restrictedTeacherA = await createMember(
    'rteacher_a',
    'Restricted Teacher A',
    schoolA.id,
    SchoolRole.TEACHER,
  );
  const supervisorA = await createMember(
    'sup_a',
    'Supervisor A',
    schoolA.id,
    SchoolRole.SUPERVISOR,
  );
  const stuA1 = await createMember('stu_a1', 'Student A1', schoolA.id, SchoolRole.STUDENT);
  const stuA2 = await createMember('stu_a2', 'Student A2', schoolA.id, SchoolRole.STUDENT);
  const parentA1 = await createMember('parent_a1', 'Parent A1', schoolA.id, SchoolRole.PARENT);
  const adminB = await createMember('admin_b', 'Admin B', schoolB.id, SchoolRole.SCHOOL_ADMIN);

  // Assign restricted CustomRole (read-only + communication.use, no write/manage permissions)
  const readOnlyRole = await prisma.customRole.create({
    data: {
      schoolId: schoolA.id,
      nameAr: `معلم قراءة فقط ${tag}`,
      nameEn: `ReadOnlyTeacher-${tag}`,
      permissions: [
        'attendance.view',
        'homework.view',
        'grades.view',
        'groups.view',
        'communication.use',
      ],
      isActive: true,
    },
  });
  await prisma.schoolMembershipCustomRole.create({
    data: {
      membershipId: restrictedTeacherA.membership.id,
      customRoleId: readOnlyRole.id,
    },
  });

  // Scope teacherA & restrictedTeacherA to classroomA1 (homeroom + Math), supervisorA to gradeA1
  await prisma.classroom.update({
    where: { id: classroomA1.id },
    data: { homeroomTeacherId: teacherA.user.id },
  });
  const mathSubject = await prisma.subject.create({
    data: { schoolId: schoolA.id, name: 'Math' },
  });
  await prisma.teacherSubjectAssignment.createMany({
    data: [
      {
        schoolId: schoolA.id,
        teacherUserId: teacherA.user.id,
        classroomId: classroomA1.id,
        subjectId: mathSubject.id,
      },
      {
        schoolId: schoolA.id,
        teacherUserId: restrictedTeacherA.user.id,
        classroomId: classroomA1.id,
        subjectId: mathSubject.id,
      },
    ],
  });
  await prisma.supervisorScope.create({
    data: {
      membershipId: supervisorA.membership.id,
      gradeId: gradeA1.id,
    },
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

  const homeworkA1 = await prisma.homework.create({
    data: {
      schoolId: schoolA.id,
      classroomId: classroomA1.id,
      teacherId: teacherA.user.id,
      title: 'Algebra Sheet 1',
      description: 'Solve Q1-Q5',
      dueDate: new Date(Date.now() + 86_400_000),
    },
  });

  const groupA1 = await prisma.group.create({
    data: {
      schoolId: schoolA.id,
      classroomId: classroomA1.id,
      name: 'Class A1 Group',
      parentsVisible: true,
      members: {
        create: [
          { userId: teacherA.user.id, canPost: true },
          { userId: stuA1.user.id, canPost: false },
        ],
      },
    },
  });
  const postA1 = await prisma.groupPost.create({
    data: {
      schoolId: schoolA.id,
      groupId: groupA1.id,
      authorId: teacherA.user.id,
      content: 'Welcome to Class A1',
      allowComments: true,
    },
  });

  const convA1 = await prisma.conversation.create({
    data: {
      schoolId: schoolA.id,
      participants: {
        create: [{ userId: teacherA.user.id }, { userId: parentA1.user.id }],
      },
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
    classroomA2Id: classroomA2.id,
    studentA1ProfileId: stuProfileA1.id,
    studentA2ProfileId: stuProfileA2.id,
    homeworkA1Id: homeworkA1.id,
    groupA1Id: groupA1.id,
    postA1Id: postA1.id,
    convA1Id: convA1.id,
    teacherAUserId: teacherA.user.id,
    adminAToken: await login(adminA.user.username, 'TestPass123!'),
    teacherAToken: await login(teacherA.user.username, 'TestPass123!'),
    restrictedTeacherAToken: await login(restrictedTeacherA.user.username, 'TestPass123!'),
    supervisorAToken: await login(supervisorA.user.username, 'TestPass123!'),
    studentA1Token: await login(stuA1.user.username, 'TestPass123!'),
    studentA2Token: await login(stuA2.user.username, 'TestPass123!'),
    parentA1Token: await login(parentA1.user.username, 'TestPass123!'),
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

test('AC-005D2-01 (Negative): CustomRole without write permissions cannot bypass via TEACHER role', async () => {
  const checks = [
    http('POST', '/api/attendance/record', fx.restrictedTeacherAToken, fx.schoolAId, {
      classroomId: fx.classroomA1Id,
      date: '2026-12-17',
      entries: [{ studentProfileId: fx.studentA1ProfileId, status: 'PRESENT' }],
    }),
    http('POST', '/api/attendance/behavior', fx.restrictedTeacherAToken, fx.schoolAId, {
      studentProfileId: fx.studentA1ProfileId,
      type: 'POSITIVE',
      title: 'Good',
    }),
    http('POST', '/api/homework', fx.restrictedTeacherAToken, fx.schoolAId, {
      classroomId: fx.classroomA1Id,
      title: 'Blocked HW',
      description: 'Blocked desc',
      dueDate: new Date(Date.now() + 86_400_000).toISOString(),
    }),
    http('POST', '/api/homework/grades', fx.restrictedTeacherAToken, fx.schoolAId, {
      studentProfileId: fx.studentA1ProfileId,
      subjectName: 'Math',
      term: 'T1',
      title: 'Quiz',
      score: 9,
      maxScore: 10,
    }),
    http('POST', `/api/groups/${fx.groupA1Id}/posts`, fx.restrictedTeacherAToken, fx.schoolAId, {
      content: 'Should be blocked',
    }),
    http('POST', '/api/groups', fx.restrictedTeacherAToken, fx.schoolAId, {
      name: 'Blocked Group',
      classroomId: fx.classroomA1Id,
    }),
    http(
      'POST',
      `/api/groups/posts/${fx.postA1Id}/comments`,
      fx.restrictedTeacherAToken,
      fx.schoolAId,
      { content: 'Read-only CustomRole comment should be blocked' },
    ),
  ];

  const results = await Promise.all(checks);
  for (const res of results) {
    assert.equal(res.status, 403, `Expected 403, got ${res.status}: ${JSON.stringify(res.body)}`);
  }
});

test('AC-005D2-01 (Negative): SUPERVISOR, STUDENT, PARENT, TEACHER denied on unauthorized routes', async () => {
  const denied = [
    // Supervisor lacks homework.manage, grades.manage, grades.config
    http('POST', '/api/homework', fx.supervisorAToken, fx.schoolAId, {
      classroomId: fx.classroomA1Id,
      title: 'Sup HW',
      description: 'Sup desc',
      dueDate: new Date(Date.now() + 86_400_000).toISOString(),
    }),
    http('POST', '/api/homework/grades', fx.supervisorAToken, fx.schoolAId, {
      studentProfileId: fx.studentA1ProfileId,
      subjectName: 'Math',
      term: 'T1',
      title: 'Sup Quiz',
      score: 8,
      maxScore: 10,
    }),
    // Teacher cannot submit homework or edit grading-config
    http('POST', `/api/homework/${fx.homeworkA1Id}/submit`, fx.teacherAToken, fx.schoolAId, {
      content: 'Teacher submit',
    }),
    http('PUT', '/api/homework/grading-config', fx.teacherAToken, fx.schoolAId, {
      terms: [{ key: 'T1', labelAr: 'الأول', weight: 100 }],
    }),
    // Student & Parent denied on staff-only routes
    http('POST', '/api/attendance/record', fx.studentA1Token, fx.schoolAId, {
      classroomId: fx.classroomA1Id,
      date: '2026-12-17',
      entries: [{ studentProfileId: fx.studentA1ProfileId, status: 'PRESENT' }],
    }),
    http('GET', `/api/attendance/classroom/${fx.classroomA1Id}`, fx.parentA1Token, fx.schoolAId),
    http('POST', `/api/groups/${fx.groupA1Id}/posts`, fx.parentA1Token, fx.schoolAId, {
      content: 'Parent post',
    }),
    http('GET', '/api/communication/teacher-settings', fx.parentA1Token, fx.schoolAId),
  ];

  const results = await Promise.all(denied);
  for (const res of results) {
    assert.equal(res.status, 403, `Expected 403, got ${res.status}: ${JSON.stringify(res.body)}`);
  }
});

test('AC-005D2-02 (Positive): Authorized TEACHER, STUDENT, and PARENT flows succeed', async () => {
  const recAtt = await http('POST', '/api/attendance/record', fx.teacherAToken, fx.schoolAId, {
    classroomId: fx.classroomA1Id,
    date: '2026-12-17',
    entries: [{ studentProfileId: fx.studentA1ProfileId, status: 'PRESENT' }],
  });
  assert.equal(recAtt.status, 201);

  const createGrade = await http('POST', '/api/homework/grades', fx.teacherAToken, fx.schoolAId, {
    studentProfileId: fx.studentA1ProfileId,
    subjectName: 'Math',
    term: 'T1',
    title: 'Midterm',
    score: 18,
    maxScore: 20,
  });
  assert.equal(createGrade.status, 201);

  const stuSubmit = await http(
    'POST',
    `/api/homework/${fx.homeworkA1Id}/submit`,
    fx.studentA1Token,
    fx.schoolAId,
    { content: 'My answers' },
  );
  assert.equal(stuSubmit.status, 201);

  const parentAtt = await http(
    'GET',
    `/api/attendance/student/${fx.studentA1ProfileId}`,
    fx.parentA1Token,
    fx.schoolAId,
  );
  assert.equal(parentAtt.status, 200);

  const parentGroups = await http('GET', '/api/groups', fx.parentA1Token, fx.schoolAId);
  assert.equal(parentGroups.status, 200);
  assert.ok(Array.isArray(parentGroups.body) && parentGroups.body.some((g: any) => g.id === fx.groupA1Id));

  const stuComment = await http(
    'POST',
    `/api/groups/posts/${fx.postA1Id}/comments`,
    fx.studentA1Token,
    fx.schoolAId,
    { content: 'Thank you teacher' },
  );
  assert.equal(stuComment.status, 201);

  const parentConv = await http(
    'POST',
    '/api/communication/conversations',
    fx.parentA1Token,
    fx.schoolAId,
    { targetUserId: fx.teacherAUserId },
  );
  assert.equal(parentConv.status, 201);
});

test('AC-005D2-03 (Resource Scope): Unassigned classroom, unlinked child, and non-member access denied', async () => {
  const denied = [
    http('GET', `/api/attendance/classroom/${fx.classroomA2Id}`, fx.teacherAToken, fx.schoolAId),
    http('GET', `/api/homework/classroom/${fx.classroomA2Id}`, fx.teacherAToken, fx.schoolAId),
    http('GET', `/api/attendance/student/${fx.studentA2ProfileId}`, fx.parentA1Token, fx.schoolAId),
    http(
      'GET',
      `/api/homework/grades/student/${fx.studentA2ProfileId}`,
      fx.parentA1Token,
      fx.schoolAId,
    ),
    http('POST', `/api/homework/${fx.homeworkA1Id}/submit`, fx.studentA2Token, fx.schoolAId, {
      content: 'Wrong class',
    }),
    http('PATCH', `/api/groups/posts/${fx.postA1Id}`, fx.parentA1Token, fx.schoolAId, {
      content: 'Edited by parent',
    }),
    http(
      'GET',
      `/api/communication/conversations/${fx.convA1Id}/messages`,
      fx.studentA2Token,
      fx.schoolAId,
    ),
  ];

  const results = await Promise.all(denied);
  for (const res of results) {
    assert.equal(res.status, 403, `Expected 403, got ${res.status}: ${JSON.stringify(res.body)}`);
  }
});

test('AC-005D2-04 (Tenant Isolation): Cross-school header forgery and resource access denied', async () => {
  const forgedHeader = await http(
    'GET',
    `/api/attendance/classroom/${fx.classroomA1Id}`,
    fx.adminBToken,
    fx.schoolAId,
  );
  assert.equal(forgedHeader.status, 403);

  const crossSchoolReads = [
    http('GET', `/api/attendance/classroom/${fx.classroomA1Id}`, fx.adminBToken, fx.schoolBId),
    http('GET', `/api/homework/classroom/${fx.classroomA1Id}`, fx.adminBToken, fx.schoolBId),
    http('GET', `/api/groups/${fx.groupA1Id}/posts`, fx.adminBToken, fx.schoolBId),
    http(
      'GET',
      `/api/communication/conversations/${fx.convA1Id}/messages`,
      fx.adminBToken,
      fx.schoolBId,
    ),
  ];

  const results = await Promise.all(crossSchoolReads);
  for (const res of results) {
    assert.ok(
      res.status === 403 || res.status === 404,
      `Expected 403 or 404 for cross-school access, got ${res.status}`,
    );
  }
});
