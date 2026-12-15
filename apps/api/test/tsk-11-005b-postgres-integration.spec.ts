import { after, before, test } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ModuleKey, PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

// Ensure integration tests always target the isolated PostgreSQL test DB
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

interface IntegrationFixture {
  schoolAId: string;
  schoolBId: string;
  adminAId: string;
  teacherAId: string;
  adminAToken: string;
  teacherAToken: string;
  groupId: string;
  postId: string;
  messageId: string;
}

let fx: IntegrationFixture;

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

before(async () => {
  await prisma.$connect();

  const passwordHash = await bcrypt.hash('TestPass123!', 4);
  const tag = `005b-${Date.now()}`;

  const schoolA = await prisma.school.create({
    data: { name: `School A ${tag}`, slug: `sa-${tag}`, code: `SA-${tag}`, isActive: true },
  });
  const schoolB = await prisma.school.create({
    data: { name: `School B ${tag}`, slug: `sb-${tag}`, code: `SB-${tag}`, isActive: true },
  });

  await prisma.schoolModule.createMany({
    data: [
      { schoolId: schoolA.id, moduleKey: ModuleKey.COMMUNICATION, isActive: true },
      { schoolId: schoolA.id, moduleKey: ModuleKey.GROUPS, isActive: true },
      // School B intentionally has GROUPS disabled to test guard ordering (RolesGuard before ModuleAccessGuard)
      { schoolId: schoolB.id, moduleKey: ModuleKey.GROUPS, isActive: false },
    ],
  });

  const adminA = await prisma.user.create({
    data: {
      username: `admin-a-${tag}`,
      passwordHash,
      fullName: 'Admin A',
      isActive: true,
    },
  });
  const teacherA = await prisma.user.create({
    data: {
      username: `teacher-a-${tag}`,
      passwordHash,
      fullName: 'Teacher A',
      isActive: true,
    },
  });

  const memAdminA = await prisma.schoolMembership.create({
    data: { userId: adminA.id, schoolId: schoolA.id, isActive: true },
  });
  await prisma.schoolMembershipRole.create({
    data: { membershipId: memAdminA.id, role: SchoolRole.SCHOOL_ADMIN },
  });

  const memTeacherA = await prisma.schoolMembership.create({
    data: { userId: teacherA.id, schoolId: schoolA.id, isActive: true },
  });
  await prisma.schoolMembershipRole.create({
    data: { membershipId: memTeacherA.id, role: SchoolRole.TEACHER },
  });

  const group = await prisma.group.create({
    data: {
      schoolId: schoolA.id,
      name: 'Original Group Name',
      description: 'Original Description',
    },
  });
  await prisma.groupMember.create({
    data: { groupId: group.id, userId: teacherA.id, canPost: false },
  });
  const post = await prisma.groupPost.create({
    data: {
      schoolId: schoolA.id,
      groupId: group.id,
      authorId: adminA.id,
      content: 'Original Post Content',
    },
  });

  const conversation = await prisma.conversation.create({
    data: {
      schoolId: schoolA.id,
      participants: {
        create: [{ userId: adminA.id }, { userId: teacherA.id }],
      },
    },
  });
  const message = await prisma.directMessage.create({
    data: {
      conversationId: conversation.id,
      senderId: adminA.id,
      content: 'Original Message Content',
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
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  baseUrl = `http://127.0.0.1:${port}`;

  const adminAToken = await login(adminA.username, 'TestPass123!');
  const teacherAToken = await login(teacherA.username, 'TestPass123!');

  fx = {
    schoolAId: schoolA.id,
    schoolBId: schoolB.id,
    adminAId: adminA.id,
    teacherAId: teacherA.id,
    adminAToken,
    teacherAToken,
    groupId: group.id,
    postId: post.id,
    messageId: message.id,
  };
});

after(async () => {
  if (app) {
    await app.close();
  }
  if (fx) {
    await prisma.school.deleteMany({
      where: { id: { in: [fx.schoolAId, fx.schoolBId] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [fx.adminAId, fx.teacherAId] } },
    });
  }
  await prisma.$disconnect();
});

test('PG Integration (UpdateGroupDto): rejects null/invalid payloads with 400 and no DB mutation, preserves clearing description with ""', async () => {
  // 1. name: null -> 400 and DB unchanged
  const nullName = await http(
    'PATCH',
    `/api/groups/${fx.groupId}`,
    fx.adminAToken,
    fx.schoolAId,
    { name: null },
  );
  assert.equal(nullName.status, 400);

  // 2. description: null -> 400 and DB unchanged
  const nullDesc = await http(
    'PATCH',
    `/api/groups/${fx.groupId}`,
    fx.adminAToken,
    fx.schoolAId,
    { description: null },
  );
  assert.equal(nullDesc.status, 400);

  // 3. name: "   " -> 400 and DB unchanged
  const wsName = await http(
    'PATCH',
    `/api/groups/${fx.groupId}`,
    fx.adminAToken,
    fx.schoolAId,
    { name: '   ' },
  );
  assert.equal(wsName.status, 400);

  let row = await prisma.group.findUniqueOrThrow({ where: { id: fx.groupId } });
  assert.equal(row.name, 'Original Group Name');
  assert.equal(row.description, 'Original Description');

  // 4. Approved description clearing via "" -> 200 and DB description becomes null
  const clearDesc = await http(
    'PATCH',
    `/api/groups/${fx.groupId}`,
    fx.adminAToken,
    fx.schoolAId,
    { description: '' },
  );
  assert.equal(clearDesc.status, 200);

  row = await prisma.group.findUniqueOrThrow({ where: { id: fx.groupId } });
  assert.equal(row.name, 'Original Group Name');
  assert.equal(row.description, null);

  // 5. Valid name update -> 200 and DB updated
  const validName = await http(
    'PATCH',
    `/api/groups/${fx.groupId}`,
    fx.adminAToken,
    fx.schoolAId,
    { name: '  Science Club  ' },
  );
  assert.equal(validName.status, 200);

  row = await prisma.group.findUniqueOrThrow({ where: { id: fx.groupId } });
  assert.equal(row.name, 'Science Club');
});

test('PG Integration (GroupMember, GroupPost, Message): rejects extra/invalid fields with 400 and zero DB writes, accepts valid Web/Mobile payloads', async () => {
  // 1. UpdateGroupMemberPostPermissionDto
  const badMember = await http(
    'PATCH',
    `/api/groups/${fx.groupId}/members/${fx.teacherAId}`,
    fx.adminAToken,
    fx.schoolAId,
    { canPost: 'true', schoolId: fx.schoolBId },
  );
  assert.equal(badMember.status, 400);
  let member = await prisma.groupMember.findFirstOrThrow({
    where: { groupId: fx.groupId, userId: fx.teacherAId },
  });
  assert.equal(member.canPost, false);

  const okMember = await http(
    'PATCH',
    `/api/groups/${fx.groupId}/members/${fx.teacherAId}`,
    fx.adminAToken,
    fx.schoolAId,
    { canPost: true },
  );
  assert.equal(okMember.status, 200);
  member = await prisma.groupMember.findFirstOrThrow({
    where: { groupId: fx.groupId, userId: fx.teacherAId },
  });
  assert.equal(member.canPost, true);

  // 2. UpdateGroupPostDto
  const badPost = await http(
    'PATCH',
    `/api/groups/posts/${fx.postId}`,
    fx.adminAToken,
    fx.schoolAId,
    { content: '   ', isPinned: true },
  );
  assert.equal(badPost.status, 400);
  let post = await prisma.groupPost.findUniqueOrThrow({ where: { id: fx.postId } });
  assert.equal(post.content, 'Original Post Content');

  const okPost = await http(
    'PATCH',
    `/api/groups/posts/${fx.postId}`,
    fx.adminAToken,
    fx.schoolAId,
    { content: 'Updated Post Content' },
  );
  assert.equal(okPost.status, 200);
  post = await prisma.groupPost.findUniqueOrThrow({ where: { id: fx.postId } });
  assert.equal(post.content, 'Updated Post Content');

  // 3. UpdateMessageDto
  const badMsg = await http(
    'PATCH',
    `/api/communication/messages/${fx.messageId}`,
    fx.adminAToken,
    fx.schoolAId,
    { content: '   ' },
  );
  assert.equal(badMsg.status, 400);
  let msg = await prisma.directMessage.findUniqueOrThrow({ where: { id: fx.messageId } });
  assert.equal(msg.content, 'Original Message Content');

  const okMsg = await http(
    'PATCH',
    `/api/communication/messages/${fx.messageId}`,
    fx.adminAToken,
    fx.schoolAId,
    { content: 'Updated Message Content' },
  );
  assert.equal(okMsg.status, 200);
  msg = await prisma.directMessage.findUniqueOrThrow({ where: { id: fx.messageId } });
  assert.equal(msg.content, 'Updated Message Content');
});

test('PG Integration (Guard Ordering & Tenants): RolesGuard denies cross-tenant access before ModuleAccessGuard probes module state, and GET /api/tenants/modules works', async () => {
  // adminA has NO membership in schoolB (where GROUPS is disabled).
  // Because RolesGuard runs BEFORE ModuleAccessGuard, it must deny with membership error, NOT leak "Module GROUPS is not active".
  const crossTenant = await http('GET', '/api/groups', fx.adminAToken, fx.schoolBId);
  assert.equal(crossTenant.status, 403);
  assert.match(String(crossTenant.body?.message || ''), /membership/i);

  // Legitimate authenticated caller can read /api/tenants/modules via @AuthenticatedOnly
  const modulesRes = await http('GET', '/api/tenants/modules', fx.teacherAToken);
  assert.equal(modulesRes.status, 200);
  assert.ok(Array.isArray(modulesRes.body) && modulesRes.body.length > 0);
});
