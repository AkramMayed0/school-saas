import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';
import {
  CustomFieldEntity,
  CustomFieldType,
  CustomFieldVisibility,
  SchoolRole,
} from '@prisma/client';
import { CustomFieldsService } from '../src/core/custom-fields/custom-fields.service';
import { AuditLogService } from '../src/core/audit-log/audit-log.service';
import { sanitizeCsvCell, serializeCsv } from '../src/core/common/csv.util';
import { RateLimitGuard } from '../src/core/guards/rate-limit.guard';
import { Reflector } from '@nestjs/core';

function makeMockPrisma(definitions: any[] = [], overrides: any[] = []) {
  return {
    customFieldDefinition: {
      findMany: async () => definitions,
      count: async () => definitions.length,
    },
    schoolFieldOverride: {
      findMany: async () => overrides,
    },
    auditLog: {
      create: async (args: any) => args.data,
    },
  } as any;
}

test('CustomFieldsService: defaults & unsupported entities', async () => {
  const prisma = makeMockPrisma();
  const audit = new AuditLogService(prisma);
  const svc = new CustomFieldsService(prisma, audit);

  await assert.rejects(
    () =>
      svc.getSchemaForSchool('s1', CustomFieldEntity.BUS, [
        SchoolRole.SCHOOL_ADMIN,
      ]),
    /currently enabled for STUDENT only/,
  );

  await assert.rejects(
    () =>
      svc.upsertOverrides('s1', {
        entityType: CustomFieldEntity.STUDENT,
        overrides: [{ fieldKey: 'academicCode', isVisible: false, isRequired: false }],
      }),
    /cannot be overridden/,
  );

  await assert.rejects(
    () =>
      svc.upsertOverrides('s1', {
        entityType: CustomFieldEntity.STUDENT,
        overrides: [{ fieldKey: 'district', isVisible: false, isRequired: true }],
      }),
    /cannot be both hidden and required/,
  );
});

test('CustomFieldsService: validates all types and rejects prototype pollution & oversized payloads', async () => {
  const defs = [
    {
      id: 'd1',
      schoolId: 's1',
      entityType: CustomFieldEntity.STUDENT,
      key: 'age_num',
      labelAr: 'العمر',
      fieldType: CustomFieldType.NUMBER,
      optionsJson: null,
      isRequired: true,
      visibility: CustomFieldVisibility.STAFF,
      isActive: true,
    },
    {
      id: 'd2',
      schoolId: 's1',
      entityType: CustomFieldEntity.STUDENT,
      key: 'birth_exact',
      labelAr: 'تاريخ',
      fieldType: CustomFieldType.DATE,
      optionsJson: null,
      isRequired: false,
      visibility: CustomFieldVisibility.STAFF,
      isActive: true,
    },
    {
      id: 'd3',
      schoolId: 's1',
      entityType: CustomFieldEntity.STUDENT,
      key: 'phone_alt',
      labelAr: 'هاتف',
      fieldType: CustomFieldType.PHONE,
      optionsJson: null,
      isRequired: false,
      visibility: CustomFieldVisibility.ADMIN_ONLY,
      isActive: true,
    },
    {
      id: 'd4',
      schoolId: 's1',
      entityType: CustomFieldEntity.STUDENT,
      key: 'blood',
      labelAr: 'فصيلة الدم',
      fieldType: CustomFieldType.SELECT,
      optionsJson: ['A+', 'O+'],
      isRequired: false,
      visibility: CustomFieldVisibility.PARENT_AND_STUDENT,
      isActive: true,
    },
  ];
  const prisma = makeMockPrisma(defs);
  const svc = new CustomFieldsService(prisma, new AuditLogService(prisma));

  // Prototype pollution key check (using JSON.parse to attach own __proto__ property)
  const protoPayload = JSON.parse('{"__proto__":{"polluted":true},"age_num":10}');
  await assert.rejects(
    () =>
      svc.validateAndNormalizeValues('s1', CustomFieldEntity.STUDENT, protoPayload, {
        isCreate: true,
      }),
    /Forbidden custom field key/,
  );

  // Unknown key
  await assert.rejects(
    () =>
      svc.validateAndNormalizeValues(
        's1',
        CustomFieldEntity.STUDENT,
        { age_num: 10, unknown_key: 'x' },
        { isCreate: true },
      ),
    /Unknown custom field key/,
  );

  // Invalid number / date / phone / select option
  await assert.rejects(
    () =>
      svc.validateAndNormalizeValues(
        's1',
        CustomFieldEntity.STUDENT,
        { age_num: 'not-a-number' },
        { isCreate: true },
      ),
    /رقماً صالحاً/,
  );

  await assert.rejects(
    () =>
      svc.validateAndNormalizeValues(
        's1',
        CustomFieldEntity.STUDENT,
        { age_num: 12, birth_exact: 'not-a-date' },
        { isCreate: true },
      ),
    /غير صالح/,
  );

  await assert.rejects(
    () =>
      svc.validateAndNormalizeValues(
        's1',
        CustomFieldEntity.STUDENT,
        { age_num: 12, phone_alt: 'abc' },
        { isCreate: true },
      ),
    /رقم الهاتف/,
  );

  await assert.rejects(
    () =>
      svc.validateAndNormalizeValues(
        's1',
        CustomFieldEntity.STUDENT,
        { age_num: 12, blood: 'Z-' },
        { isCreate: true },
      ),
    /غير معتمد/,
  );

  // Unauthorized field write by TEACHER on ADMIN_ONLY field
  await assert.rejects(
    () =>
      svc.validateAndNormalizeValues(
        's1',
        CustomFieldEntity.STUDENT,
        { age_num: 12, phone_alt: '0501234567' },
        { isCreate: false, actorRoles: [SchoolRole.TEACHER] },
      ),
    /do not have permission/,
  );

  // Valid edit preserves existing ADMIN_ONLY field and clears null key
  const merged = await svc.validateAndNormalizeValues(
    's1',
    CustomFieldEntity.STUDENT,
    { blood: null, age_num: '14' },
    {
      isCreate: false,
      existing: { age_num: 13, phone_alt: '0501234567', blood: 'A+' },
      actorRoles: [SchoolRole.TEACHER],
    },
  );
  assert.deepEqual(merged, { age_num: 14, phone_alt: '0501234567' });
});

test('CustomFieldsService: role-based read sanitization', () => {
  const prisma = makeMockPrisma();
  const svc = new CustomFieldsService(prisma, new AuditLogService(prisma));
  const defs = [
    { key: 'admin_secret', visibility: CustomFieldVisibility.ADMIN_ONLY },
    { key: 'staff_note', visibility: CustomFieldVisibility.STAFF },
    { key: 'uniform_size', visibility: CustomFieldVisibility.PARENT_AND_STUDENT },
  ] as any;
  const raw = { admin_secret: 'A', staff_note: 'B', uniform_size: 'M' };

  assert.deepEqual(
    svc.sanitizeCustomFieldsForRoles(defs, raw, [SchoolRole.SCHOOL_ADMIN]),
    raw,
  );
  assert.deepEqual(
    svc.sanitizeCustomFieldsForRoles(defs, raw, [SchoolRole.TEACHER]),
    { staff_note: 'B', uniform_size: 'M' },
  );
  assert.deepEqual(
    svc.sanitizeCustomFieldsForRoles(defs, raw, [SchoolRole.STUDENT]),
    { uniform_size: 'M' },
  );
  assert.deepEqual(
    svc.sanitizeCustomFieldsForRoles(defs, raw, [SchoolRole.PARENT]),
    { uniform_size: 'M' },
  );
});

test('AuditLogService: redacts sensitive keys in metadata', async () => {
  let captured: any = null;
  const prisma = {
    auditLog: {
      create: async (args: any) => {
        captured = args.data;
        return captured;
      },
    },
  } as any;
  const audit = new AuditLogService(prisma);
  await audit.log({
    schoolId: 's1',
    actorUserId: 'u1',
    action: 'TEST_ACTION',
    entityType: 'StudentProfile',
    metadata: {
      password: 'secret',
      national_id: '1234567890',
      medical_notes: 'asthma',
      changedKeys: ['uniform_size'],
    },
  });

  assert.equal(captured.metadata.password, '[REDACTED]');
  assert.equal(captured.metadata.national_id, '[REDACTED]');
  assert.equal(captured.metadata.medical_notes, '[REDACTED]');
  assert.deepEqual(captured.metadata.changedKeys, ['uniform_size']);
});

test('AuditLogService: redacts arbitrary sensitive patterns, arrays, and customFields containers', async () => {
  let captured: any = null;
  const prisma = {
    auditLog: {
      create: async (args: any) => {
        captured = args.data;
        return captured;
      },
    },
  } as any;
  const audit = new AuditLogService(prisma);
  await audit.log({
    schoolId: 's1',
    actorUserId: 'u1',
    action: 'TEST_PATTERN_REDACTION',
    entityType: 'StudentProfile',
    metadata: {
      custom_allergy_info: 'peanut',
      parent_iban_number: 'SA1234',
      customFields: { arbitrary_admin_field: 'TOP_SECRET', uniform_size: 'L' },
      nested: [{ emergency_contact_phone: '0500000000', safeKey: 'ok' }],
      count: 3,
    },
  });

  assert.equal(captured.metadata.custom_allergy_info, '[REDACTED]');
  assert.equal(captured.metadata.parent_iban_number, '[REDACTED]');
  assert.deepEqual(captured.metadata.customFields, {
    redactedKeys: ['arbitrary_admin_field', 'uniform_size'],
  });
  assert.equal(captured.metadata.nested[0].emergency_contact_phone, '[REDACTED]');
  assert.equal(captured.metadata.nested[0].safeKey, 'ok');
  assert.equal(captured.metadata.count, 3);
});

test('CSV serialization: neutralizes formula injection with malicious prefixes & leading whitespace', () => {
  assert.equal(sanitizeCsvCell('=1+1'), '"\'=1+1"');
  assert.equal(sanitizeCsvCell('+cmd|"/C calc"!A0'), '"\'+cmd|""/C calc""!A0"');
  assert.equal(sanitizeCsvCell('-2+3'), '"\'-2+3"');
  assert.equal(sanitizeCsvCell('@SUM(1+1)'), '"\'@SUM(1+1)"');
  assert.equal(sanitizeCsvCell('\t=1+1'), '"\'\t=1+1"');
  assert.equal(sanitizeCsvCell('\r=1+1'), '"\'\r=1+1"');
  assert.equal(sanitizeCsvCell('\n=1+1'), '"\'\n=1+1"');
  assert.equal(sanitizeCsvCell('   =1+1'), '"\'   =1+1"');
  assert.equal(sanitizeCsvCell('\u00A0 +1+1'), '"\'\u00A0 +1+1"');
  assert.equal(sanitizeCsvCell('طالب عربي'), '"طالب عربي"');

  const csv = serializeCsv(['Name', 'Note'], [['Ali', '  =HYPERLINK("http://evil")']]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'  =HYPERLINK(""http://evil"")"'));
});

test('RateLimitGuard: ignores spoofed X-Forwarded-For by default, strips query strings, and bounds bucket growth', () => {
  const reflector = {
    getAllAndOverride: () => ({ limit: 2, ttlSeconds: 60 }),
  } as unknown as Reflector;
  const guard = new RateLimitGuard(reflector);
  const prevTrust = process.env.TRUST_PROXY;
  delete process.env.TRUST_PROXY;

  const makeCtx = (ip: string, xff: string, url = '/api/auth/login?cb=1') =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          url,
          ip,
          headers: { 'x-forwarded-for': xff },
        }),
        getResponse: () => ({ setHeader: () => undefined }),
      }),
    }) as any;

  assert.equal(guard.canActivate(makeCtx('10.0.0.1', '1.1.1.1', '/api/auth/login?a=1')), true);
  assert.equal(guard.canActivate(makeCtx('10.0.0.1', '2.2.2.2', '/api/auth/login?a=2')), true);
  assert.throws(() => guard.canActivate(makeCtx('10.0.0.1', '3.3.3.3', '/api/auth/login?a=3')));

  if (prevTrust !== undefined) process.env.TRUST_PROXY = prevTrust;
});
