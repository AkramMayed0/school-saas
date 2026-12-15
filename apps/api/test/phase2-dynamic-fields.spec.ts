import { test, after, before } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import type { Socket } from 'socket.io';

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/school_saas_test?schema=public';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'isolated-test-jwt-secret-key-32-chars!!';

import { AppModule } from '../src/app.module';
import { CommunicationGateway } from '../src/modules/communication/communication.gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import { CustomFieldsService } from '../src/core/custom-fields/custom-fields.service';
import {
  buildCorsOptions,
  getAllowedCorsOrigins,
  getJwtSecret,
} from '../src/core/config/security-config';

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
  return { status: res.status, body: json, text };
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
  adminAToken: string;
  teacherAToken: string;
  adminBToken: string;
  stuAId: string;
  stuBId: string;
};

before(async () => {
  await prisma.$connect();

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

  const schoolA = await prisma.school.create({
    data: { name: 'Phase 2 School A', slug: 'p2-school-a', code: 'P2A' },
  });
  const schoolB = await prisma.school.create({
    data: { name: 'Phase 2 School B', slug: 'p2-school-b', code: 'P2B' },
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
  const classB = await prisma.classroom.create({
    data: {
      schoolId: schoolA.id,
      academicYearId: yearA.id,
      gradeId: gradeA.id,
      name: '1-B',
    },
  });

  const mkUser = async (username: string, fullName: string, schoolId: string, role: SchoolRole) => {
    const u = await prisma.user.create({
      data: { username, fullName, passwordHash: pwdHash },
    });
    const m = await prisma.schoolMembership.create({
      data: { userId: u.id, schoolId },
    });
    await prisma.schoolMembershipRole.create({
      data: { membershipId: m.id, role },
    });
    return u;
  };

  await mkUser('p2_admin_a', 'Admin A', schoolA.id, SchoolRole.SCHOOL_ADMIN);
  const teacherA = await mkUser('p2_teacher_a', 'Teacher A', schoolA.id, SchoolRole.TEACHER);
  await prisma.classroom.update({
    where: { id: classA.id },
    data: { homeroomTeacherId: teacherA.id },
  });
  await mkUser('p2_admin_b', 'Admin B', schoolB.id, SchoolRole.SCHOOL_ADMIN);

  const stuAUser = await mkUser('p2_stu_a', 'Student A', schoolA.id, SchoolRole.STUDENT);
  const stuA = await prisma.studentProfile.create({
    data: {
      schoolId: schoolA.id,
      userId: stuAUser.id,
      academicCode: 'P2-A1',
      classroomId: classA.id,
      parentInviteCode: 'PAR-P2A1',
    },
  });

  const stuBUser = await mkUser('p2_stu_b', 'Student B', schoolA.id, SchoolRole.STUDENT);
  const stuB = await prisma.studentProfile.create({
    data: {
      schoolId: schoolA.id,
      userId: stuBUser.id,
      academicCode: 'P2-B1',
      classroomId: classB.id,
      parentInviteCode: 'PAR-P2B1',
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
    schoolAId: schoolA.id,
    schoolBId: schoolB.id,
    classAId: classA.id,
    classBId: classB.id,
    adminAToken: await login('p2_admin_a', 'TestPass123!'),
    teacherAToken: await login('p2_teacher_a', 'TestPass123!'),
    adminBToken: await login('p2_admin_b', 'TestPass123!'),
    stuAId: stuA.id,
    stuBId: stuB.id,
  };
});

after(async () => {
  await app?.close();
  await prisma.$disconnect();
});

test('1. Production JWT_SECRET and CORS allowlist fail-fast validation', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.JWT_SECRET;
  const prevCors = process.env.CORS_ORIGINS;

  try {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'dev-school-saas-super-secret-key';
    assert.throws(() => getJwtSecret(), /FATAL: JWT_SECRET/);

    process.env.JWT_SECRET = 'short';
    assert.throws(() => getJwtSecret(), /FATAL: JWT_SECRET/);

    process.env.JWT_SECRET = 'a_very_strong_production_jwt_secret_key_64_chars_minimum_ok';
    assert.equal(getJwtSecret().length >= 32, true);

    delete process.env.CORS_ORIGINS;
    assert.throws(() => getAllowedCorsOrigins(), /FATAL: CORS_ORIGINS/);

    process.env.CORS_ORIGINS = '*';
    assert.throws(() => getAllowedCorsOrigins(), /explicit HTTP/);
    process.env.CORS_ORIGINS = 'https://admin.school.example/path';
    assert.throws(() => getAllowedCorsOrigins(), /explicit HTTP/);

    process.env.CORS_ORIGINS = 'https://admin.school.example';
    const cors = buildCorsOptions();
    const originFn = cors.origin as (o: string | undefined, cb: (err: Error | null, ok?: boolean) => void) => void;
    originFn('https://admin.school.example', (err, ok) => {
      assert.equal(err, null);
      assert.equal(ok, true);
    });
    originFn('https://evil.example', (err, ok) => {
      assert.ok(err instanceof Error);
      assert.equal(ok, false);
    });
  } finally {
    process.env.NODE_ENV = prevEnv;
    process.env.JWT_SECRET = prevSecret;
    if (prevCors !== undefined) process.env.CORS_ORIGINS = prevCors;
    else delete process.env.CORS_ORIGINS;
  }
});

test('2. Stable option IDs: rename, archive/restore, and legacy option migration', async () => {
  // Create SELECT field with structured options
  const defRes = await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'المسار',
    labelEn: 'Track',
    key: 'study_track',
    fieldType: 'SELECT',
    visibility: 'STAFF',
    showInExport: true,
    options: [
      { id: 'opt_sci', labelAr: 'علمي', labelEn: 'Science', sortOrder: 0, isActive: true },
      { id: 'opt_lit', labelAr: 'أدبي', labelEn: 'Literature', sortOrder: 1, isActive: true },
    ],
  });
  assert.equal(defRes.status, 201);
  const defId = defRes.body.id;

  // Assign opt_sci to Student A
  const setStu = await http('PATCH', `/api/school-admin/students/${fx.stuAId}`, fx.adminAToken, fx.schoolAId, {
    customFields: { study_track: 'opt_sci' },
  });
  assert.equal(setStu.status, 200);
  assert.equal(setStu.body.customFields.study_track, 'opt_sci');

  // Rename opt_sci and archive opt_lit
  const updDef = await http('PATCH', `/api/custom-fields/${defId}`, fx.adminAToken, fx.schoolAId, {
    options: [
      { id: 'opt_sci', labelAr: 'المسار العلمي المطور', labelEn: 'Advanced Science', sortOrder: 0, isActive: true },
      { id: 'opt_lit', labelAr: 'أدبي', labelEn: 'Literature', sortOrder: 1, isActive: false },
    ],
  });
  assert.equal(updDef.status, 200);

  // Student A still holds opt_sci
  const stuList = await http('GET', '/api/school-admin/students', fx.adminAToken, fx.schoolAId);
  const stuARow = stuList.body.find((s: any) => s.id === fx.stuAId);
  assert.equal(stuARow.customFields.study_track, 'opt_sci');

  // New selection of archived opt_lit is rejected
  const archivedPick = await http('PATCH', `/api/school-admin/students/${fx.stuBId}`, fx.adminAToken, fx.schoolAId, {
    customFields: { study_track: 'opt_lit' },
  });
  assert.equal(archivedPick.status, 400);

  // Create legacy string-array SELECT field directly in DB & migrate
  const legacyDef = await prisma.customFieldDefinition.create({
    data: {
      schoolId: fx.schoolAId,
      entityType: 'STUDENT',
      key: 'legacy_bus_zone',
      labelAr: 'منطقة الباص',
      fieldType: 'SELECT',
      optionsJson: ['الشمال', 'الجنوب'],
      visibility: 'STAFF',
    },
  });
  await prisma.studentProfile.update({
    where: { id: fx.stuAId },
    data: {
      customFields: { study_track: 'opt_sci', legacy_bus_zone: 'الشمال' },
    },
  });
  await prisma.studentProfile.update({
    where: { id: fx.stuBId },
    data: {
      customFields: { legacy_bus_zone: 'منطقة محذوفة' },
    },
  });

  const migRes = await http('POST', '/api/custom-fields/migrate-options', fx.adminAToken, fx.schoolAId, {});
  assert.equal(migRes.status, 201);
  assert.equal(migRes.body.migratedDefinitions, 1);
  assert.equal(migRes.body.migratedStudents, 1);
  assert.equal(migRes.body.orphanedValues.length, 1);
  assert.equal(migRes.body.orphanedValues[0].value, 'منطقة محذوفة');

  const migratedDef = await prisma.customFieldDefinition.findUnique({ where: { id: legacyDef.id } });
  assert.ok(Array.isArray(migratedDef?.optionsJson));
  assert.ok((migratedDef?.optionsJson as any[])[0].id.startsWith('opt_'));
});

test('Legacy mixed multiselect keeps archived IDs and unresolved values', async () => {
  const definition = await prisma.customFieldDefinition.create({
    data: {
      schoolId: fx.schoolAId,
      entityType: 'STUDENT',
      key: 'legacy_mixed',
      labelAr: 'Synthetic legacy choices',
      fieldType: 'MULTI_SELECT',
      optionsJson: [
        'Unique', 'Duplicate', 'Duplicate',
        { id: 'old_archived', labelAr: 'Archived', sortOrder: 3, isActive: false },
      ],
    },
  });
  const student = await prisma.studentProfile.findUniqueOrThrow({ where: { id: fx.stuAId } });
  await prisma.studentProfile.update({
    where: { id: student.id },
    data: { customFields: {
      ...(student.customFields as Record<string, string>),
      legacy_mixed: ['legacy_0_Unique', 'Duplicate', ' unknown ', 17, 'old_archived'],
    } },
  });
  const result = await http('POST', '/api/custom-fields/migrate-options', fx.adminAToken, fx.schoolAId, {});
  assert.equal(result.status, 201);
  assert.equal(result.body.ambiguousValues.some((item: { value: unknown }) => item.value === 'Duplicate'), true);
  assert.equal(result.body.invalidValues.some((item: { value: unknown }) => item.value === 17), true);
  assert.equal(result.body.orphanedValues.some((item: { value: unknown }) => item.value === ' unknown '), true);
  const migrated = await prisma.customFieldDefinition.findUniqueOrThrow({ where: { id: definition.id } });
  const options = migrated.optionsJson as { id: string; labelAr: string; isActive: boolean }[];
  assert.equal(options.find((option) => option.id === 'old_archived')?.isActive, false);
  const after = await prisma.studentProfile.findUniqueOrThrow({ where: { id: student.id } });
  assert.deepEqual((after.customFields as Record<string, unknown>).legacy_mixed, [
    options.find((option) => option.labelAr === 'Unique')?.id,
    'Duplicate', ' unknown ', 17, 'old_archived',
  ]);
});

test('Legacy conversion reports concurrent definition and student writes and can retry', async (t) => {
  const createLegacy = (key: string) => prisma.customFieldDefinition.create({
    data: {
      schoolId: fx.schoolAId, entityType: 'STUDENT', key, labelAr: key,
      fieldType: 'SELECT', optionsJson: ['Legacy'],
    },
  });
  const [editedDefinition] = await Promise.all([
    createLegacy('migration_definition_race'),
    createLegacy('migration_student_race'),
  ]);
  const student = await prisma.studentProfile.findUniqueOrThrow({ where: { id: fx.stuBId } });
  const before = {
    ...(student.customFields as Record<string, string>),
    migration_definition_race: 'Legacy',
    migration_student_race: 'Legacy',
  };
  await prisma.studentProfile.update({
    where: { id: student.id },
    data: { customFields: before },
  });

  const live = app.get(PrismaService);
  const fieldsService = app.get(CustomFieldsService);
  let definitionChanged = false;
  let studentChanged = false;
  const concurrentClient = live.$extends({
    query: {
      customFieldDefinition: {
        async updateMany({ args, query }) {
          if (!definitionChanged && args.where?.id === editedDefinition.id) {
            definitionChanged = true;
            await prisma.customFieldDefinition.update({
              where: { id: editedDefinition.id },
              data: { labelAr: 'Concurrent label', updatedAt: new Date(editedDefinition.updatedAt.getTime() + 1_000) },
            });
          }
          return query(args);
        },
      },
      studentProfile: {
        async updateMany({ args, query }) {
          if (!studentChanged && args.where?.id === student.id) {
            studentChanged = true;
            await prisma.studentProfile.update({
              where: { id: student.id },
              data: { customFields: { ...before, concurrent_marker: 'Preserve this change' }, version: { increment: 1 } },
            });
          }
          return query(args);
        },
      },
    },
  });
  Reflect.set(fieldsService, 'prisma', concurrentClient);
  t.after(() => { Reflect.set(fieldsService, 'prisma', live); });
  const migrate = () => http('POST', '/api/custom-fields/migrate-options', fx.adminAToken, fx.schoolAId, {});
  const initial = await migrate();
  assert.equal(initial.status, 201);
  assert.equal(initial.body.concurrentDefinitions, 1);
  assert.equal(initial.body.concurrentStudents, 1);
  const retried = await migrate();
  assert.equal(retried.status, 201);
  const after = await prisma.studentProfile.findUniqueOrThrow({ where: { id: student.id } });
  const values = after.customFields as Record<string, string>;
  assert.match(values.migration_definition_race, /^opt_/);
  assert.match(values.migration_student_race, /^opt_/);
  assert.equal(values.concurrent_marker, 'Preserve this change');
  assert.equal((await prisma.customFieldDefinition.findUniqueOrThrow({
    where: { id: editedDefinition.id },
  })).labelAr, 'Concurrent label');
});

test('3. Configurable validation rules & incompatible fieldType change protection', async () => {
  // Reject invalid rules (min > max)
  const badRule = await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'درجة',
    key: 'score_num',
    fieldType: 'NUMBER',
    validationRules: { min: 100, max: 10 },
  });
  assert.equal(badRule.status, 400);

  // Create valid NUMBER field with integerOnly + min/max
  const okRule = await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'عدد الإخوة',
    key: 'siblings_count',
    fieldType: 'NUMBER',
    visibility: 'STAFF',
    validationRules: { min: 0, max: 20, integerOnly: true },
  });
  assert.equal(okRule.status, 201);

  // Decimal or out-of-range rejected
  const decErr = await http('PATCH', `/api/school-admin/students/${fx.stuAId}`, fx.adminAToken, fx.schoolAId, {
    customFields: { siblings_count: 2.5 },
  });
  assert.equal(decErr.status, 400);

  const rangeErr = await http('PATCH', `/api/school-admin/students/${fx.stuAId}`, fx.adminAToken, fx.schoolAId, {
    customFields: { siblings_count: 25 },
  });
  assert.equal(rangeErr.status, 400);

  // Valid 0 (falsey number) accepted
  const zeroOk = await http('PATCH', `/api/school-admin/students/${fx.stuAId}`, fx.adminAToken, fx.schoolAId, {
    customFields: { siblings_count: 0 },
  });
  assert.equal(zeroOk.status, 200);

  // Incompatible fieldType change rejected while student has a value
  const typeChangeErr = await http('PATCH', `/api/custom-fields/${okRule.body.id}`, fx.adminAToken, fx.schoolAId, {
    fieldType: 'DATE',
  });
  assert.equal(typeChangeErr.status, 400);
});

test('4. Secure custom field filtering, anti-inference, and server-side export with option labels', async () => {
  // Create ADMIN_ONLY field that TEACHER must not be able to filter on
  await http('POST', '/api/custom-fields', fx.adminAToken, fx.schoolAId, {
    entityType: 'STUDENT',
    labelAr: 'ملاحظة سرية',
    key: 'secret_admin_flag',
    fieldType: 'BOOLEAN',
    visibility: 'ADMIN_ONLY',
  });
  await http('PATCH', `/api/school-admin/students/${fx.stuAId}`, fx.adminAToken, fx.schoolAId, {
    customFields: { secret_admin_flag: true },
  });

  // Teacher filtering by ADMIN_ONLY field -> uniform 400
  const unauthFilter = await http(
    'GET',
    `/api/school-admin/students?filters=${encodeURIComponent(
      JSON.stringify([{ fieldKey: 'secret_admin_flag', operator: 'eq', value: true }]),
    )}`,
    fx.teacherAToken,
    fx.schoolAId,
  );
  assert.equal(unauthFilter.status, 400);
  assert.match(unauthFilter.body.message, /Invalid or unavailable filter field/);

  // Teacher filtering by non-existent field -> identical uniform 400
  const missingFilter = await http(
    'GET',
    `/api/school-admin/students?filters=${encodeURIComponent(
      JSON.stringify([{ fieldKey: 'does_not_exist', operator: 'eq', value: true }]),
    )}`,
    fx.teacherAToken,
    fx.schoolAId,
  );
  assert.equal(missingFilter.status, 400);
  assert.equal(unauthFilter.body.message, missingFilter.body.message);

  // Admin filtering by siblings_count == 0 -> returns stuA
  const numFilter = await http(
    'GET',
    `/api/school-admin/students?filters=${encodeURIComponent(
      JSON.stringify([{ fieldKey: 'siblings_count', operator: 'eq', value: 0 }]),
    )}`,
    fx.adminAToken,
    fx.schoolAId,
  );
  assert.equal(numFilter.status, 200);
  assert.equal(numFilter.body.length, 1);
  assert.equal(numFilter.body[0].id, fx.stuAId);

  const filterBoolean = (value: unknown) => http(
    'GET',
    `/api/school-admin/students?filters=${encodeURIComponent(
      JSON.stringify([{ fieldKey: 'secret_admin_flag', operator: 'eq', value }]),
    )}`,
    fx.adminAToken,
    fx.schoolAId,
  );
  const booleanMatch = await filterBoolean(true);
  assert.equal(booleanMatch.status, 200);
  assert.deepEqual(booleanMatch.body.map((student: { id: string }) => student.id), [fx.stuAId]);
  assert.deepEqual((await filterBoolean(false)).body, []);
  assert.equal((await filterBoolean('invalid')).status, 400);

  // Filtered export shows readable option label ("Advanced Science"), never "opt_sci"
  const exp = await http(
    'GET',
    `/api/school-admin/students/export?filters=${encodeURIComponent(
      JSON.stringify([{ fieldKey: 'study_track', operator: 'eq', value: 'opt_sci' }]),
    )}`,
    fx.adminAToken,
    fx.schoolAId,
  );
  assert.equal(exp.status, 200);
  assert.equal(exp.text.includes('Advanced Science'), true);
  assert.equal(exp.text.includes('opt_sci'), false);
});

test('5. Dynamic import template, preview, all_or_nothing vs skip_invalid, and completeness report', async () => {
  // Dynamic template includes staff field [study_track], excludes ADMIN_ONLY [secret_admin_flag] for teacher
  const tplTeacher = await http(
    'GET',
    '/api/school-admin/students/import-template',
    fx.teacherAToken,
    fx.schoolAId,
  );
  // Note: import-template is ADMIN/VP only -> 403 for teacher
  assert.equal(tplTeacher.status, 403);

  const tplAdmin = await http(
    'GET',
    '/api/school-admin/students/import-template',
    fx.adminAToken,
    fx.schoolAId,
  );
  assert.equal(tplAdmin.status, 200);
  assert.equal(tplAdmin.text.includes('[study_track]'), true);
  assert.equal(tplAdmin.text.includes('[siblings_count]'), true);

  // Preview detects duplicate & validation rule violation without persisting
  const prev = await http(
    'POST',
    '/api/school-admin/students/bulk-preview',
    fx.adminAToken,
    fx.schoolAId,
    {
      students: [
        { fullName: 'Valid Import', academicCode: 'IMP-1', customFields: { siblings_count: 2 } },
        { fullName: 'Dup Existing', academicCode: 'P2-A1' },
        { fullName: 'Bad Rule', academicCode: 'IMP-2', customFields: { siblings_count: 99 } },
      ],
    },
  );
  assert.equal(prev.status, 201);
  assert.equal(prev.body.validCount, 1);
  assert.equal(prev.body.duplicateCount, 1);
  assert.equal(prev.body.invalidCount, 1);
  assert.ok(prev.body.errorsCsv);

  // all_or_nothing aborts if any row is invalid
  const abortRes = await http(
    'POST',
    '/api/school-admin/students/bulk',
    fx.adminAToken,
    fx.schoolAId,
    {
      mode: 'all_or_nothing',
      students: [
        { fullName: 'Valid Import', academicCode: 'IMP-1' },
        { fullName: 'Bad Rule', academicCode: 'IMP-2', customFields: { siblings_count: 99 } },
      ],
    },
  );
  assert.equal(abortRes.status, 400);

  const collision = await http(
    'POST',
    '/api/school-admin/students/bulk',
    fx.adminAToken,
    fx.schoolAId,
    {
      mode: 'all_or_nothing',
      students: [
        { fullName: 'Rolled Back First Row', academicCode: 'ATOMIC-1' },
        { fullName: 'Username Collision', academicCode: 'ATOMIC1' },
      ],
    },
  );
  assert.equal(collision.status, 409);
  assert.equal(await prisma.studentProfile.count({
    where: { schoolId: fx.schoolAId, academicCode: { in: ['ATOMIC-1', 'ATOMIC1'] } },
  }), 0);

  // Completeness report: teacher does NOT see ADMIN_ONLY secret_admin_flag, and 0 counts as completed
  const compTeacher = await http(
    'GET',
    '/api/school-admin/students/completeness',
    fx.teacherAToken,
    fx.schoolAId,
  );
  assert.equal(compTeacher.status, 200);
  assert.equal(compTeacher.body.totalStudents, 1); // only classA
  assert.equal(
    compTeacher.body.fields.some((f: any) => f.key === 'secret_admin_flag'),
    false,
  );
  const sibStat = compTeacher.body.fields.find((f: any) => f.key === 'siblings_count');
  assert.equal(sibStat.completedCount, 1);
  assert.equal(sibStat.completionPercent, 100);
});

test('6. A retried import batch does not recreate rows with generated academic codes', async () => {
  const payload = {
    mode: 'skip_invalid',
    students: [{ fullName: 'Synthetic Retry Student' }, { fullName: 'Synthetic Retry Second' }],
  };
  const preview = await http(
    'POST',
    '/api/school-admin/students/bulk-preview',
    fx.adminAToken,
    fx.schoolAId,
    payload,
  );
  assert.equal(preview.status, 201);
  const send = (students = payload.students) => http(
    'POST',
    '/api/school-admin/students/bulk',
    fx.adminAToken,
    fx.schoolAId,
    { ...payload, students, batchId: preview.body.batchId, previewSignature: preview.body.previewSignature },
  );
  assert.equal((await send([...payload.students].reverse())).status, 409);
  assert.equal((await send([{ fullName: 'Changed content' }, payload.students[1]])).status, 409);
  const first = await send();
  assert.equal(first.status, 201);
  assert.equal(first.body.importedCount, 2);
  const replay = await send();
  assert.equal(replay.status, 201);
  assert.equal(replay.body.importedCount, 0);
  assert.equal(replay.body.skippedCount, 2);
});

test('7. Gateway rechecks tenant membership and token rotation for existing sockets', async () => {
  const gateway = app.get(CommunicationGateway);
  const makeSocket = (schoolId: string) => {
    const rooms: string[] = [];
    const events: string[] = [];
    let disconnected = false;
    const socket = {
      handshake: { auth: { token: fx.teacherAToken, schoolId }, headers: {} },
      data: {},
      join: (room: string) => rooms.push(room),
      disconnect: () => { disconnected = true; },
      emit: (event: string) => events.push(event),
    } as unknown as Socket;
    return { socket, rooms, events, wasDisconnected: () => disconnected };
  };

  const foreign = makeSocket(fx.schoolBId);
  await gateway.handleConnection(foreign.socket);
  assert.equal(foreign.wasDisconnected(), true);
  assert.deepEqual(foreign.rooms, []);

  const local = makeSocket(fx.schoolAId);
  await gateway.handleConnection(local.socket);
  assert.equal(local.wasDisconnected(), false);
  assert.equal(local.rooms.length, 1);
  const userId = local.socket.data.userId as string;
  const membership = { userId_schoolId: { userId, schoolId: fx.schoolAId } };
  const server = gateway.server;
  gateway.server = {
    in: () => ({ fetchSockets: async () => [local.socket] }),
  } as unknown as typeof server;
  try {
    await gateway.emitNotification(userId, { schoolId: fx.schoolAId });
    assert.deepEqual(local.events, ['notification']);
    await prisma.schoolMembership.update({ where: membership, data: { isActive: false } });
    await gateway.emitNotification(userId, { schoolId: fx.schoolAId });
    assert.deepEqual(local.events, ['notification']);
  } finally {
    gateway.server = server;
    await prisma.schoolMembership.update({ where: membership, data: { isActive: true } });
  }
  await prisma.user.update({
    where: { username: 'p2_teacher_a' },
    data: { tokenVersion: { increment: 1 } },
  });
  const join = await gateway.handleJoinGroup(local.socket, 'unused-group-id');
  assert.equal(join.ok, false);
  assert.equal(local.wasDisconnected(), true);
  assert.equal(local.rooms.length, 1);
});
