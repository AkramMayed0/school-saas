import { PLATFORM_CORE_VERSION } from '@school-saas/shared';
import { SECTOR_MANIFESTS } from './sector-manifests';
import {
  SectorManifestValidationError,
  validateAndResolveSectorManifests,
} from './sector-manifest-validator';

function main(): void {
  try {
    const result = validateAndResolveSectorManifests(
      SECTOR_MANIFESTS,
      PLATFORM_CORE_VERSION,
    );
    console.log(
      `[sector-manifests] Validated ${SECTOR_MANIFESTS.length} sector manifest(s) in ${result.validationDurationMs.toFixed(4)} ms (core=${PLATFORM_CORE_VERSION}).`,
    );
    console.log(`[sector-manifests] Load order: ${result.loadOrder.join(' -> ')}`);
  } catch (error) {
    if (error instanceof SectorManifestValidationError) {
      console.error(
        `[sector-manifests] VALIDATION FAILED [${error.code}]: ${error.message}`,
      );
    } else {
      console.error('[sector-manifests] VALIDATION FAILED:', error);
    }
    process.exit(1);
  }
}

main();
