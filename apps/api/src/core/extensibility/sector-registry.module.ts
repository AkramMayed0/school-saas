import { DynamicModule, Global, Module } from '@nestjs/common';
import { PLATFORM_CORE_VERSION, SectorManifest } from '@school-saas/shared';
import { SECTOR_MANIFESTS } from './sector-manifests';
import {
  PLATFORM_CORE_VERSION_TOKEN,
  SECTOR_MANIFESTS_TOKEN,
  SectorRegistryService,
} from './sector-registry.service';

@Global()
@Module({
  providers: [
    {
      provide: SECTOR_MANIFESTS_TOKEN,
      useValue: SECTOR_MANIFESTS,
    },
    {
      provide: PLATFORM_CORE_VERSION_TOKEN,
      useValue: PLATFORM_CORE_VERSION,
    },
    SectorRegistryService,
  ],
  exports: [SectorRegistryService],
})
export class SectorRegistryModule {
  static register(
    manifests: readonly SectorManifest[],
    coreVersion: string = PLATFORM_CORE_VERSION,
  ): DynamicModule {
    return {
      module: SectorRegistryModule,
      providers: [
        {
          provide: SECTOR_MANIFESTS_TOKEN,
          useValue: manifests,
        },
        {
          provide: PLATFORM_CORE_VERSION_TOKEN,
          useValue: coreVersion,
        },
        SectorRegistryService,
      ],
      exports: [SectorRegistryService],
    };
  }
}
