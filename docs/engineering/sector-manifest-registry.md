# SectorManifest & Explicit Registry (`TSK-11-007`)

## Overview
`school-saas` uses a **Modular Monolith** (`DEC-11-01`) with **Explicit Central Manifest Registration** (`ADR-11-01`).
All platform core modules and operational sectors declare a typed `SectorManifest` contract in `@school-saas/shared` and are registered explicitly in `apps/api/src/core/extensibility/sector-manifests.ts` (`SECTOR_MANIFESTS`).

> **Scope & Limitations:**
> - Compile-time & bootstrap validation only — **not** a runtime plugin engine and does **not** load code from the database.
> - Does **not** alter school module entitlements (`SchoolModule`), database schema, or RBAC authorization.
> - Optional dependency resolution exposes capability availability and fallback metadata only; it never grants permissions or bypasses guards.

## Sector Ownership & Compatibility Mapping

| Manifest ID | Kind | Current NestJS Module(s) | Intended Blueprint Sector | Permission Namespaces | Actual Required Dependencies |
|---|---|---|---|---|---|
| `SEC-01-TENANTS` | `CORE` | `TenantsModule`, `MinistryModule` | `SEC-01` (Tenants & Module Catalog) | _(none — guarded by `SuperAdminGuard` / `MinistryAdminGuard`)_ | _(none)_ |
| `SEC-02-RBAC` | `CORE` | `AuthModule`, `CustomRolesModule`, `AccessScopeModule`, `AuditLogModule`, `RateLimitModule` | `SEC-02` (Auth, RBAC & Audit) | `roles.*`, `audit_logs.*` | `SEC-01-TENANTS` |
| `SEC-03-SCHOOL-ADMIN` | `CORE` | `SchoolAdminModule` _(temporary compatibility mapping)_ | `SEC-04` (`academic.*`, `timetable.*`), `SEC-05` (`students.*`, `parents.*`), Staff/Overview | `overview.*`, `dashboard_layout.*`, `students.*`, `parents.*`, `staff.*`, `academic.*`, `timetable.*` | `SEC-01-TENANTS`, `SEC-02-RBAC` |
| `SEC-11-CUSTOMIZATION` | `CORE` | `CustomFieldsModule`, `SectorRegistryModule` | `SEC-11` (Customization & Extensibility) | `custom_fields.*` | `SEC-01-TENANTS`, `SEC-02-RBAC` |
| `SEC-04-HOMEWORK` | `OPERATIONAL` | `HomeworkModule` (`ModuleKey.HOMEWORK`) | `SEC-04` (Homework & Grades) | `homework.*`, `grades.*` | `SEC-01-TENANTS`, `SEC-02-RBAC` |
| `SEC-06-ATTENDANCE` | `OPERATIONAL` | `AttendanceModule` (`ModuleKey.ATTENDANCE`) | `SEC-06` (Attendance & Behavior) | `attendance.*` | `SEC-01-TENANTS`, `SEC-02-RBAC` |
| `SEC-07-FINANCE` | `OPERATIONAL` | `FinanceModule` (`ModuleKey.FINANCE`) | `SEC-07` (Finance & Fees) | `finance.*` | `SEC-01-TENANTS`, `SEC-02-RBAC` |
| `SEC-08-COMMUNICATION` | `OPERATIONAL` | `CommunicationModule` (`ModuleKey.COMMUNICATION`) | `SEC-08` (Communication) | `communication.*` | `SEC-01-TENANTS`, `SEC-02-RBAC` |
| `SEC-08-GROUPS` | `OPERATIONAL` | `GroupsModule` (`ModuleKey.GROUPS`) | `SEC-08` (Groups & Channels) | `groups.*` | `SEC-01-TENANTS`, `SEC-02-RBAC`, `SEC-08-COMMUNICATION` (`CommunicationGateway`) |
| `SEC-09-TRANSPORT` | `OPERATIONAL` | `TransportModule` (`ModuleKey.TRANSPORT`) | `SEC-09` (Transport) | `transport.*` | `SEC-01-TENANTS`, `SEC-02-RBAC` |

> **Owner Approval Note:** `SEC-03-SCHOOL-ADMIN` is a temporary compatibility manifest matching the current `SchoolAdminModule` boundary without inventing unimplemented NestJS modules or production edges. Splitting `SchoolAdminModule` into standalone `SEC-04-ACADEMIC` and `SEC-05-STUDENTS` manifests requires explicit owner approval (`@AkramMayed0`).

## Supported SemVer & Range Syntax
- **Version Syntax (SemVer 2.0.0):** `MAJOR.MINOR.PATCH[-PRERELEASE][+BUILD]`
  - Leading zeros on numeric `MAJOR`, `MINOR`, `PATCH`, or purely numeric prerelease identifiers (e.g. `1.0.0-01`) are rejected.
  - Numeric identifiers exceeding `Number.MAX_SAFE_INTEGER` are rejected.
- **Range Syntax:**
  - `*` (any stable version `>=0.0.0`; excludes prereleases)
  - Exact / comparator: `1.2.3`, `=1.2.3`, `<1.2.3`, `<=1.2.3`, `>1.2.3`, `>=1.2.3`
  - Caret (`^1.2.3`) & Tilde (`~1.2.3`)
  - Space-separated AND sets (`>=1.0.0 <2.0.0`) and `||`-separated OR clauses (`^1.0.0 || ^2.0.0`)
  - **Prerelease Compatibility:** A prerelease version only satisfies an AND comparator set if all comparators pass **and** at least one comparator in that same AND set declares a prerelease on the exact same `[major, minor, patch]` tuple (e.g. `1.1.0-beta.1` does **not** satisfy `^1.0.0`).

## Example `SectorManifest`

```typescript
import { PLATFORM_CORE_VERSION, SectorManifest } from '@school-saas/shared';

export const EXAMPLE_SECTOR_MANIFEST: SectorManifest = {
  sectorId: 'SEC-12-LIBRARY',
  kind: 'OPERATIONAL',
  version: '1.0.0',
  dependencies: {
    required: [
      { sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' },
      { sectorId: 'SEC-02-RBAC', versionRange: '^1.0.0' },
    ],
    optional: [
      {
        sectorId: 'SEC-08-COMMUNICATION',
        versionRange: '^1.0.0',
        capability: 'library.overdue_notifications',
        fallbackMode: 'DISABLE_OVERDUE_ALERTS',
      },
    ],
  },
  capabilities: [
    { key: 'library.catalog', allowedOrganizations: ['SCHOOL'] },
  ],
  permissions: [
    { key: 'library.view', descriptionAr: 'عرض فهرس المكتبة' },
    { key: 'library.manage', descriptionAr: 'إدارة الكتب والإعارة' },
  ],
  compatibilityRequirements: {
    minCoreVersion: PLATFORM_CORE_VERSION,
  },
};
```

## Registration Steps
1. Define the `SectorManifest` object (using `kind: 'CORE'` or `'OPERATIONAL'`, valid SemVer, and dot-namespaced permission/configuration keys).
2. Add the manifest entry to `RAW_SECTOR_MANIFESTS` in `apps/api/src/core/extensibility/sector-manifests.ts`.
3. Ensure any `required` or `optional` dependencies point to unique `sectorId`s, declare unambiguous optional `capability` names, use valid SemVer ranges, and introduce no cycles. Core sectors (`kind: 'CORE'`) must never depend on operational sectors (`kind: 'OPERATIONAL'`).
4. Run validation and tests before opening a PR.

## Validation Commands
- CI manifest & DAG validation: `pnpm validate:manifests`
- Unit & bootstrap tests: `pnpm --filter @school-saas/api test:unit`
- Full workspace typecheck: `pnpm typecheck`

## Acceptance Criteria Traceability (`TSK-11-007`)
| AC ID | Requirement | Test Coverage |
|---|---|---|
| `AC-007-01` | Shared typed contract & immutable explicit registry | `packages/shared/src/sector-manifest.ts`, `sector-manifest.unit.spec.ts` |
| `AC-007-02` | Valid DAG topological order & deterministic tie-breaking | `sector-manifest.unit.spec.ts` (shuffled input, disconnected nodes, diamond graph) |
| `AC-007-03` | Invalid registry fails closed | `sector-manifest.unit.spec.ts` (duplicate IDs/keys/deps, ambiguous optional capabilities, missing required, self/cycle, strict SemVer + prerelease, core->operational) |
| `AC-007-04` | Optional absent/incompatible dependency degrades gracefully | `sector-manifest.unit.spec.ts` (absent, incompatible, compatible, optional cycle rejection, shuffled order invariance, no auth bypass) |
| `AC-007-05` | Real Nest bootstrap & CI use same validator | `sector-manifest.unit.spec.ts` (Nest `NestFactory.create` fail-fast before listen), `validate-manifests.ts` |
| `AC-007-06` | Existing ERP behavior unchanged | `pnpm typecheck`, `pnpm lint`, `pnpm --filter @school-saas/api build`, `pnpm --filter @school-saas/admin-web build`, CI PG suite |
| `AC-007-07` | Bounded DAG performance (`<100 ms`) & docs | `sector-manifest.unit.spec.ts` (representative fixture benchmark `<100 ms`), this doc |
