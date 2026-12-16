# SectorManifest & Explicit Registry (`TSK-11-007`)

## Overview
`school-saas` uses a **Modular Monolith** (`DEC-11-01`) with **Explicit Central Manifest Registration** (`ADR-11-01`).
All platform core modules and operational sectors declare a typed `SectorManifest` contract in `@school-saas/shared` and are registered explicitly in `apps/api/src/core/extensibility/sector-manifests.ts` (`SECTOR_MANIFESTS`).

> **Scope & Limitations:**
> - Compile-time & bootstrap validation only — **not** a runtime plugin engine and does **not** load code from the database.
> - Does **not** alter school module entitlements (`SchoolModule`), database schema, or RBAC authorization.
> - Optional dependency resolution exposes capability availability and fallback metadata only; it never grants permissions or bypasses guards.

## Example `SectorManifest`

```typescript
import { ModuleKey, PLATFORM_CORE_VERSION, SectorManifest } from '@school-saas/shared';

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
3. Ensure any `required` or `optional` dependencies point to valid `sectorId`s with valid SemVer ranges and introduce no cycles. Core sectors (`kind: 'CORE'`) must never depend on operational sectors (`kind: 'OPERATIONAL'`).
4. Run validation and tests before opening a PR.

## Validation Commands
- CI manifest & DAG validation:
  ```bash
  pnpm validate:manifests
  ```
- Unit & bootstrap tests:
  ```bash
  pnpm --filter @school-saas/api test:unit
  ```
- Full workspace typecheck:
  ```bash
  pnpm typecheck
  ```

## Acceptance Criteria Traceability (`TSK-11-007`)
| AC ID | Requirement | Test Coverage |
|---|---|---|
| `AC-007-01` | Shared typed contract & immutable explicit registry | `packages/shared/src/sector-manifest.ts`, `sector-manifest.unit.spec.ts` |
| `AC-007-02` | Valid DAG topological order & deterministic tie-breaking | `sector-manifest.unit.spec.ts` (shuffled input, disconnected nodes, diamond graph) |
| `AC-007-03` | Invalid registry fails closed | `sector-manifest.unit.spec.ts` (duplicate IDs/keys, missing required, self/cycle, SemVer, core->operational) |
| `AC-007-04` | Optional absent/incompatible dependency degrades gracefully | `sector-manifest.unit.spec.ts` (absent, incompatible, compatible, optional cycle rejection, no auth bypass) |
| `AC-007-05` | Real Nest bootstrap & CI use same validator | `sector-manifest.unit.spec.ts` (Nest `Test.createTestingModule` / `NestFactory` fail-fast before listen), `validate-manifests.ts` |
| `AC-007-06` | Existing ERP behavior unchanged | `pnpm typecheck`, `pnpm lint`, `pnpm --filter @school-saas/api build`, `pnpm --filter @school-saas/admin-web build`, CI PG suite |
| `AC-007-07` | Bounded DAG performance (`<100 ms`) & docs | `sector-manifest.unit.spec.ts` (representative fixture benchmark `<100 ms`), this doc |
