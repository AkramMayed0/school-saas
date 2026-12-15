import 'reflect-metadata';
import * as assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { Inject, Injectable, Module, OnModuleInit } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

/**
 * PoC-01: SectorManifest Explicit Registry & DAG Validation (TSK-11-006 / HYP-01)
 *
 * Hypothesis:
 *   An explicit SectorManifest registry for 3 sectors (SEC-04, SEC-05, SEC-08) in NestJS
 *   detects dependency cycles, duplicate keys, and missing dependencies at startup in < 100ms
 *   without DI circular-dependency complexity.
 *
 * Note:
 *   Experimental `dependsOn` edges used in this PoC (e.g., SEC-05 -> SEC-04, SEC-08 -> [SEC-04, SEC-05])
 *   are synthetic test topology only for DAG validation — NOT approved production sector dependencies.
 */

export interface SectorManifest {
  key: string;
  name: string;
  version: string;
  dependsOn: string[];
  permissions: string[];
}

export class ManifestValidationError extends Error {
  constructor(
    public readonly code: 'DUPLICATE_KEY' | 'MISSING_DEPENDENCY' | 'DEPENDENCY_CYCLE',
    message: string,
  ) {
    super(message);
    this.name = 'ManifestValidationError';
  }
}

export function validateSectorManifestsDag(manifests: SectorManifest[]): string[] {
  const byKey = new Map<string, SectorManifest>();

  // 1. Duplicate key check
  for (const manifest of manifests) {
    if (byKey.has(manifest.key)) {
      throw new ManifestValidationError(
        'DUPLICATE_KEY',
        `Duplicate sector manifest key detected: "${manifest.key}"`,
      );
    }
    byKey.set(manifest.key, manifest);
  }

  // 2. Missing dependency check
  for (const manifest of manifests) {
    for (const dep of manifest.dependsOn) {
      if (!byKey.has(dep)) {
        throw new ManifestValidationError(
          'MISSING_DEPENDENCY',
          `Sector "${manifest.key}" declares missing dependency "${dep}"`,
        );
      }
    }
  }

  // 3. Cycle detection & deterministic topological sort (Kahn's algorithm)
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  for (const key of byKey.keys()) {
    inDegree.set(key, 0);
    dependents.set(key, []);
  }
  for (const manifest of manifests) {
    for (const dep of manifest.dependsOn) {
      dependents.get(dep)!.push(manifest.key);
      inDegree.set(manifest.key, (inDegree.get(manifest.key) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [key, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(key);
  }
  queue.sort();

  const order: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);
    for (const next of dependents.get(current) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) {
        queue.push(next);
        queue.sort();
      }
    }
  }

  if (order.length !== manifests.length) {
    const cycleNodes = [...inDegree.entries()]
      .filter(([, deg]) => deg > 0)
      .map(([k]) => k);
    throw new ManifestValidationError(
      'DEPENDENCY_CYCLE',
      `Dependency cycle detected involving sectors: ${cycleNodes.join(' -> ')}`,
    );
  }

  return order;
}

const SECTOR_MANIFESTS_TOKEN = 'POC01_SECTOR_MANIFESTS';

@Injectable()
class PocSectorRegistry implements OnModuleInit {
  public loadOrder: string[] = [];
  public validationDurationMs = 0;

  constructor(
    @Inject(SECTOR_MANIFESTS_TOKEN)
    private readonly manifests: SectorManifest[],
  ) {}

  onModuleInit(): void {
    const start = performance.now();
    this.loadOrder = validateSectorManifestsDag(this.manifests);
    this.validationDurationMs = performance.now() - start;
  }
}

function createPocModule(manifests: SectorManifest[]) {
  @Module({
    providers: [
      { provide: SECTOR_MANIFESTS_TOKEN, useValue: manifests },
      PocSectorRegistry,
    ],
    exports: [PocSectorRegistry],
  })
  class DynamicPocSectorModule {}
  return DynamicPocSectorModule;
}

export interface Poc01Result {
  poc: 'PoC-01';
  hypothesis: 'HYP-01';
  thresholdMs: number;
  valid3SectorBootMs: number;
  dagValidationMs: number;
  validLoadOrder: string[];
  cycleDetected: boolean;
  duplicateDetected: boolean;
  missingDependencyDetected: boolean;
  experimentalTopologyNote: string;
  hypothesisPassed: boolean;
}

export async function runPoc01(): Promise<Poc01Result> {
  // Official sector names:
  // SEC-04 = Academic Management, SEC-05 = Students & Admissions, SEC-08 = Communication & Groups
  // (Experimental dependsOn edges below are synthetic test topology only, not approved production deps)
  const validManifests: SectorManifest[] = [
    {
      key: 'SEC-04',
      name: 'Academic Management',
      version: '1.0.0',
      dependsOn: [],
      permissions: ['academic.view', 'academic.manage'],
    },
    {
      key: 'SEC-05',
      name: 'Students & Admissions',
      version: '1.0.0',
      dependsOn: ['SEC-04'],
      permissions: ['students.view', 'students.manage'],
    },
    {
      key: 'SEC-08',
      name: 'Communication & Groups',
      version: '1.0.0',
      dependsOn: ['SEC-04', 'SEC-05'],
      permissions: ['communication.view', 'communication.send'],
    },
  ];

  // Case 1: Valid 3-sector NestJS bootstrap
  const bootStart = performance.now();
  const app = await NestFactory.createApplicationContext(createPocModule(validManifests), {
    logger: false,
  });
  const valid3SectorBootMs = Number((performance.now() - bootStart).toFixed(3));
  const registry = app.get(PocSectorRegistry);
  const dagValidationMs = Number(registry.validationDurationMs.toFixed(4));
  const validLoadOrder = [...registry.loadOrder];
  await app.close();

  assert.deepEqual(validLoadOrder, ['SEC-04', 'SEC-05', 'SEC-08']);

  // Case 2: Intentional cycle (A -> B -> C -> A) must fail NestJS startup
  const cycleManifests: SectorManifest[] = [
    { key: 'SEC-A', name: 'A', version: '1.0.0', dependsOn: ['SEC-C'], permissions: [] },
    { key: 'SEC-B', name: 'B', version: '1.0.0', dependsOn: ['SEC-A'], permissions: [] },
    { key: 'SEC-C', name: 'C', version: '1.0.0', dependsOn: ['SEC-B'], permissions: [] },
  ];
  let cycleDetected = false;
  try {
    const cycleApp = await NestFactory.createApplicationContext(createPocModule(cycleManifests), {
      logger: false,
    });
    await cycleApp.close();
  } catch (err) {
    cycleDetected = err instanceof ManifestValidationError && err.code === 'DEPENDENCY_CYCLE';
  }
  assert.equal(cycleDetected, true, 'Cycle A -> B -> C -> A must reject startup');

  // Case 3: Duplicate sector key must fail NestJS startup
  const duplicateManifests: SectorManifest[] = [
    validManifests[0],
    { ...validManifests[0], name: 'Duplicate Academic Management' },
  ];
  let duplicateDetected = false;
  try {
    const dupApp = await NestFactory.createApplicationContext(createPocModule(duplicateManifests), {
      logger: false,
    });
    await dupApp.close();
  } catch (err) {
    duplicateDetected = err instanceof ManifestValidationError && err.code === 'DUPLICATE_KEY';
  }
  assert.equal(duplicateDetected, true, 'Duplicate key must reject startup');

  // Case 4: Missing dependency must fail NestJS startup
  const missingDepManifests: SectorManifest[] = [
    { key: 'SEC-08', name: 'Communication & Groups', version: '1.0.0', dependsOn: ['SEC-99'], permissions: [] },
  ];
  let missingDependencyDetected = false;
  try {
    const missApp = await NestFactory.createApplicationContext(createPocModule(missingDepManifests), {
      logger: false,
    });
    await missApp.close();
  } catch (err) {
    missingDependencyDetected =
      err instanceof ManifestValidationError && err.code === 'MISSING_DEPENDENCY';
  }
  assert.equal(missingDependencyDetected, true, 'Missing dependency must reject startup');

  const thresholdMs = 100;
  const hypothesisPassed =
    cycleDetected &&
    duplicateDetected &&
    missingDependencyDetected &&
    dagValidationMs < thresholdMs;

  return {
    poc: 'PoC-01',
    hypothesis: 'HYP-01',
    thresholdMs,
    valid3SectorBootMs,
    dagValidationMs,
    validLoadOrder,
    cycleDetected,
    duplicateDetected,
    missingDependencyDetected,
    experimentalTopologyNote:
      'Experimental dependsOn edges (SEC-05->SEC-04, SEC-08->[SEC-04,SEC-05]) are synthetic test topology only, not approved production sector dependencies.',
    hypothesisPassed,
  };
}

if (require.main === module) {
  runPoc01().then((res) => {
    console.log(JSON.stringify(res, null, 2));
    if (!res.hypothesisPassed) process.exitCode = 1;
  });
}
