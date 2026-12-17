import 'reflect-metadata';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  ALL_PERMISSION_KEYS,
  ModuleKey,
  PLATFORM_CORE_VERSION,
  SectorManifest,
} from '@school-saas/shared';
import { SECTOR_MANIFESTS } from '../src/core/extensibility/sector-manifests';
import {
  SectorManifestValidationError,
  validateAndResolveSectorManifests,
} from '../src/core/extensibility/sector-manifest-validator';
import { SectorRegistryModule } from '../src/core/extensibility/sector-registry.module';
import { SectorRegistryService } from '../src/core/extensibility/sector-registry.service';
import {
  isValidSemVer,
  isValidSemVerRange,
  satisfiesSemVerRange,
} from '../src/core/extensibility/semver.util';

function makeManifest(
  overrides: Partial<SectorManifest> & { sectorId: string },
): SectorManifest {
  return {
    kind: 'OPERATIONAL',
    version: '1.0.0',
    dependencies: { required: [] },
    capabilities: [],
    permissions: [],
    ...overrides,
  };
}

test('AC-007-01: explicit SECTOR_MANIFESTS covers all ModuleKeys, real Groups->Communication edge, and is deeply immutable', () => {
  assert.ok(Object.isFrozen(SECTOR_MANIFESTS));
  const result = validateAndResolveSectorManifests(
    SECTOR_MANIFESTS,
    PLATFORM_CORE_VERSION,
  );
  assert.equal(result.loadOrder.length, SECTOR_MANIFESTS.length);

  const registeredModuleKeys = new Set(
    SECTOR_MANIFESTS.map((m) => m.moduleKey).filter(Boolean),
  );
  for (const key of Object.values(ModuleKey)) {
    assert.ok(
      registeredModuleKeys.has(key),
      `Expected ModuleKey.${key} to be registered in SECTOR_MANIFESTS`,
    );
  }

  const commIdx = result.loadOrder.indexOf('SEC-08-COMMUNICATION');
  const groupsIdx = result.loadOrder.indexOf('SEC-08-GROUPS');
  assert.ok(commIdx >= 0 && groupsIdx > commIdx);

  const declaredPermissions = new Set(
    SECTOR_MANIFESTS.flatMap((m) => m.permissions.map((p) => p.key)),
  );
  for (const perm of ALL_PERMISSION_KEYS) {
    assert.ok(
      declaredPermissions.has(perm),
      `Expected permission "${perm}" to be declared in SECTOR_MANIFESTS`,
    );
  }

  const registry = new SectorRegistryService(
    SECTOR_MANIFESTS,
    PLATFORM_CORE_VERSION,
  );
  registry.onModuleInit();

  const loadOrder = registry.getLoadOrder();
  const allManifests = registry.getAllManifests();
  const commManifest = registry.getManifest('SEC-08-COMMUNICATION');
  const tenantsManifest = registry.getManifest('SEC-01-TENANTS');
  const customizationManifest = registry.getManifest('SEC-11-CUSTOMIZATION');
  const schoolAdminManifest = registry.getManifest('SEC-03-SCHOOL-ADMIN');
  assert.ok(commManifest);
  assert.ok(tenantsManifest);
  assert.ok(customizationManifest);
  assert.ok(schoolAdminManifest);
  assert.equal(tenantsManifest.permissions.length, 0);
  assert.deepEqual(
    customizationManifest.permissions.map((p) => p.key),
    ['custom_fields.manage'],
  );
  assert.ok(
    schoolAdminManifest.permissions.some((p) => p.key === 'academic.view') &&
      schoolAdminManifest.permissions.some((p) => p.key === 'students.view'),
  );
  assert.ok(Object.isFrozen(loadOrder));
  assert.ok(Object.isFrozen(allManifests));
  assert.ok(Object.isFrozen(commManifest));
  assert.throws(() => {
    (loadOrder as string[]).push('MUTATED');
  }, TypeError);
  assert.throws(() => {
    (commManifest.permissions as unknown[]).push({
      key: 'hacked.perm',
      descriptionAr: 'bad',
    });
  }, TypeError);
});

test('AC-007-02: valid DAG resolves dependencies first with deterministic tie-breaking on shuffled, disconnected, and diamond graphs', () => {
  const core = makeManifest({ sectorId: 'CORE-01', kind: 'CORE' });
  const left = makeManifest({
    sectorId: 'SEC-B-LEFT',
    dependencies: { required: [{ sectorId: 'CORE-01', versionRange: '^1.0.0' }] },
  });
  const right = makeManifest({
    sectorId: 'SEC-C-RIGHT',
    dependencies: { required: [{ sectorId: 'CORE-01', versionRange: '^1.0.0' }] },
  });
  const leaf = makeManifest({
    sectorId: 'SEC-D-LEAF',
    dependencies: {
      required: [
        { sectorId: 'SEC-B-LEFT', versionRange: '^1.0.0' },
        { sectorId: 'SEC-C-RIGHT', versionRange: '^1.0.0' },
      ],
    },
  });
  const disconnectedA = makeManifest({ sectorId: 'SEC-A-ISOLATED' });
  const disconnectedZ = makeManifest({ sectorId: 'SEC-Z-ISOLATED' });

  const order1 = validateAndResolveSectorManifests([
    leaf,
    disconnectedZ,
    right,
    core,
    disconnectedA,
    left,
  ]).loadOrder;

  const order2 = validateAndResolveSectorManifests([
    disconnectedA,
    left,
    core,
    leaf,
    disconnectedZ,
    right,
  ]).loadOrder;

  assert.deepEqual(order1, order2);
  assert.deepEqual(order1, [
    'CORE-01',
    'SEC-A-ISOLATED',
    'SEC-B-LEFT',
    'SEC-C-RIGHT',
    'SEC-D-LEAF',
    'SEC-Z-ISOLATED',
  ]);
});

test('AC-007-03: rejects duplicate IDs/keys, invalid namespaces, missing required deps, cycles, invalid SemVer, and core->operational edges', () => {
  // Duplicate sectorId
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({ sectorId: 'SEC-01' }),
        makeManifest({ sectorId: 'SEC-01' }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'DUPLICATE_SECTOR_ID',
  );

  // Duplicate permission key across sectors
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({
          sectorId: 'SEC-01',
          permissions: [{ key: 'shared.read', descriptionAr: 'قراءة' }],
        }),
        makeManifest({
          sectorId: 'SEC-02',
          permissions: [{ key: 'shared.read', descriptionAr: 'قراءة' }],
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'DUPLICATE_PERMISSION_KEY',
  );

  // Duplicate config key
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({
          sectorId: 'SEC-01',
          configurationDefinitions: [
            {
              key: 'sec01.enabled',
              valueType: 'BOOLEAN',
              allowedScopes: ['SCHOOL'],
            },
          ],
        }),
        makeManifest({
          sectorId: 'SEC-02',
          configurationDefinitions: [
            {
              key: 'sec01.enabled',
              valueType: 'BOOLEAN',
              allowedScopes: ['SCHOOL'],
            },
          ],
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'DUPLICATE_CONFIG_KEY',
  );

  // Un-namespaced permission key
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({
          sectorId: 'SEC-01',
          permissions: [{ key: 'read', descriptionAr: 'قراءة' }],
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'INVALID_KEY_NAMESPACE',
  );

  // Missing required dependency
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({
          sectorId: 'SEC-01',
          dependencies: {
            required: [{ sectorId: 'SEC-MISSING', versionRange: '^1.0.0' }],
          },
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'MISSING_REQUIRED_DEPENDENCY',
  );

  // Self dependency
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({
          sectorId: 'SEC-01',
          dependencies: {
            required: [{ sectorId: 'SEC-01', versionRange: '^1.0.0' }],
          },
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'SELF_DEPENDENCY',
  );

  // Circular dependency with cycle path
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({
          sectorId: 'SEC-A',
          dependencies: { required: [{ sectorId: 'SEC-B', versionRange: '^1.0.0' }] },
        }),
        makeManifest({
          sectorId: 'SEC-B',
          dependencies: { required: [{ sectorId: 'SEC-C', versionRange: '^1.0.0' }] },
        }),
        makeManifest({
          sectorId: 'SEC-C',
          dependencies: { required: [{ sectorId: 'SEC-A', versionRange: '^1.0.0' }] },
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'DEPENDENCY_CYCLE' &&
      err.message.includes('->'),
  );

  // Invalid SemVer, leading-zero prereleases, numeric overflow, and malformed ranges
  assert.equal(isValidSemVer('1.0.0'), true);
  assert.equal(isValidSemVer('2.10.3+build.1'), true);
  assert.equal(isValidSemVer('1.0.0-alpha.1'), true);
  assert.equal(isValidSemVer('not-a-version'), false);
  assert.equal(isValidSemVer('1.0.0-01'), false);
  assert.equal(isValidSemVer('1.0.0-beta.01'), false);
  assert.equal(isValidSemVer('01.0.0'), false);
  assert.equal(isValidSemVer('99999999999999999999.0.0'), false);
  assert.equal(isValidSemVerRange('1.x'), false);
  assert.equal(isValidSemVerRange('v1.0.0'), false);
  assert.equal(isValidSemVerRange('>='), false);
  assert.equal(isValidSemVerRange('1.0.0 - 2.0.0'), false);
  assert.equal(isValidSemVerRange('^1.0.0-01'), false);
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({ sectorId: 'SEC-01', version: '1.0.0-01' }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError && err.code === 'INVALID_SEMVER',
  );
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({
          sectorId: 'SEC-01',
          version: '99999999999999999999.0.0',
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError && err.code === 'INVALID_SEMVER',
  );

  // Prerelease range semantics: stable ranges must NOT accept prereleases,
  // while explicit prerelease ranges on the same [major, minor, patch] tuple do.
  assert.equal(satisfiesSemVerRange('1.1.0-beta.1', '^1.0.0'), false);
  assert.equal(satisfiesSemVerRange('1.0.0-alpha.1', '*'), false);
  assert.equal(satisfiesSemVerRange('1.1.0-beta.1', '^1.0.0-beta.1'), false);
  assert.equal(satisfiesSemVerRange('1.0.0-beta.2', '^1.0.0-beta.1'), true);
  assert.equal(satisfiesSemVerRange('1.0.0-alpha.2', '>=1.0.0-alpha.1 <1.0.0'), true);
  assert.equal(satisfiesSemVerRange('1.2.0', '^2.0.0'), false);
  assert.equal(satisfiesSemVerRange('1.2.3', '^1.0.0'), true);
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({ sectorId: 'SEC-A', version: '1.0.0' }),
        makeManifest({
          sectorId: 'SEC-B',
          dependencies: { required: [{ sectorId: 'SEC-A', versionRange: '^2.0.0' }] },
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'INCOMPATIBLE_DEPENDENCY_VERSION',
  );

  // Incompatible minCoreVersion
  assert.throws(
    () =>
      validateAndResolveSectorManifests(
        [
          makeManifest({
            sectorId: 'SEC-A',
            compatibilityRequirements: { minCoreVersion: '2.0.0' },
          }),
        ],
        '1.0.0',
      ),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'INCOMPATIBLE_CORE_VERSION',
  );

  // Forbidden core -> operational dependency
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({ sectorId: 'SEC-OP', kind: 'OPERATIONAL' }),
        makeManifest({
          sectorId: 'SEC-CORE',
          kind: 'CORE',
          dependencies: { required: [{ sectorId: 'SEC-OP', versionRange: '^1.0.0' }] },
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'FORBIDDEN_CORE_DEPENDENCY',
  );
});

test('AC-007-04: optional dependencies degrade gracefully when absent/incompatible, order when compatible, and reject optional cycles', () => {
  // Absent optional dependency
  const absentManifests: SectorManifest[] = [
    makeManifest({
      sectorId: 'SEC-08',
      dependencies: {
        required: [],
        optional: [
          {
            sectorId: 'SEC-04-ACADEMIC',
            versionRange: '^1.0.0',
            capability: 'comm.auto_class_groups',
            fallbackMode: 'MANUAL_GROUP_CREATION_ONLY',
          },
        ],
      },
      permissions: [{ key: 'comm.use', descriptionAr: 'التواصل' }],
    }),
  ];

  const absentRegistry = new SectorRegistryService(absentManifests);
  absentRegistry.onModuleInit();
  assert.deepEqual(absentRegistry.getLoadOrder(), ['SEC-08']);
  assert.equal(
    absentRegistry.isCapabilityAvailable('SEC-08', 'comm.auto_class_groups'),
    false,
  );
  const absentStatuses = absentRegistry.getOptionalDependencyStatuses('SEC-08');
  assert.equal(absentStatuses.length, 1);
  assert.equal(absentStatuses[0].status, 'ABSENT');
  assert.equal(absentStatuses[0].fallbackMode, 'MANUAL_GROUP_CREATION_ONLY');
  assert.deepEqual(
    absentRegistry.getManifest('SEC-08')?.permissions.map((p) => p.key),
    ['comm.use'],
  );

  // Incompatible optional dependency
  const incompatibleManifests: SectorManifest[] = [
    makeManifest({ sectorId: 'SEC-04-ACADEMIC', version: '0.9.0' }),
    ...absentManifests,
  ];
  const incompatRegistry = new SectorRegistryService(incompatibleManifests);
  incompatRegistry.onModuleInit();
  assert.equal(
    incompatRegistry.isCapabilityAvailable('SEC-08', 'comm.auto_class_groups'),
    false,
  );
  assert.equal(
    incompatRegistry.getOptionalDependencyStatuses('SEC-08')[0].status,
    'INCOMPATIBLE',
  );

  // Compatible optional dependency
  const compatibleManifests: SectorManifest[] = [
    makeManifest({ sectorId: 'SEC-04-ACADEMIC', version: '1.2.0' }),
    ...absentManifests,
  ];
  const compatRegistry = new SectorRegistryService(compatibleManifests);
  compatRegistry.onModuleInit();
  assert.equal(
    compatRegistry.isCapabilityAvailable('SEC-08', 'comm.auto_class_groups'),
    true,
  );
  assert.deepEqual(compatRegistry.getLoadOrder(), ['SEC-04-ACADEMIC', 'SEC-08']);

  // Duplicate required dependency
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({ sectorId: 'SEC-A' }),
        makeManifest({
          sectorId: 'SEC-B',
          dependencies: {
            required: [
              { sectorId: 'SEC-A', versionRange: '^1.0.0' },
              { sectorId: 'SEC-A', versionRange: '^1.0.0' },
            ],
          },
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'DUPLICATE_DEPENDENCY_DECLARATION',
  );

  // Dependency declared as both required and optional
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({ sectorId: 'SEC-A' }),
        makeManifest({
          sectorId: 'SEC-B',
          dependencies: {
            required: [{ sectorId: 'SEC-A', versionRange: '^1.0.0' }],
            optional: [
              {
                sectorId: 'SEC-A',
                versionRange: '^1.0.0',
                capability: 'b.cap',
                fallbackMode: 'DISABLED',
              },
            ],
          },
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'DUPLICATE_DEPENDENCY_DECLARATION',
  );

  // Ambiguous optional capability across multiple optional dependencies
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({ sectorId: 'SEC-A', version: '1.0.0' }),
        makeManifest({ sectorId: 'SEC-B', version: '2.0.0' }),
        makeManifest({
          sectorId: 'SEC-C',
          dependencies: {
            required: [],
            optional: [
              {
                sectorId: 'SEC-A',
                versionRange: '^1.0.0',
                capability: 'shared.cap',
                fallbackMode: 'FALLBACK_A',
              },
              {
                sectorId: 'SEC-B',
                versionRange: '^1.0.0',
                capability: 'shared.cap',
                fallbackMode: 'FALLBACK_B',
              },
            ],
          },
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'AMBIGUOUS_OPTIONAL_CAPABILITY',
  );

  // Shuffled optional dependencies & shuffled manifests produce identical availability & status order
  const optProviderA = makeManifest({ sectorId: 'SEC-OPT-A', version: '1.0.0' });
  const optProviderB = makeManifest({ sectorId: 'SEC-OPT-B', version: '2.0.0' });
  const consumerOrder1 = makeManifest({
    sectorId: 'SEC-CONSUMER',
    dependencies: {
      required: [],
      optional: [
        {
          sectorId: 'SEC-OPT-B',
          versionRange: '^1.0.0',
          capability: 'cap.b',
          fallbackMode: 'OFF',
        },
        {
          sectorId: 'SEC-OPT-A',
          versionRange: '^1.0.0',
          capability: 'cap.a',
          fallbackMode: 'OFF',
        },
      ],
    },
  });
  const consumerOrder2 = makeManifest({
    sectorId: 'SEC-CONSUMER',
    dependencies: {
      required: [],
      optional: [...consumerOrder1.dependencies.optional!].reverse(),
    },
  });
  const reg1 = new SectorRegistryService([
    optProviderA,
    optProviderB,
    consumerOrder1,
  ]);
  const reg2 = new SectorRegistryService([
    consumerOrder2,
    optProviderB,
    optProviderA,
  ]);
  reg1.onModuleInit();
  reg2.onModuleInit();
  assert.deepEqual(
    reg1.getOptionalDependencyStatuses('SEC-CONSUMER'),
    reg2.getOptionalDependencyStatuses('SEC-CONSUMER'),
  );
  assert.equal(reg1.isCapabilityAvailable('SEC-CONSUMER', 'cap.a'), true);
  assert.equal(reg1.isCapabilityAvailable('SEC-CONSUMER', 'cap.b'), false);
  assert.equal(reg2.isCapabilityAvailable('SEC-CONSUMER', 'cap.a'), true);
  assert.equal(reg2.isCapabilityAvailable('SEC-CONSUMER', 'cap.b'), false);

  // Compatible optional edge introducing a cycle must be rejected
  assert.throws(
    () =>
      validateAndResolveSectorManifests([
        makeManifest({
          sectorId: 'SEC-A',
          dependencies: {
            required: [{ sectorId: 'SEC-B', versionRange: '^1.0.0' }],
          },
        }),
        makeManifest({
          sectorId: 'SEC-B',
          dependencies: {
            required: [],
            optional: [
              {
                sectorId: 'SEC-A',
                versionRange: '^1.0.0',
                capability: 'b.optional_a',
                fallbackMode: 'DISABLED',
              },
            ],
          },
        }),
      ]),
    (err: unknown) =>
      err instanceof SectorManifestValidationError &&
      err.code === 'DEPENDENCY_CYCLE',
  );
});

test('AC-007-05: real Nest bootstrap succeeds on valid registry and fails fast before listening on invalid registry', async () => {
  @Module({
    imports: [SectorRegistryModule.register(SECTOR_MANIFESTS)],
  })
  class ValidBootstrapModule {}

  const validApp = await NestFactory.create(ValidBootstrapModule, {
    logger: false,
  });
  try {
    await validApp.init();
    const registry = validApp.get(SectorRegistryService);
    assert.equal(registry.getLoadOrder().length, SECTOR_MANIFESTS.length);
  } finally {
    await validApp.close();
  }

  @Module({
    imports: [
      SectorRegistryModule.register([
        makeManifest({
          sectorId: 'SEC-CYCLE-1',
          dependencies: {
            required: [{ sectorId: 'SEC-CYCLE-2', versionRange: '^1.0.0' }],
          },
        }),
        makeManifest({
          sectorId: 'SEC-CYCLE-2',
          dependencies: {
            required: [{ sectorId: 'SEC-CYCLE-1', versionRange: '^1.0.0' }],
          },
        }),
      ]),
    ],
  })
  class InvalidBootstrapModule {}

  await assert.rejects(async () => {
    const invalidApp = await NestFactory.create(InvalidBootstrapModule, {
      logger: false,
    });
    await invalidApp.init();
  }, SectorManifestValidationError);
});

test('AC-007-07: DAG validation benchmark completes in < 100ms on representative 20-sector fixture', () => {
  const fixture: SectorManifest[] = [
    makeManifest({ sectorId: 'CORE-01', kind: 'CORE' }),
    makeManifest({
      sectorId: 'CORE-02',
      kind: 'CORE',
      dependencies: { required: [{ sectorId: 'CORE-01', versionRange: '^1.0.0' }] },
    }),
  ];

  for (let i = 1; i <= 18; i += 1) {
    const id = `SEC-${String(i).padStart(2, '0')}`;
    const required = [
      { sectorId: 'CORE-01', versionRange: '^1.0.0' },
      { sectorId: 'CORE-02', versionRange: '^1.0.0' },
    ];
    if (i > 1) {
      required.push({
        sectorId: `SEC-${String(i - 1).padStart(2, '0')}`,
        versionRange: '^1.0.0',
      });
    }
    fixture.push(
      makeManifest({
        sectorId: id,
        dependencies: { required },
        permissions: [{ key: `sec${i}.view`, descriptionAr: 'عرض' }],
      }),
    );
  }

  const start = performance.now();
  const result = validateAndResolveSectorManifests(fixture);
  const elapsedMs = performance.now() - start;

  assert.equal(result.loadOrder.length, 20);
  assert.ok(
    elapsedMs < 100,
    `Expected DAG validation < 100ms, got ${elapsedMs.toFixed(4)}ms`,
  );
});
