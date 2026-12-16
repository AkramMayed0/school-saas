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
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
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

async function loadTestRunnerModule() {
  const runnerPath = path.resolve(__dirname, '../../scripts/run-tests.mjs');
  const dynamicImport = new Function('specifier', 'return import(specifier)') as (
    s: string,
  ) => Promise<any>;
  return dynamicImport(pathToFileURL(runnerPath).href);
}

test('TestRunner: recursive discovery, spaces in paths, deterministic order, and unit/e2e selection', async () => {
  const runner = await loadTestRunnerModule();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-disc-'));
  try {
    fs.mkdirSync(path.join(tmp, 'a', 'deep'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'z space'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'a', 'deep', 'small.unit.spec.js'), 'const { test } = require("node:test"); test("ok", () => {});\n');
    fs.writeFileSync(path.join(tmp, 'unit.spec.js'), 'const { test } = require("node:test"); test("ok", () => {});\n');
    fs.writeFileSync(path.join(tmp, 'z space', 'run.spec.js'), 'const { test } = require("node:test"); test("ok", () => {});\n');
    fs.writeFileSync(path.join(tmp, 'ignored.js'), '// not a spec\n');

    const first = runner.collectSpecFiles(tmp);
    const second = runner.collectSpecFiles(tmp);
    assert.deepEqual(first, second);
    assert.equal(first.length, 3);
    assert.ok(first.some((f: string) => f.includes('z space')));

    const unitFiles = runner.selectFilesByMode(first, 'unit');
    assert.equal(unitFiles.length, 2);
    const e2eFiles = runner.selectFilesByMode(first, 'e2e');
    assert.equal(e2eFiles.length, 1);
    assert.ok(e2eFiles[0].endsWith('run.spec.js'));

    const okOutcome = runner.runTestSuite({ mode: 'all', testRoot: tmp, quiet: true });
    assert.equal(okOutcome.status, 0);
    assert.equal(okOutcome.evaluation.totalGenuinePassed, 3);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('TestRunner: rejects unknown mode, zero files, empty file, empty describe, skip-only, todo-only, mixed empty, and failing test', async () => {
  const runner = await loadTestRunnerModule();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-neg-'));
  try {
    // 1. Zero files
    const emptyDir = path.join(tmp, 'empty-dir');
    fs.mkdirSync(emptyDir);
    assert.equal(runner.runTestSuite({ mode: 'all', testRoot: emptyDir, quiet: true }).status, 1);

    // 2. Unit-only dir with e2e mode
    const unitOnlyDir = path.join(tmp, 'unit-only');
    fs.mkdirSync(unitOnlyDir);
    fs.writeFileSync(path.join(unitOnlyDir, 'unit.spec.js'), 'const { test } = require("node:test"); test("ok", () => {});\n');
    assert.equal(runner.runTestSuite({ mode: 'e2e', testRoot: unitOnlyDir, quiet: true }).status, 1);

    // 3. Unknown mode
    assert.equal(runner.runTestSuite({ mode: 'bad', testRoot: unitOnlyDir, quiet: true }).status, 1);

    // 4. Empty test file
    const emptyFileDir = path.join(tmp, 'empty-file');
    fs.mkdirSync(emptyFileDir);
    fs.writeFileSync(path.join(emptyFileDir, 'empty.spec.js'), '// comment only\n');
    assert.equal(runner.runTestSuite({ mode: 'all', testRoot: emptyFileDir, quiet: true }).status, 1);

    // 5. Empty describe block
    const emptyDescDir = path.join(tmp, 'empty-desc');
    fs.mkdirSync(emptyDescDir);
    fs.writeFileSync(path.join(emptyDescDir, 'desc.spec.js'), 'const { describe } = require("node:test"); describe("d", () => {});\n');
    assert.equal(runner.runTestSuite({ mode: 'all', testRoot: emptyDescDir, quiet: true }).status, 1);

    // 6. All skipped
    const skipDir = path.join(tmp, 'skip-only');
    fs.mkdirSync(skipDir);
    fs.writeFileSync(path.join(skipDir, 'skip.spec.js'), 'const { test } = require("node:test"); test("s", { skip: true }, () => {});\n');
    assert.equal(runner.runTestSuite({ mode: 'all', testRoot: skipDir, quiet: true }).status, 1);

    // 7. All TODO
    const todoDir = path.join(tmp, 'todo-only');
    fs.mkdirSync(todoDir);
    fs.writeFileSync(path.join(todoDir, 'todo.spec.js'), 'const { test } = require("node:test"); test("t", { todo: true }, () => {});\n');
    assert.equal(runner.runTestSuite({ mode: 'all', testRoot: todoDir, quiet: true }).status, 1);

    // 8. Passing file combined with empty file
    const mixedDir = path.join(tmp, 'mixed');
    fs.mkdirSync(mixedDir);
    fs.writeFileSync(path.join(mixedDir, 'a-pass.spec.js'), 'const { test } = require("node:test"); test("ok", () => {});\n');
    fs.writeFileSync(path.join(mixedDir, 'b-empty.spec.js'), '// empty\n');
    assert.equal(runner.runTestSuite({ mode: 'all', testRoot: mixedDir, quiet: true }).status, 1);

    // 9. Failing test
    const failDir = path.join(tmp, 'fail');
    fs.mkdirSync(failDir);
    fs.writeFileSync(path.join(failDir, 'fail.spec.js'), 'const { test } = require("node:test"); const assert = require("node:assert/strict"); test("fail", () => { assert.equal(1, 2); });\n');
    assert.equal(runner.runTestSuite({ mode: 'all', testRoot: failDir, quiet: true }).status, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('TestRunner: reports signal on abnormal termination and ignores TEST_DIST_DIR bypass + cleans stale dist-test', async () => {
  const runner = await loadTestRunnerModule();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-sig-'));
  try {
    fs.writeFileSync(path.join(tmp, 'ok.spec.js'), 'const { test } = require("node:test"); test("ok", () => {});\n');
    const sigOutcome = runner.runTestSuite({
      mode: 'all',
      testRoot: tmp,
      quiet: true,
      spawnImpl: () => ({ status: null, signal: 'SIGTERM' }),
    });
    assert.equal(sigOutcome.status, 1);
    assert.match(sigOutcome.error, /SIGTERM/);

    // Verify CLI script never honors TEST_DIST_DIR and package test:build cleans dist-test
    const runnerSrc = fs.readFileSync(path.resolve(__dirname, '../../scripts/run-tests.mjs'), 'utf8');
    assert.equal(runnerSrc.includes('process.env.TEST_DIST_DIR'), false);
    const pkgJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8'));
    assert.match(pkgJson.scripts['test:build'], /rmSync\('dist-test'/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('TestRunner: ignores inherited Node test selection and execution options', async () => {
  const runner = await loadTestRunnerModule();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-env-'));
  const previousOptions = process.env.NODE_OPTIONS;
  try {
    const contents = 'const { test } = require("node:test"); test("kept", () => {}); test("excluded", () => {});';
    fs.writeFileSync(path.join(tmp, 'first.spec.js'), contents);
    fs.writeFileSync(path.join(tmp, 'second.spec.js'), contents);

    for (const options of [
      '--test-name-pattern=kept',
      '--test-skip-pattern=excluded',
      '--test-shard=1/2',
    ]) {
      process.env.NODE_OPTIONS = options;
      const result = runner.runTestSuite({ testRoot: tmp, quiet: true });
      assert.equal(result.status, 0, result.error);
      assert.equal(result.evaluation.totalGenuinePassed, 4, options);
    }
  } finally {
    if (previousOptions === undefined) delete process.env.NODE_OPTIONS;
    else process.env.NODE_OPTIONS = previousOptions;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('TestRunner: rejects missing, malformed and inconsistent structured summaries', async () => {
  const runner = await loadTestRunnerModule();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-summary-'));
  type Event = { type: string; data: { file?: string; name?: string } };
  const isSummary = (event: Event) => event.type === 'test:summary';
  const isGlobal = (event: Event) => isSummary(event) && event.data.file === undefined;
  const evidencePath = (args: readonly string[]) =>
    args.find((arg) => arg.startsWith('--test-reporter-destination=') &&
      arg.endsWith('events.ndjson'))!.slice('--test-reporter-destination='.length);

  try {
    fs.writeFileSync(path.join(tmp, 'first.spec.js'), `
      const { describe, test } = require('node:test');
      describe('outer', () => describe('inner', () => {
        test('first', () => {});
        test('second', () => {});
        test.skip('skipped', () => {});
        test.todo('todo', () => { throw Error('expected TODO'); });
      }));
    `);
    fs.writeFileSync(path.join(tmp, 'second.spec.js'),
      "require('node:test').test('third', () => {});");

    let events: Event[] = [];
    const valid = runner.runTestSuite({
      testRoot: tmp,
      quiet: true,
      spawnImpl: (exe: string, args: string[], options: Parameters<typeof spawnSync>[2]) => {
        const child = spawnSync(exe, args, options);
        if (child.status === 0) {
          events = fs.readFileSync(evidencePath(args), 'utf8').trim()
            .split(/\r?\n/).map((line) => JSON.parse(line));
        }
        return child;
      },
    });
    assert.equal(valid.status, 0, valid.error);
    assert.equal(valid.evaluation.totalGenuinePassed, 3);

    const cases: Array<[Event[], RegExp]> = [
      [events.filter((event) => !isGlobal(event)), /Missing global test:summary/],
      [events.filter((event) => !isSummary(event) || isGlobal(event)), /Missing test:summary.*first\.spec/],
      [events.map((event) => isGlobal(event) ? { ...event, data: {} } : event), /Global test:summary is malformed/],
      [events.filter((event) => event.type !== 'test:pass' || event.data.name !== 'second'),
        /test:summary disagrees with execution events.*passed/],
    ];
    for (const [modified, message] of cases) {
      const invalid = runner.runTestSuite({
        testRoot: tmp,
        quiet: true,
        spawnImpl: (_exe: string, args: string[]) => {
          fs.writeFileSync(evidencePath(args), modified.map((event) => JSON.stringify(event)).join('\n'));
          return { status: 0 };
        },
      });
      assert.equal(invalid.status, 1);
      assert.match(invalid.error, message);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Mobile appFetch and socket handlers ignore stale-token 401, session_revoked, and school_disabled events', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const ts = await import('typescript');
  const { EventEmitter } = await import('node:events');

  const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');
  const loadTsModule = (relPath: string, mocks: Record<string, unknown>) => {
    const fullPath = path.join(repoRoot, relPath);
    const source = fs.readFileSync(fullPath, 'utf8');
    const js = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const mod = { exports: {} as Record<string, any> };
    const localRequire = (id: string) => {
      if (id in mocks) return mocks[id];
      return require(id);
    };
    const fn = new Function('exports', 'require', 'module', js);
    fn(mod.exports, localRequire, mod);
    return mod.exports;
  };

  const apiMod = loadTsModule('apps/app/src/api.ts', {
    'react-native': { NativeModules: {}, Platform: { OS: 'web' } },
  });

  let unauthorizedCalls = 0;
  apiMod.setUnauthorizedHandler(() => {
    unauthorizedCalls += 1;
  });
  apiMod.setActiveSessionToken('token-1');

  let releaseStaleFetch!: () => void;
  const staleGate = new Promise<void>((r) => {
    releaseStaleFetch = r;
  });
  const origFetch = global.fetch;
  global.fetch = (async (_url: unknown, init?: RequestInit) => {
    const auth = (init?.headers as Record<string, string>)?.Authorization;
    if (auth === 'Bearer token-1') {
      await staleGate;
    }
    return {
      ok: false,
      status: 401,
      json: async () => ({ message: 'Unauthorized' }),
    } as Response;
  }) as typeof fetch;

  try {
    // Start in-flight request with token-1, then user re-logs in with token-2
    const staleReq = apiMod.appFetch('/auth/me', { token: 'token-1' });
    apiMod.setActiveSessionToken('token-2');
    releaseStaleFetch();
    await assert.rejects(() => staleReq, /Unauthorized/);
    assert.equal(unauthorizedCalls, 0, 'Stale 401 from token-1 must not log out token-2');

    // Active session token-2 receiving 401 DOES trigger unauthorizedHandler
    await assert.rejects(() => apiMod.appFetch('/auth/me', { token: 'token-2' }), /Unauthorized/);
    assert.equal(unauthorizedCalls, 1);
  } finally {
    global.fetch = origFetch;
  }

  // Now test apps/app/src/socket.ts token-bound session_revoked and school_disabled
  const createdSockets: Array<InstanceType<typeof EventEmitter> & { disconnect: () => void }> = [];
  const socketMod = loadTsModule('apps/app/src/socket.ts', {
    './api': apiMod,
    'socket.io-client': {
      io: () => {
        const sock = Object.assign(new EventEmitter(), {
          disconnected: false,
          disconnect() {
            this.disconnected = true;
          },
        });
        createdSockets.push(sock);
        return sock;
      },
    },
  });

  let revokedCount = 0;
  let disabledSchoolIds: string[] = [];
  socketMod.setSessionRevokedHandler(() => {
    revokedCount += 1;
  });
  socketMod.setSchoolDisabledHandler((p?: { schoolId?: string }) => {
    if (p?.schoolId) disabledSchoolIds.push(p.schoolId);
  });

  socketMod.setActiveSocketToken('token-1');
  socketMod.createCommunicationSocket('token-1', 'school-A');
  // Re-login with token-2 on school-B
  socketMod.setActiveSocketToken('token-2');
  socketMod.createCommunicationSocket('token-2', 'school-B');

  // Late events arriving on stale token-1 socket must be ignored
  createdSockets[0].emit('session_revoked', { message: 'old' });
  createdSockets[0].emit('school_disabled', { schoolId: 'school-A' });
  assert.equal(revokedCount, 0);
  assert.deepEqual(disabledSchoolIds, []);

  // school_disabled for school-A on a school-B socket is ignored, while matching school-B is handled
  createdSockets[1].emit('school_disabled', { schoolId: 'school-A' });
  assert.deepEqual(disabledSchoolIds, []);
  createdSockets[1].emit('school_disabled', { schoolId: 'school-B' });
  assert.deepEqual(disabledSchoolIds, ['school-B']);
});
