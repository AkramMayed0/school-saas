import { performance } from 'node:perf_hooks';
import {
  OptionalDependencyResolution,
  PLATFORM_CORE_VERSION,
  SectorManifest,
  SectorManifestValidationResult,
} from '@school-saas/shared';
import {
  compareSemVer,
  isValidSemVer,
  isValidSemVerRange,
  parseSemVer,
  satisfiesSemVerRange,
} from './semver.util';

export type SectorManifestValidationErrorCode =
  | 'INVALID_CORE_VERSION'
  | 'INVALID_SECTOR_ID'
  | 'DUPLICATE_SECTOR_ID'
  | 'INVALID_SEMVER'
  | 'INVALID_VERSION_RANGE'
  | 'INCOMPATIBLE_CORE_VERSION'
  | 'INVALID_KEY_NAMESPACE'
  | 'DUPLICATE_PERMISSION_KEY'
  | 'DUPLICATE_CONFIG_KEY'
  | 'FORBIDDEN_CORE_DEPENDENCY'
  | 'DUPLICATE_DEPENDENCY_DECLARATION'
  | 'AMBIGUOUS_OPTIONAL_CAPABILITY'
  | 'SELF_DEPENDENCY'
  | 'MISSING_REQUIRED_DEPENDENCY'
  | 'INCOMPATIBLE_DEPENDENCY_VERSION'
  | 'DEPENDENCY_CYCLE';

export class SectorManifestValidationError extends Error {
  constructor(
    public readonly code: SectorManifestValidationErrorCode,
    message: string,
    public readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = 'SectorManifestValidationError';
  }
}

const SECTOR_ID_REGEX = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const NAMESPACED_KEY_REGEX = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;

function findCyclePath(
  nodes: readonly string[],
  adjacency: ReadonlyMap<string, Iterable<string>>,
): string[] {
  const state = new Map<string, 'UNVISITED' | 'VISITING' | 'VISITED'>();
  const stack: string[] = [];

  for (const node of nodes) {
    state.set(node, 'UNVISITED');
  }

  function dfs(current: string): string[] | null {
    state.set(current, 'VISITING');
    stack.push(current);

    const neighbors = [...(adjacency.get(current) ?? [])].sort((a, b) =>
      a.localeCompare(b, 'en'),
    );
    for (const next of neighbors) {
      const nextState = state.get(next);
      if (nextState === 'VISITING') {
        const cycleStart = stack.indexOf(next);
        return [...stack.slice(cycleStart), next];
      }
      if (nextState === 'UNVISITED') {
        const found = dfs(next);
        if (found) return found;
      }
    }

    stack.pop();
    state.set(current, 'VISITED');
    return null;
  }

  for (const node of [...nodes].sort((a, b) => a.localeCompare(b, 'en'))) {
    if (state.get(node) === 'UNVISITED') {
      const found = dfs(node);
      if (found) return found;
    }
  }

  return [...nodes];
}

export function validateAndResolveSectorManifests(
  manifests: readonly SectorManifest[],
  coreVersion: string = PLATFORM_CORE_VERSION,
): SectorManifestValidationResult {
  const start = performance.now();

  const parsedCore = parseSemVer(coreVersion);
  if (!parsedCore) {
    throw new SectorManifestValidationError(
      'INVALID_CORE_VERSION',
      `Invalid platform core SemVer version "${coreVersion}".`,
      { coreVersion },
    );
  }

  const byId = new Map<string, SectorManifest>();
  const seenPermissionKeys = new Map<string, string>();
  const seenConfigKeys = new Map<string, string>();

  // 1. Validate individual manifests, unique sectorIds, SemVer, and key namespacing/collisions
  for (const manifest of manifests) {
    if (!SECTOR_ID_REGEX.test(manifest.sectorId)) {
      throw new SectorManifestValidationError(
        'INVALID_SECTOR_ID',
        `Invalid sectorId "${manifest.sectorId}". Expected uppercase alphanumeric segments separated by hyphens (e.g. "SEC-08-COMMUNICATION").`,
        { sectorId: manifest.sectorId },
      );
    }

    if (byId.has(manifest.sectorId)) {
      throw new SectorManifestValidationError(
        'DUPLICATE_SECTOR_ID',
        `Duplicate sectorId "${manifest.sectorId}" detected in SECTOR_MANIFESTS.`,
        { sectorId: manifest.sectorId },
      );
    }

    if (!isValidSemVer(manifest.version)) {
      throw new SectorManifestValidationError(
        'INVALID_SEMVER',
        `Sector "${manifest.sectorId}" has invalid SemVer version "${manifest.version}".`,
        { sectorId: manifest.sectorId, version: manifest.version },
      );
    }

    if (manifest.compatibilityRequirements) {
      const { minCoreVersion } = manifest.compatibilityRequirements;
      const parsedMinCore = parseSemVer(minCoreVersion);
      if (!parsedMinCore) {
        throw new SectorManifestValidationError(
          'INVALID_SEMVER',
          `Sector "${manifest.sectorId}" has invalid minCoreVersion "${minCoreVersion}".`,
          { sectorId: manifest.sectorId, minCoreVersion },
        );
      }
      if (compareSemVer(parsedCore, parsedMinCore) < 0) {
        throw new SectorManifestValidationError(
          'INCOMPATIBLE_CORE_VERSION',
          `Sector "${manifest.sectorId}" requires core version >= "${minCoreVersion}", but current core version is "${coreVersion}".`,
          {
            sectorId: manifest.sectorId,
            minCoreVersion,
            coreVersion,
          },
        );
      }
    }

    for (const perm of manifest.permissions) {
      if (!NAMESPACED_KEY_REGEX.test(perm.key)) {
        throw new SectorManifestValidationError(
          'INVALID_KEY_NAMESPACE',
          `Sector "${manifest.sectorId}" declares invalid permission key "${perm.key}". Expected dot-namespaced lowercase key (e.g. "groups.view").`,
          { sectorId: manifest.sectorId, key: perm.key, kind: 'permission' },
        );
      }
      const owner = seenPermissionKeys.get(perm.key);
      if (owner) {
        throw new SectorManifestValidationError(
          'DUPLICATE_PERMISSION_KEY',
          `Duplicate permission key "${perm.key}" declared by "${manifest.sectorId}" (already owned by "${owner}").`,
          { sectorId: manifest.sectorId, existingOwner: owner, key: perm.key },
        );
      }
      seenPermissionKeys.set(perm.key, manifest.sectorId);
    }

    for (const cfg of manifest.configurationDefinitions ?? []) {
      if (!NAMESPACED_KEY_REGEX.test(cfg.key)) {
        throw new SectorManifestValidationError(
          'INVALID_KEY_NAMESPACE',
          `Sector "${manifest.sectorId}" declares invalid configuration key "${cfg.key}". Expected dot-namespaced lowercase key (e.g. "groups.max_members").`,
          { sectorId: manifest.sectorId, key: cfg.key, kind: 'configuration' },
        );
      }
      const owner = seenConfigKeys.get(cfg.key);
      if (owner) {
        throw new SectorManifestValidationError(
          'DUPLICATE_CONFIG_KEY',
          `Duplicate configuration key "${cfg.key}" declared by "${manifest.sectorId}" (already owned by "${owner}").`,
          { sectorId: manifest.sectorId, existingOwner: owner, key: cfg.key },
        );
      }
      seenConfigKeys.set(cfg.key, manifest.sectorId);
    }

    byId.set(manifest.sectorId, manifest);
  }

  // 2. Validate dependencies, core dependency direction, and optional fallback metadata
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, Set<string>>();
  const dependencyEdges = new Map<string, Set<string>>();
  const optionalDependenciesBySector: Record<string, readonly OptionalDependencyResolution[]> = {};

  for (const id of byId.keys()) {
    inDegree.set(id, 0);
    dependents.set(id, new Set());
    dependencyEdges.set(id, new Set());
  }

  const addDagEdge = (providerId: string, consumerId: string) => {
    const set = dependents.get(providerId)!;
    if (!set.has(consumerId)) {
      set.add(consumerId);
      inDegree.set(consumerId, (inDegree.get(consumerId) ?? 0) + 1);
      dependencyEdges.get(consumerId)!.add(providerId);
    }
  };

  for (const manifest of manifests) {
    const seenRequiredDeps = new Set<string>();
    for (const req of manifest.dependencies.required) {
      if (seenRequiredDeps.has(req.sectorId)) {
        throw new SectorManifestValidationError(
          'DUPLICATE_DEPENDENCY_DECLARATION',
          `Sector "${manifest.sectorId}" declares duplicate required dependency "${req.sectorId}".`,
          { sectorId: manifest.sectorId, dependencyId: req.sectorId },
        );
      }
      seenRequiredDeps.add(req.sectorId);

      if (!isValidSemVerRange(req.versionRange)) {
        throw new SectorManifestValidationError(
          'INVALID_VERSION_RANGE',
          `Sector "${manifest.sectorId}" has invalid required versionRange "${req.versionRange}" for dependency "${req.sectorId}".`,
          {
            sectorId: manifest.sectorId,
            dependencyId: req.sectorId,
            versionRange: req.versionRange,
          },
        );
      }

      if (req.sectorId === manifest.sectorId) {
        throw new SectorManifestValidationError(
          'SELF_DEPENDENCY',
          `Sector "${manifest.sectorId}" cannot declare a required self-dependency.`,
          { sectorId: manifest.sectorId, dependencyId: req.sectorId },
        );
      }

      const target = byId.get(req.sectorId);
      if (!target) {
        throw new SectorManifestValidationError(
          'MISSING_REQUIRED_DEPENDENCY',
          `Sector "${manifest.sectorId}" declares missing required dependency "${req.sectorId}".`,
          { sectorId: manifest.sectorId, dependencyId: req.sectorId },
        );
      }

      if (manifest.kind === 'CORE' && target.kind === 'OPERATIONAL') {
        throw new SectorManifestValidationError(
          'FORBIDDEN_CORE_DEPENDENCY',
          `Core sector "${manifest.sectorId}" must not depend on operational sector "${target.sectorId}".`,
          { sectorId: manifest.sectorId, dependencyId: target.sectorId },
        );
      }

      if (!satisfiesSemVerRange(target.version, req.versionRange)) {
        throw new SectorManifestValidationError(
          'INCOMPATIBLE_DEPENDENCY_VERSION',
          `Sector "${manifest.sectorId}" requires "${req.sectorId}" matching "${req.versionRange}", but found "${target.version}".`,
          {
            sectorId: manifest.sectorId,
            dependencyId: req.sectorId,
            requiredRange: req.versionRange,
            actualVersion: target.version,
          },
        );
      }

      addDagEdge(target.sectorId, manifest.sectorId);
    }

    const optResolutions: OptionalDependencyResolution[] = [];
    const seenOptionalDeps = new Set<string>();
    const seenOptionalCapabilities = new Set<string>();
    for (const opt of manifest.dependencies.optional ?? []) {
      if (seenRequiredDeps.has(opt.sectorId)) {
        throw new SectorManifestValidationError(
          'DUPLICATE_DEPENDENCY_DECLARATION',
          `Sector "${manifest.sectorId}" declares "${opt.sectorId}" as both required and optional.`,
          { sectorId: manifest.sectorId, dependencyId: opt.sectorId },
        );
      }
      if (seenOptionalDeps.has(opt.sectorId)) {
        throw new SectorManifestValidationError(
          'DUPLICATE_DEPENDENCY_DECLARATION',
          `Sector "${manifest.sectorId}" declares duplicate optional dependency "${opt.sectorId}".`,
          { sectorId: manifest.sectorId, dependencyId: opt.sectorId },
        );
      }
      seenOptionalDeps.add(opt.sectorId);

      if (seenOptionalCapabilities.has(opt.capability)) {
        throw new SectorManifestValidationError(
          'AMBIGUOUS_OPTIONAL_CAPABILITY',
          `Sector "${manifest.sectorId}" declares ambiguous optional capability "${opt.capability}" across multiple optional dependencies.`,
          {
            sectorId: manifest.sectorId,
            dependencyId: opt.sectorId,
            capability: opt.capability,
          },
        );
      }
      seenOptionalCapabilities.add(opt.capability);

      if (!isValidSemVerRange(opt.versionRange)) {
        throw new SectorManifestValidationError(
          'INVALID_VERSION_RANGE',
          `Sector "${manifest.sectorId}" has invalid optional versionRange "${opt.versionRange}" for dependency "${opt.sectorId}".`,
          {
            sectorId: manifest.sectorId,
            dependencyId: opt.sectorId,
            versionRange: opt.versionRange,
          },
        );
      }

      if (opt.sectorId === manifest.sectorId) {
        throw new SectorManifestValidationError(
          'SELF_DEPENDENCY',
          `Sector "${manifest.sectorId}" cannot declare an optional self-dependency.`,
          { sectorId: manifest.sectorId, dependencyId: opt.sectorId },
        );
      }

      const target = byId.get(opt.sectorId);
      if (!target) {
        optResolutions.push(
          Object.freeze({
            sectorId: opt.sectorId,
            capability: opt.capability,
            fallbackMode: opt.fallbackMode,
            expectedVersionRange: opt.versionRange,
            status: 'ABSENT',
            isAvailable: false,
          }),
        );
        continue;
      }

      if (manifest.kind === 'CORE' && target.kind === 'OPERATIONAL') {
        throw new SectorManifestValidationError(
          'FORBIDDEN_CORE_DEPENDENCY',
          `Core sector "${manifest.sectorId}" must not declare an optional dependency on operational sector "${target.sectorId}".`,
          { sectorId: manifest.sectorId, dependencyId: target.sectorId },
        );
      }

      if (!satisfiesSemVerRange(target.version, opt.versionRange)) {
        optResolutions.push(
          Object.freeze({
            sectorId: opt.sectorId,
            capability: opt.capability,
            fallbackMode: opt.fallbackMode,
            expectedVersionRange: opt.versionRange,
            actualVersion: target.version,
            status: 'INCOMPATIBLE',
            isAvailable: false,
          }),
        );
        continue;
      }

      optResolutions.push(
        Object.freeze({
          sectorId: opt.sectorId,
          capability: opt.capability,
          fallbackMode: opt.fallbackMode,
          expectedVersionRange: opt.versionRange,
          actualVersion: target.version,
          status: 'AVAILABLE',
          isAvailable: true,
        }),
      );

      // Compatible optional edges participate in DAG ordering and cycle detection.
      addDagEdge(target.sectorId, manifest.sectorId);
    }

    optResolutions.sort(
      (a, b) =>
        a.capability.localeCompare(b.capability, 'en') ||
        a.sectorId.localeCompare(b.sectorId, 'en'),
    );
    optionalDependenciesBySector[manifest.sectorId] = Object.freeze(optResolutions);
  }

  // 3. Deterministic topological sort (Kahn's algorithm with lexicographical tie-breaking)
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  queue.sort((a, b) => a.localeCompare(b, 'en'));

  const loadOrder: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    loadOrder.push(current);

    for (const next of dependents.get(current) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) {
        queue.push(next);
        queue.sort((a, b) => a.localeCompare(b, 'en'));
      }
    }
  }

  if (loadOrder.length !== manifests.length) {
    const unresolvedNodes = [...inDegree.entries()]
      .filter(([, deg]) => deg > 0)
      .map(([id]) => id);
    const cyclePath = findCyclePath(unresolvedNodes, dependencyEdges);
    throw new SectorManifestValidationError(
      'DEPENDENCY_CYCLE',
      `Dependency cycle detected: ${cyclePath.join(' -> ')}.`,
      { cyclePath },
    );
  }

  const validationDurationMs = performance.now() - start;

  return Object.freeze({
    loadOrder: Object.freeze(loadOrder),
    validationDurationMs,
    optionalDependenciesBySector: Object.freeze(optionalDependenciesBySector),
  });
}
