import { Inject, Injectable, OnModuleInit, Optional } from '@nestjs/common';
import {
  OptionalDependencyResolution,
  PLATFORM_CORE_VERSION,
  SectorManifest,
  SectorManifestValidationResult,
} from '@school-saas/shared';
import { validateAndResolveSectorManifests } from './sector-manifest-validator';

export const SECTOR_MANIFESTS_TOKEN = 'SECTOR_MANIFESTS_TOKEN';
export const PLATFORM_CORE_VERSION_TOKEN = 'PLATFORM_CORE_VERSION_TOKEN';

function deepFreezeCopy<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    const cloned = value.map((item) => deepFreezeCopy(item));
    return Object.freeze(cloned) as unknown as T;
  }
  const clonedObj: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    clonedObj[key] = deepFreezeCopy(val);
  }
  return Object.freeze(clonedObj) as T;
}

@Injectable()
export class SectorRegistryService implements OnModuleInit {
  private readonly manifestsById = new Map<string, SectorManifest>();
  private validationResult: SectorManifestValidationResult | null = null;
  private orderedManifests: readonly SectorManifest[] = Object.freeze([]);

  constructor(
    @Inject(SECTOR_MANIFESTS_TOKEN)
    private readonly rawManifests: readonly SectorManifest[],
    @Optional()
    @Inject(PLATFORM_CORE_VERSION_TOKEN)
    private readonly coreVersion: string = PLATFORM_CORE_VERSION,
  ) {}

  onModuleInit(): void {
    const result = validateAndResolveSectorManifests(
      this.rawManifests,
      this.coreVersion,
    );

    this.manifestsById.clear();
    for (const manifest of this.rawManifests) {
      this.manifestsById.set(manifest.sectorId, deepFreezeCopy(manifest));
    }

    this.orderedManifests = Object.freeze(
      result.loadOrder.map((id) => this.manifestsById.get(id)!),
    );
    this.validationResult = result;
  }

  private ensureInitialized(): SectorManifestValidationResult {
    if (!this.validationResult) {
      this.onModuleInit();
    }
    return this.validationResult!;
  }

  getLoadOrder(): readonly string[] {
    return this.ensureInitialized().loadOrder;
  }

  getManifest(sectorId: string): SectorManifest | undefined {
    this.ensureInitialized();
    return this.manifestsById.get(sectorId);
  }

  getAllManifests(): readonly SectorManifest[] {
    this.ensureInitialized();
    return this.orderedManifests;
  }

  getOptionalDependencyStatuses(
    sectorId: string,
  ): readonly OptionalDependencyResolution[] {
    const result = this.ensureInitialized();
    return result.optionalDependenciesBySector[sectorId] ?? Object.freeze([]);
  }

  isCapabilityAvailable(sectorId: string, capability: string): boolean {
    const statuses = this.getOptionalDependencyStatuses(sectorId);
    const match = statuses.find((entry) => entry.capability === capability);
    return match ? match.isAvailable : false;
  }

  getValidationDurationMs(): number {
    return this.ensureInitialized().validationDurationMs;
  }
}
