import type { CustomFieldEntityType } from './dynamic-fields';
import type { ModuleKey } from './index';

export const PLATFORM_CORE_VERSION = '1.0.0' as const;

export type SectorKind = 'CORE' | 'OPERATIONAL';

export type OrganizationType = 'SCHOOL' | 'MINISTRY' | 'OFFICE';

export interface RequiredSectorDependency {
  readonly sectorId: string;
  readonly versionRange: string;
}

export interface OptionalSectorDependency {
  readonly sectorId: string;
  readonly versionRange: string;
  readonly capability: string;
  readonly fallbackMode: string;
}

export interface SectorDependencies {
  readonly required: readonly RequiredSectorDependency[];
  readonly optional?: readonly OptionalSectorDependency[];
}

export interface SectorCapabilityDeclaration {
  readonly key: string;
  readonly allowedOrganizations: readonly OrganizationType[];
}

export interface SectorPermissionDeclaration {
  readonly key: string;
  readonly descriptionAr: string;
}

export type SectorConfigValueType =
  | 'BOOLEAN'
  | 'NUMBER'
  | 'STRING'
  | 'ENUM'
  | 'JSON';

export type SectorConfigScope = 'PLATFORM' | 'SCHOOL' | 'USER';

export interface SectorConfigurationDefinitionContract {
  readonly key: string;
  readonly valueType: SectorConfigValueType;
  readonly allowedScopes: readonly SectorConfigScope[];
  readonly defaultValue?: boolean | number | string | null;
  readonly descriptionAr?: string;
}

export type SectorEntityKey = CustomFieldEntityType | (string & {});

export interface SectorEntityRegistrationContract {
  readonly entityKey: SectorEntityKey;
  readonly labelAr: string;
  readonly supportsCustomFields?: boolean;
  readonly supportsFormBuilder?: boolean;
}

export interface SectorNavigationContribution {
  readonly key: string;
  readonly labelAr: string;
  readonly route: string;
  readonly requiredPermissions?: readonly string[];
}

export interface SectorServiceContracts {
  readonly provides?: readonly string[];
  readonly consumes?: readonly string[];
}

export interface SectorEventContracts {
  readonly publishes?: readonly string[];
  readonly subscribes?: readonly string[];
}

export interface SectorCompatibilityRequirements {
  readonly minCoreVersion: string;
}

export interface SectorManifest {
  readonly sectorId: string;
  readonly kind: SectorKind;
  readonly moduleKey?: ModuleKey;
  readonly version: string;
  readonly dependencies: SectorDependencies;
  readonly capabilities: readonly SectorCapabilityDeclaration[];
  readonly permissions: readonly SectorPermissionDeclaration[];
  readonly configurationDefinitions?: readonly SectorConfigurationDefinitionContract[];
  readonly customizableEntities?: readonly SectorEntityRegistrationContract[];
  readonly navigationContributions?: readonly SectorNavigationContribution[];
  readonly serviceContracts?: SectorServiceContracts;
  readonly eventContracts?: SectorEventContracts;
  readonly compatibilityRequirements?: SectorCompatibilityRequirements;
}

export type OptionalDependencyStatus = 'AVAILABLE' | 'ABSENT' | 'INCOMPATIBLE';

export interface OptionalDependencyResolution {
  readonly sectorId: string;
  readonly capability: string;
  readonly fallbackMode: string;
  readonly expectedVersionRange: string;
  readonly actualVersion?: string;
  readonly status: OptionalDependencyStatus;
  readonly isAvailable: boolean;
}

export interface SectorManifestValidationResult {
  readonly loadOrder: readonly string[];
  readonly validationDurationMs: number;
  readonly optionalDependenciesBySector: Readonly<
    Record<string, readonly OptionalDependencyResolution[]>
  >;
}
