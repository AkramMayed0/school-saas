import { test, after, before } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:5432/school_saas_test';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'isolated-test-jwt-secret-key';

import { AppModule } from '../src/app.module';
import { normalizeArabicText } from '../src/core/common/arabic-search.util';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

let app: INestApplication;
let baseUrl = '';
let schoolId = '';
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

  const suffix = `pg_${Date.now()}`;
  const pwdHash = await bcrypt.hash('TestPass123!', 10);

  const school = await prisma.school.create({
    data: { name: `PG School ${suffix}`, slug: `pg-${suffix}`, code: `PG${suffix.slice(-4)}` },
  });
  schoolId = school.id;

  const admin = await prisma.user.create({
    data: {
      username: `pg_admin_${suffix}`,
      fullName: 'PG Admin',
      passwordHash: pwdHash,
      mustChangePassword: false,
      isActive: true,
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: admin.id,
      schoolId,
      isActive: true,
      roles: { create: { role: SchoolRole.SCHOOL_ADMIN } },
    },
  });

  const stuUser = await prisma.user.create({
    data: {
      username: `pg_stu_${suffix}`,
      fullName: 'أَحْمَد إِبْرَاهِيم فاطمة',
      passwordHash: pwdHash,
      mustChangePassword: false,
      isActive: true,
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: stuUser.id,
      schoolId,
      isActive: true,
      roles: { create: { role: SchoolRole.STUDENT } },
    },
  });
  await prisma.studentProfile.create({
    data: {
      schoolId,
      userId: stuUser.id,
      academicCode: `STU-${suffix}`,
      parentInviteCode: `INV-${suffix}`,
      status: 'ACTIVE',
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
    username: `PG_ADMIN_${suffix.toUpperCase()}`,
    password: 'TestPass123!',
  });
  assert.equal(loginRes.status, 201, 'Case-insensitive login must succeed');
  adminToken = loginRes.body.accessToken;
});

after(async () => {
  await app?.close();
  await prisma.$disconnect();
});

test('1. normalizeArabicText folds hamza, alef-maksura, ta-marbuta, and strips tashkeel', () => {
  assert.equal(normalizeArabicText('أَحْمَد'), 'احمد');
  assert.equal(normalizeArabicText('إِبْرَاهِيم'), 'ابراهيم');
  assert.equal(normalizeArabicText('آلاء'), 'الاء');
  assert.equal(normalizeArabicText('مُصْطَفَى'), 'مصطفي');
  assert.equal(normalizeArabicText('فاطمة'), 'فاطمه');
});

test('2. PostgreSQL Arabic search matches hamza and diacritics variants in listStudents', async () => {
  for (const term of ['احمد', 'ابراهيم', 'فاطمه', 'أحمد']) {
    const res = await http(
      'GET',
      `/api/school-admin/students?search=${encodeURIComponent(term)}`,
      adminToken,
      schoolId,
    );
    assert.equal(res.status, 200);
    const list = Array.isArray(res.body) ? res.body : res.body.items ?? [];
    assert.ok(
      list.some((s: any) => s.user?.fullName?.includes('أَحْمَد')),
      `Expected search "${term}" to match student "أَحْمَد إِبْرَاهِيم فاطمة"`,
    );
  }
});

test('3. PostgreSQL enforces case-insensitive uniqueness on User.username and School.code/slug', async () => {
  const s = Date.now();
  await prisma.user.create({
    data: {
      username: `MixedCase_${s}`,
      fullName: 'Case User',
      passwordHash: 'hash',
      isActive: true,
    },
  });

  await assert.rejects(() =>
    prisma.user.create({
      data: {
        username: `mixedcase_${s}`,
        fullName: 'Dup User',
        passwordHash: 'hash',
        isActive: true,
      },
    }),
  );

  await prisma.school.create({
    data: {
      name: `Case School ${s}`,
      code: `Code_${s}`,
      slug: `Slug-${s}`,
    },
  });

  await assert.rejects(() =>
    prisma.school.create({
      data: {
        name: `Dup School ${s}`,
        code: `code_${s}`,
        slug: `other-${s}`,
      },
    }),
  );
});

test('4. Data migration helper detects case collisions and verifies row counts', async () => {
  const scriptUrl = pathToFileURL(
    path.resolve(__dirname, '..', '..', 'scripts', 'migrate-mysql-to-pg.mjs'),
  ).href;
  const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
  const mod = await dynamicImport(scriptUrl);
  const collisions = mod.findCaseInsensitiveCollisions(
    [{ username: 'Admin' }, { username: 'admin' }, { username: 'user1' }],
    'username',
  );
  assert.equal(collisions.length, 1);
  assert.equal(collisions[0].normalized, 'admin');

  const okVerify = mod.verifyRowCounts({ User: 10, School: 2 }, { User: 10, School: 2 });
  assert.equal(okVerify.ok, true);

  const badVerify = mod.verifyRowCounts({ User: 10, School: 2 }, { User: 9, School: 2 });
  assert.equal(badVerify.ok, false);
  assert.equal(badVerify.mismatches[0].table, 'User');
});
