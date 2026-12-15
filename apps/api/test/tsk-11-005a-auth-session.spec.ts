import { after, before, test } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ModuleKey, PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { Socket } from 'socket.io';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/school_saas_test?schema=public';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'isolated-test-jwt-secret-key';

import { AppModule } from '../src/app.module';
import { AuditLogService } from '../src/core/audit-log/audit-log.service';
import { notifySchoolDeactivated } from '../src/core/auth/session-revocation';
import { CustomRolesService } from '../src/core/roles/custom-roles.service';
import { CommunicationGateway } from '../src/modules/communication/communication.gateway';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

let app: INestApplication;
let baseUrl = '';
let gateway: CommunicationGateway;

const suffix = `t005a_${Date.now()}`;
let schoolAId = '';
let schoolBId = '';
let superAdminId = '';
let superAdminToken = '';
let adminAId = '';
let adminAToken = '';
let staffAId = '';
let staffAMembershipId = '';
let ministryUserId = '';
let multiSchoolUserId = '';
let convAId = '';
let convBId = '';
let groupBId = '';
let studentAInviteCode = '';
let studentBInviteCode = '';

const createdUserIds: string[] = [];
const createdSchoolIds: string[] = [];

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

async function login(username: string, password: string) {
  const res = await http('POST', '/api/auth/login', undefined, undefined, {
    username,
    password,
  });
  assert.equal(res.status, 201, `Login failed for ${username}: ${JSON.stringify(res.body)}`);
  return res.body.accessToken as string;
}

class InMemorySocketHub {
  private readonly sockets = new Set<{
    socket: Socket;
    rooms: Set<string>;
    events: Array<{ event: string; payload: unknown }>;
    disconnected: boolean;
  }>();

  createMockSocket(token: string, schoolId?: string) {
    const entry = {
      rooms: new Set<string>(),
      events: [] as Array<{ event: string; payload: unknown }>,
      disconnected: false,
      socket: null as unknown as Socket,
    };

    entry.socket = {
      handshake: {
        auth: schoolId ? { token, schoolId } : { token },
        headers: {},
      },
      data: {},
      join: (room: string) => {
        entry.rooms.add(room);
      },
      leave: (room: string) => {
        entry.rooms.delete(room);
      },
      disconnect: () => {
        entry.disconnected = true;
        entry.rooms.clear();
      },
      emit: (event: string, payload: unknown) => {
        entry.events.push({ event, payload });
      },
    } as unknown as Socket;

    this.sockets.add(entry);
    return entry;
  }

  asGatewayServer() {
    return {
      fetchSockets: async () => {
        const active: Socket[] = [];
        for (const entry of this.sockets) {
          if (!entry.disconnected) active.push(entry.socket);
        }
        return active;
      },
      in: (rooms: string | string[]) => {
        const targetRooms = Array.isArray(rooms) ? rooms : [rooms];
        return {
          fetchSockets: async () => {
            const matched: Socket[] = [];
            for (const entry of this.sockets) {
              if (entry.disconnected) continue;
              if (targetRooms.some((r) => entry.rooms.has(r))) {
                matched.push(entry.socket);
              }
            }
            return matched;
          },
        };
      },
    };
  }
}

before(async () => {
  await prisma.$connect();

  const pwdHash = await bcrypt.hash('TestPass123!', 10);

  for (const mod of [
    { key: ModuleKey.COMMUNICATION, nameAr: 'التواصل', nameEn: 'Communication' },
    { key: ModuleKey.GROUPS, nameAr: 'المجموعات', nameEn: 'Groups' },
  ]) {
    await prisma.moduleDefinition.upsert({
      where: { key: mod.key },
      update: {},
      create: { ...mod, monthlyPrice: 0 },
    });
  }

  const schoolA = await prisma.school.create({
    data: {
      name: `Auth School A ${suffix}`,
      slug: `auth-a-${suffix}`,
      code: `AA${suffix.slice(-5)}`,
    },
  });
  const schoolB = await prisma.school.create({
    data: {
      name: `Auth School B ${suffix}`,
      slug: `auth-b-${suffix}`,
      code: `AB${suffix.slice(-5)}`,
    },
  });
  schoolAId = schoolA.id;
  schoolBId = schoolB.id;
  createdSchoolIds.push(schoolAId, schoolBId);

  for (const sId of [schoolAId, schoolBId]) {
    await prisma.schoolModule.createMany({
      data: [
        { schoolId: sId, moduleKey: ModuleKey.COMMUNICATION, isActive: true },
        { schoolId: sId, moduleKey: ModuleKey.GROUPS, isActive: true },
      ],
    });
  }

  const superAdmin = await prisma.user.create({
    data: {
      username: `super_${suffix}`,
      fullName: 'Super Admin',
      passwordHash: pwdHash,
      isSuperAdmin: true,
      isActive: true,
      mustChangePassword: false,
    },
  });
  superAdminId = superAdmin.id;
  createdUserIds.push(superAdminId);

  const adminA = await prisma.user.create({
    data: {
      username: `admin_a_${suffix}`,
      fullName: 'Admin A',
      passwordHash: pwdHash,
      isActive: true,
      mustChangePassword: false,
    },
  });
  adminAId = adminA.id;
  createdUserIds.push(adminAId);

  await prisma.schoolMembership.create({
    data: {
      userId: adminAId,
      schoolId: schoolAId,
      isActive: true,
      roles: { create: { role: SchoolRole.SCHOOL_ADMIN } },
    },
  });

  const staffA = await prisma.user.create({
    data: {
      username: `staff_a_${suffix}`,
      fullName: 'Staff A',
      passwordHash: pwdHash,
      isActive: true,
      mustChangePassword: false,
    },
  });
  staffAId = staffA.id;
  createdUserIds.push(staffAId);

  const staffMem = await prisma.schoolMembership.create({
    data: {
      userId: staffAId,
      schoolId: schoolAId,
      isActive: true,
      roles: { create: { role: SchoolRole.TEACHER } },
    },
  });
  staffAMembershipId = staffMem.id;

  const ministryUser = await prisma.user.create({
    data: {
      username: `ministry_${suffix}`,
      fullName: 'Ministry Officer',
      passwordHash: pwdHash,
      isMinistryAdmin: true,
      ministryPermissions: { canViewSchools: true, canViewStudents: true },
      isActive: true,
      mustChangePassword: false,
    },
  });
  ministryUserId = ministryUser.id;
  createdUserIds.push(ministryUserId);

  const multiUser = await prisma.user.create({
    data: {
      username: `multi_${suffix}`,
      fullName: 'Multi School Teacher',
      passwordHash: pwdHash,
      isActive: true,
      mustChangePassword: false,
    },
  });
  multiSchoolUserId = multiUser.id;
  createdUserIds.push(multiSchoolUserId);

  await prisma.schoolMembership.create({
    data: {
      userId: multiSchoolUserId,
      schoolId: schoolAId,
      isActive: true,
      roles: { create: { role: SchoolRole.TEACHER } },
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: multiSchoolUserId,
      schoolId: schoolBId,
      isActive: true,
      roles: { create: { role: SchoolRole.TEACHER } },
    },
  });

  const convA = await prisma.conversation.create({
    data: {
      schoolId: schoolAId,
      participants: {
        create: [{ userId: staffAId }, { userId: multiSchoolUserId }],
      },
    },
  });
  convAId = convA.id;

  const convB = await prisma.conversation.create({
    data: {
      schoolId: schoolBId,
      participants: {
        create: [{ userId: multiSchoolUserId }],
      },
    },
  });
  convBId = convB.id;

  const groupB = await prisma.group.create({
    data: {
      schoolId: schoolBId,
      name: `Group B ${suffix}`,
      members: { create: [{ userId: multiSchoolUserId }] },
    },
  });
  groupBId = groupB.id;

  // Students for parent onboarding regression (activate-parent + link-child across two schools)
  const stuUserA = await prisma.user.create({
    data: {
      username: `stu_a_${suffix}`,
      fullName: 'Student A',
      passwordHash: pwdHash,
      isActive: true,
    },
  });
  const stuUserB = await prisma.user.create({
    data: {
      username: `stu_b_${suffix}`,
      fullName: 'Student B',
      passwordHash: pwdHash,
      isActive: true,
    },
  });
  createdUserIds.push(stuUserA.id, stuUserB.id);

  studentAInviteCode = `INVA${suffix.slice(-6)}`.toUpperCase();
  studentBInviteCode = `INVB${suffix.slice(-6)}`.toUpperCase();

  await prisma.studentProfile.create({
    data: {
      schoolId: schoolAId,
      userId: stuUserA.id,
      academicCode: `ACDA${suffix.slice(-6)}`,
      parentInviteCode: studentAInviteCode,
    },
  });
  await prisma.studentProfile.create({
    data: {
      schoolId: schoolBId,
      userId: stuUserB.id,
      academicCode: `ACDB${suffix.slice(-6)}`,
      parentInviteCode: studentBInviteCode,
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
  const addr = app.getHttpServer().address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
  gateway = app.get(CommunicationGateway);

  superAdminToken = await login(`super_${suffix}`, 'TestPass123!');
  adminAToken = await login(`admin_a_${suffix}`, 'TestPass123!');
});

after(async () => {
  await app?.close();
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { schoolId: { in: createdSchoolIds } },
        { actorUserId: { in: createdUserIds } },
      ],
    },
  });
  await prisma.parentStudentLink.deleteMany({
    where: { schoolId: { in: createdSchoolIds } },
  });
  await prisma.studentProfile.deleteMany({
    where: { schoolId: { in: createdSchoolIds } },
  });
  await prisma.groupMember.deleteMany({
    where: { group: { schoolId: { in: createdSchoolIds } } },
  });
  await prisma.group.deleteMany({
    where: { schoolId: { in: createdSchoolIds } },
  });
  await prisma.conversationParticipant.deleteMany({
    where: { conversation: { schoolId: { in: createdSchoolIds } } },
  });
  await prisma.conversation.deleteMany({
    where: { schoolId: { in: createdSchoolIds } },
  });
  await prisma.schoolMembershipCustomRole.deleteMany({
    where: { membership: { schoolId: { in: createdSchoolIds } } },
  });
  await prisma.schoolMembershipRole.deleteMany({
    where: { membership: { schoolId: { in: createdSchoolIds } } },
  });
  await prisma.customRole.deleteMany({
    where: { schoolId: { in: createdSchoolIds } },
  });
  await prisma.schoolMembership.deleteMany({
    where: { schoolId: { in: createdSchoolIds } },
  });
  await prisma.schoolModule.deleteMany({
    where: { schoolId: { in: createdSchoolIds } },
  });
  await prisma.school.deleteMany({
    where: { id: { in: createdSchoolIds } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: createdUserIds } },
  });
  await prisma.$disconnect();
});

test('AC-005A-01: POST /api/auth/logout revokes all devices, disconnects live WS, and logs safe audit event', async () => {
  const tokenDevice1 = await login(`staff_a_${suffix}`, 'TestPass123!');
  const tokenDevice2 = await login(`staff_a_${suffix}`, 'TestPass123!');

  assert.equal((await http('GET', '/api/auth/me', tokenDevice1)).status, 200);
  assert.equal((await http('GET', '/api/auth/me', tokenDevice2)).status, 200);

  const hub = new InMemorySocketHub();
  const prevServer = gateway.server;
  gateway.server = hub.asGatewayServer() as unknown as typeof prevServer;
  try {
    const wsClient = hub.createMockSocket(tokenDevice1, schoolAId);
    await gateway.handleConnection(wsClient.socket);
    assert.equal(wsClient.disconnected, false);
    assert.equal(wsClient.rooms.has(`user:${staffAId}`), true);

    const beforeUser = await prisma.user.findUniqueOrThrow({
      where: { id: staffAId },
      select: { tokenVersion: true },
    });

    const logoutRes = await http('POST', '/api/auth/logout', tokenDevice1);
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.success, true);
    assert.equal(logoutRes.body.revokedAllSessions, true);

    const afterUser = await prisma.user.findUniqueOrThrow({
      where: { id: staffAId },
      select: { tokenVersion: true },
    });
    assert.equal(afterUser.tokenVersion, beforeUser.tokenVersion + 1);

    // Both devices must be immediately denied with 401
    assert.equal((await http('GET', '/api/auth/me', tokenDevice1)).status, 401);
    assert.equal((await http('GET', '/api/auth/me', tokenDevice2)).status, 401);

    // Connected WS socket must be immediately disconnected with session_revoked event
    assert.equal(wsClient.disconnected, true);
    assert.equal(
      wsClient.events.some((e) => e.event === 'session_revoked'),
      true,
    );

    // AuditLog recorded AUTH_LOGOUT without leaking tokens or secrets
    const audit = await prisma.auditLog.findFirst({
      where: { actorUserId: staffAId, action: 'AUTH_LOGOUT' },
      orderBy: { createdAt: 'desc' },
    });
    assert.ok(audit, 'Expected AUTH_LOGOUT audit log entry');
    assert.equal(audit.schoolId, schoolAId);
    const serialized = JSON.stringify(audit.metadata);
    assert.equal(serialized.includes(tokenDevice1), false);
    assert.equal(serialized.includes('TestPass123!'), false);
  } finally {
    gateway.server = prevServer;
  }
});

test('AC-005A-02: updateStaff role mutation, CustomRole update, and membership deactivation revoke REST and WS immediately', async () => {
  const hub = new InMemorySocketHub();
  const prevServer = gateway.server;
  gateway.server = hub.asGatewayServer() as unknown as typeof prevServer;
  try {
    // 1) updateStaff roles change
    const token1 = await login(`staff_a_${suffix}`, 'TestPass123!');
    const ws1 = hub.createMockSocket(token1, schoolAId);
    await gateway.handleConnection(ws1.socket);
    assert.equal(ws1.disconnected, false);

    const roleUpdateRes = await http(
      'PATCH',
      `/api/school-admin/staff/${staffAMembershipId}`,
      adminAToken,
      schoolAId,
      { roles: [SchoolRole.TEACHER, SchoolRole.SUPERVISOR] },
    );
    assert.equal(roleUpdateRes.status, 200);
    assert.equal((await http('GET', '/api/auth/me', token1)).status, 401);
    assert.equal(ws1.disconnected, true);

    // 2) Create CustomRole, assign to staffA, then mutate CustomRole permissions
    const createRoleRes = await http(
      'POST',
      '/api/roles',
      adminAToken,
      schoolAId,
      {
        nameAr: 'دور اختبار 005A',
        nameEn: 'Test Role 005A',
        permissions: ['students.view', 'attendance.view'],
      },
    );
    assert.equal(createRoleRes.status, 201);
    const customRoleId = createRoleRes.body.id as string;

    const assignRes = await http(
      'PATCH',
      `/api/school-admin/staff/${staffAMembershipId}`,
      adminAToken,
      schoolAId,
      { customRoleIds: [customRoleId] },
    );
    assert.equal(assignRes.status, 200);

    const token2 = await login(`staff_a_${suffix}`, 'TestPass123!');
    const ws2 = hub.createMockSocket(token2, schoolAId);
    await gateway.handleConnection(ws2.socket);
    assert.equal(ws2.disconnected, false);

    const patchRoleRes = await http(
      'PATCH',
      `/api/roles/${customRoleId}`,
      adminAToken,
      schoolAId,
      { permissions: ['students.view'] },
    );
    assert.equal(patchRoleRes.status, 200);
    assert.equal((await http('GET', '/api/auth/me', token2)).status, 401);
    assert.equal(ws2.disconnected, true);

    // 3) Disable CustomRole (isActive: false)
    const token3 = await login(`staff_a_${suffix}`, 'TestPass123!');
    const ws3 = hub.createMockSocket(token3, schoolAId);
    await gateway.handleConnection(ws3.socket);
    assert.equal(ws3.disconnected, false);

    const disableRoleRes = await http(
      'PATCH',
      `/api/roles/${customRoleId}`,
      adminAToken,
      schoolAId,
      { isActive: false },
    );
    assert.equal(disableRoleRes.status, 200);
    assert.equal((await http('GET', '/api/auth/me', token3)).status, 401);
    assert.equal(ws3.disconnected, true);

    // 4) Deactivate SchoolMembership (isActive: false)
    const token4 = await login(`staff_a_${suffix}`, 'TestPass123!');
    const ws4 = hub.createMockSocket(token4, schoolAId);
    await gateway.handleConnection(ws4.socket);
    assert.equal(ws4.disconnected, false);

    const deactivateMemRes = await http(
      'PATCH',
      `/api/school-admin/staff/${staffAMembershipId}`,
      adminAToken,
      schoolAId,
      { isActive: false },
    );
    assert.equal(deactivateMemRes.status, 200);
    assert.equal((await http('GET', '/api/auth/me', token4)).status, 401);
    assert.equal(ws4.disconnected, true);

    // Re-activate membership for subsequent tests
    await http(
      'PATCH',
      `/api/school-admin/staff/${staffAMembershipId}`,
      adminAToken,
      schoolAId,
      { isActive: true, customRoleIds: [] },
    );
  } finally {
    gateway.server = prevServer;
  }
});

test('AC-005A-03: Ministry user permission update and deactivation revoke active session immediately', async () => {
  const token1 = await login(`ministry_${suffix}`, 'TestPass123!');
  assert.equal((await http('GET', '/api/auth/me', token1)).status, 200);

  const permRes = await http(
    'PATCH',
    `/api/tenants/ministry-users/${ministryUserId}`,
    superAdminToken,
    undefined,
    { permissions: { canViewSchools: true, canViewStudents: false } },
  );
  assert.equal(permRes.status, 200);
  assert.equal((await http('GET', '/api/auth/me', token1)).status, 401);

  const token2 = await login(`ministry_${suffix}`, 'TestPass123!');
  assert.equal((await http('GET', '/api/auth/me', token2)).status, 200);

  const disableRes = await http(
    'PATCH',
    `/api/tenants/ministry-users/${ministryUserId}`,
    superAdminToken,
    undefined,
    { isActive: false },
  );
  assert.equal(disableRes.status, 200);
  assert.equal((await http('GET', '/api/auth/me', token2)).status, 401);

  // Deactivated user cannot re-login
  const reLogin = await http('POST', '/api/auth/login', undefined, undefined, {
    username: `ministry_${suffix}`,
    password: 'TestPass123!',
  });
  assert.equal(reLogin.status, 401);
});

test('AC-005A-04: mustChangePassword=true allows /auth/me, /auth/logout, /auth/change-password and blocks other routes with 403', async () => {
  const pwdHash = await bcrypt.hash('TempPass123!', 10);
  const forcedUser = await prisma.user.create({
    data: {
      username: `forced_${suffix}`,
      fullName: 'Forced Change User',
      passwordHash: pwdHash,
      isActive: true,
      mustChangePassword: true,
    },
  });
  createdUserIds.push(forcedUser.id);

  await prisma.schoolMembership.create({
    data: {
      userId: forcedUser.id,
      schoolId: schoolAId,
      isActive: true,
      roles: { create: { role: SchoolRole.SCHOOL_ADMIN } },
    },
  });

  const token1 = await login(`forced_${suffix}`, 'TempPass123!');

  // Allowed: /api/auth/me
  assert.equal((await http('GET', '/api/auth/me', token1)).status, 200);

  // Blocked: protected school-admin route -> 403
  assert.equal(
    (await http('GET', '/api/school-admin/overview', token1, schoolAId)).status,
    403,
  );

  // Blocked: WS handshake while mustChangePassword=true
  const hub = new InMemorySocketHub();
  const wsForced = hub.createMockSocket(token1, schoolAId);
  await gateway.handleConnection(wsForced.socket);
  assert.equal(wsForced.disconnected, true);

  // Allowed: /api/auth/logout -> 200, then old token -> 401
  const logoutRes = await http('POST', '/api/auth/logout', token1);
  assert.equal(logoutRes.status, 200);
  assert.equal((await http('GET', '/api/auth/me', token1)).status, 401);

  // Re-login and change-password -> issues new token, invalidates old token, unlocks protected routes
  const token2 = await login(`forced_${suffix}`, 'TempPass123!');
  const changeRes = await http(
    'POST',
    '/api/auth/change-password',
    token2,
    undefined,
    { currentPassword: 'TempPass123!', newPassword: 'NewStrongPass123!' },
  );
  assert.equal(changeRes.status, 201);
  const newToken = changeRes.body.accessToken as string;
  assert.ok(newToken);
  assert.equal((await http('GET', '/api/auth/me', token2)).status, 401);
  assert.equal(
    (await http('GET', '/api/school-admin/overview', newToken, schoolAId)).status,
    200,
  );
});

test('AC-005A-05: WS enforces school tenant isolation and preserves legitimate multi-school flows', async () => {
  const staffToken = await login(`staff_a_${suffix}`, 'TestPass123!');
  const multiToken = await login(`multi_${suffix}`, 'TestPass123!');

  const hub = new InMemorySocketHub();
  const prevServer = gateway.server;
  gateway.server = hub.asGatewayServer() as unknown as typeof prevServer;
  try {
    // Socket pinned to School A cannot join School B conversation or group, nor spoof schoolId
    const sockA = hub.createMockSocket(staffToken, schoolAId);
    await gateway.handleConnection(sockA.socket);
    assert.equal(sockA.disconnected, false);

    const badConvJoin = await gateway.handleJoinConversation(sockA.socket, convBId);
    assert.equal(badConvJoin.ok, false);
    assert.equal(badConvJoin.code, 'FORBIDDEN');

    const mismatchJoin = await gateway.handleJoinConversation(sockA.socket, {
      conversationId: convAId,
      schoolId: schoolBId,
    });
    assert.equal(mismatchJoin.ok, false);
    assert.equal(mismatchJoin.code, 'FORBIDDEN');

    const badGroupJoin = await gateway.handleJoinGroup(sockA.socket, groupBId);
    assert.equal(badGroupJoin.ok, false);
    assert.equal(badGroupJoin.code, 'FORBIDDEN');

    // Outbound broadcast for School B must not leak to School A pinned socket
    sockA.rooms.add(`conv:${convBId}`);
    await gateway.emitNewMessage(convBId, [staffAId], { id: 'msg-b-1' });
    assert.equal(
      sockA.events.some((e) => e.event === 'new_message'),
      false,
    );
    assert.equal(sockA.rooms.has(`conv:${convBId}`), false);

    // Multi-school user (no pinned schoolId at handshake) can join both School A and School B rooms
    const multiSock = hub.createMockSocket(multiToken);
    await gateway.handleConnection(multiSock.socket);
    assert.equal(multiSock.disconnected, false);

    const joinA = await gateway.handleJoinConversation(multiSock.socket, convAId);
    assert.equal(joinA.ok, true);
    const joinB = await gateway.handleJoinConversation(multiSock.socket, convBId);
    assert.equal(joinB.ok, true);
    const joinGroupB = await gateway.handleJoinGroup(multiSock.socket, groupBId);
    assert.equal(joinGroupB.ok, true);

    await gateway.emitGroupPost(groupBId, { id: 'post-b-1' });
    assert.equal(
      multiSock.events.some((e) => e.event === 'group_post'),
      true,
    );
  } finally {
    gateway.server = prevServer;
  }
});

test('Atomicity: injected failure during CustomRole update rolls back tokenVersion and preserves active session', async () => {
  const customRolesService = app.get(CustomRolesService);
  const auditLogService = app.get(AuditLogService);

  const createRoleRes = await http(
    'POST',
    '/api/roles',
    adminAToken,
    schoolAId,
    {
      nameAr: 'دور اختبار الذرية',
      nameEn: 'Atomicity Role',
      permissions: ['students.view', 'attendance.view'],
    },
  );
  assert.equal(createRoleRes.status, 201);
  const roleId = createRoleRes.body.id as string;

  await http(
    'PATCH',
    `/api/school-admin/staff/${staffAMembershipId}`,
    adminAToken,
    schoolAId,
    { customRoleIds: [roleId] },
  );

  const staffToken = await login(`staff_a_${suffix}`, 'TestPass123!');
  const hub = new InMemorySocketHub();
  const prevServer = gateway.server;
  gateway.server = hub.asGatewayServer() as unknown as typeof prevServer;

  const originalLog = auditLogService.log.bind(auditLogService);
  try {
    const ws = hub.createMockSocket(staffToken, schoolAId);
    await gateway.handleConnection(ws.socket);
    assert.equal(ws.disconnected, false);

    const beforeUser = await prisma.user.findUniqueOrThrow({
      where: { id: staffAId },
      select: { tokenVersion: true },
    });

    // Inject failure during audit write inside transaction
    auditLogService.log = async () => {
      throw new Error('INJECTED_AUDIT_FAILURE');
    };

    await assert.rejects(
      () =>
        customRolesService.updateRole(
          schoolAId,
          roleId,
          { permissions: ['students.view'] },
          { actorUserId: adminAId },
        ),
      /INJECTED_AUDIT_FAILURE/,
    );

    // Transaction rolled back: tokenVersion unchanged, REST token still 200, WS still connected
    const afterFailedUser = await prisma.user.findUniqueOrThrow({
      where: { id: staffAId },
      select: { tokenVersion: true },
    });
    assert.equal(afterFailedUser.tokenVersion, beforeUser.tokenVersion);
    assert.equal((await http('GET', '/api/auth/me', staffToken)).status, 200);
    assert.equal(ws.disconnected, false);

    // Restore audit log and commit -> now tokenVersion increments and REST + WS are revoked
    auditLogService.log = originalLog;
    await customRolesService.updateRole(
      schoolAId,
      roleId,
      { permissions: ['students.view'] },
      { actorUserId: adminAId },
    );

    const afterCommitUser = await prisma.user.findUniqueOrThrow({
      where: { id: staffAId },
      select: { tokenVersion: true },
    });
    assert.equal(afterCommitUser.tokenVersion, beforeUser.tokenVersion + 1);
    assert.equal((await http('GET', '/api/auth/me', staffToken)).status, 401);
    assert.equal(ws.disconnected, true);
  } finally {
    auditLogService.log = originalLog;
    gateway.server = prevServer;
  }
});

test('Regression: activate-parent and link-child across multiple schools remain functional', async () => {
  const parentUsername = `parent_${suffix}`;
  const activateRes = await http(
    'POST',
    '/api/auth/activate-parent',
    undefined,
    undefined,
    {
      inviteCode: studentAInviteCode,
      username: parentUsername,
      password: 'ParentPass123!',
      fullName: 'Parent Regression',
    },
  );
  assert.equal(activateRes.status, 201);
  const parentToken = activateRes.body.accessToken as string;
  const parentUserId = activateRes.body.user.id as string;
  createdUserIds.push(parentUserId);
  assert.equal(activateRes.body.memberships.length, 1);

  const linkRes = await http(
    'POST',
    '/api/auth/link-child',
    parentToken,
    undefined,
    { inviteCode: studentBInviteCode },
  );
  assert.equal(linkRes.status, 201);
  assert.equal(linkRes.body.memberships.length, 2);
  assert.equal(linkRes.body.children.length, 2);
});

test('Student password reset revokes multi-device REST tokens and immediately disconnects live WS', async () => {
  const stuProfile = await prisma.studentProfile.findFirstOrThrow({
    where: { schoolId: schoolAId, parentInviteCode: studentAInviteCode },
    include: { user: { select: { id: true, username: true } } },
  });

  // Ensure student has active membership in School A
  await prisma.schoolMembership.upsert({
    where: { userId_schoolId: { userId: stuProfile.user.id, schoolId: schoolAId } },
    update: { isActive: true },
    create: {
      userId: stuProfile.user.id,
      schoolId: schoolAId,
      isActive: true,
      roles: { create: { role: SchoolRole.STUDENT } },
    },
  });

  const stuToken1 = await login(stuProfile.user.username, 'TestPass123!');
  const stuToken2 = await login(stuProfile.user.username, 'TestPass123!');
  assert.equal((await http('GET', '/api/auth/me', stuToken1)).status, 200);
  assert.equal((await http('GET', '/api/auth/me', stuToken2)).status, 200);

  const hub = new InMemorySocketHub();
  const prevServer = gateway.server;
  gateway.server = hub.asGatewayServer() as unknown as typeof prevServer;
  try {
    const stuWs = hub.createMockSocket(stuToken1, schoolAId);
    await gateway.handleConnection(stuWs.socket);
    assert.equal(stuWs.disconnected, false);

    const resetRes = await http(
      'POST',
      `/api/school-admin/students/${stuProfile.id}/reset-password`,
      adminAToken,
      schoolAId,
      { newPassword: 'StudentNewPass123!' },
    );
    assert.equal(resetRes.status, 201);

    // Both devices must be immediately denied with 401
    assert.equal((await http('GET', '/api/auth/me', stuToken1)).status, 401);
    assert.equal((await http('GET', '/api/auth/me', stuToken2)).status, 401);

    // Live WebSocket must be immediately disconnected with session_revoked
    assert.equal(stuWs.disconnected, true);
    assert.equal(
      stuWs.events.some((e) => e.event === 'session_revoked'),
      true,
    );
  } finally {
    gateway.server = prevServer;
  }
});

test('School deactivation revokes deactivated school access/WS without breaking multi-school user sessions in other active schools', async () => {
  const staffToken = await login(`staff_a_${suffix}`, 'TestPass123!');
  const multiToken = await login(`multi_${suffix}`, 'TestPass123!');

  const hub = new InMemorySocketHub();
  const prevServer = gateway.server;
  gateway.server = hub.asGatewayServer() as unknown as typeof prevServer;
  try {
    // 1) Pinned single-school socket for School A
    const pinnedSockA = hub.createMockSocket(staffToken, schoolAId);
    await gateway.handleConnection(pinnedSockA.socket);
    assert.equal(pinnedSockA.disconnected, false);

    // 2) Unpinned multi-school socket (School A + School B) joined to rooms in BOTH schools
    const multiSock = hub.createMockSocket(multiToken);
    await gateway.handleConnection(multiSock.socket);
    assert.equal(multiSock.disconnected, false);
    assert.equal((await gateway.handleJoinConversation(multiSock.socket, convAId)).ok, true);
    assert.equal((await gateway.handleJoinConversation(multiSock.socket, convBId)).ok, true);
    assert.equal((await gateway.handleJoinGroup(multiSock.socket, groupBId)).ok, true);

    // 3) Unrelated platform SuperAdmin socket must NOT be disconnected when School A is deactivated
    const superSock = hub.createMockSocket(superAdminToken);
    await gateway.handleConnection(superSock.socket);
    assert.equal(superSock.disconnected, false);

    // Deactivate School A in DB and trigger school-scoped deactivation notification
    await prisma.school.update({
      where: { id: schoolAId },
      data: { isActive: false },
    });
    notifySchoolDeactivated(schoolAId);
    await gateway.disconnectSchoolSessions(schoolAId);

    // Unrelated SuperAdmin socket remains connected
    assert.equal(superSock.disconnected, false);

    // Pinned School A socket is immediately disconnected
    assert.equal(pinnedSockA.disconnected, true);
    assert.equal(
      pinnedSockA.events.some((e) => e.event === 'session_revoked'),
      true,
    );

    // Multi-school socket stays connected, leaves School A room, keeps School B rooms
    assert.equal(multiSock.disconnected, false);
    assert.equal(multiSock.rooms.has(`conv:${convAId}`), false);
    assert.equal(multiSock.rooms.has(`conv:${convBId}`), true);
    assert.equal(multiSock.rooms.has(`group:${groupBId}`), true);

    // Multi-school user still receives broadcasts for School B, and is denied joining School A
    await gateway.emitGroupPost(groupBId, { id: 'post-b-after-deact' });
    assert.equal(
      multiSock.events.some((e) => e.event === 'group_post'),
      true,
    );
    const rejoinA = await gateway.handleJoinConversation(multiSock.socket, convAId);
    assert.equal(rejoinA.ok, false);
    assert.equal(rejoinA.code, 'FORBIDDEN');

    // REST: multi-school user still has valid token (200 /auth/me) and School B access, but School A is 403
    assert.equal((await http('GET', '/api/auth/me', multiToken)).status, 200);
    assert.equal(
      (await http('GET', '/api/groups', multiToken, schoolBId)).status,
      200,
    );
    assert.equal(
      (await http('GET', '/api/groups', multiToken, schoolAId)).status,
      403,
    );
  } finally {
    await prisma.school.update({
      where: { id: schoolAId },
      data: { isActive: true },
    });
    gateway.server = prevServer;
  }
});

