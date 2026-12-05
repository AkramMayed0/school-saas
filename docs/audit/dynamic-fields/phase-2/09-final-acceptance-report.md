# Phase 2 final acceptance report

Verification date is 2026-12-05. The eight Phase 2 reports were reviewed. All acceptance runs used synthetic tenants. No code was committed, merged or deployed.

## Clean dependency installation

Two new temporary source copies excluded Git metadata, environment files, build outputs and all node_modules directories. `pnpm install --frozen-lockfile` succeeded with pnpm 12.23.0 and installed 1,013 packages on the final patched lockfile. A dynamic import of `read-excel-file/browser` resolved to version 9.3.20 inside that copy's pnpm virtual store. The former temporary Excel junction was removed. An in-place install in the original, longer-path Windows workspace still failed at a pnpm staging-directory rename. Verification used the clean, normally installed copy.

`pnpm audit --json` reported 15 advisories across the workspace graph, with seven moderate, seven high and one critical. The reports included PostCSS, Prisma toolchain dependencies, Expo toolchain dependencies, Socket.IO's WebSocket dependency, and cross-spawn, which is shared by existing Expo tooling and the new ESLint dependency path. Scoped version overrides selected the published fixes cross-spawn 7.1.1 and ws 8.23.1. The final frozen install and audit reported 11 advisories, with seven moderate, four high and zero critical. Remaining audit findings belong to existing PostCSS, Prisma and CLI or Expo dependencies. npm reported no advisory against the Excel reader dependency path. A separate advisory lists fflate through 0.8.3 and identifies the synchronous unzip function. The browser Excel entry point uses the asynchronous unzip path and this application verifies archive sizes before decoding. That reduces exposure without establishing that the dependency is free of vulnerabilities. [fflate advisory](https://github.com/advisories/GHSA-3xf2-c6c2-98qc)

## Database and regression suite

An isolated, loopback-only Oracle MySQL Community Server 8.0.46 instance ran from the official Windows distribution in a fresh temporary data directory. Docker and an uncommitted hosted CI runner were unavailable locally. MySQL reported version 8.0.46 itself. Prisma validation passed, migrations 0001 through 0004 applied cleanly, and drift detection returned no difference. All 29 tests passed with zero failures or skips against MySQL 8. This covered JSON filters, stable option migration, concurrency, both import transaction modes, tenant isolation and existing regressions.

The independent MariaDB 10.4.32 run applied all four migrations on a newly created database. All 29 tests passed with zero failures or skips. The 27 prior cases were preserved, with additional assertions in the existing retry case and new mixed-multiselect and concurrent-migration cases.

## ESLint and builds

`pnpm --filter @school-saas/admin-web lint` invokes `eslint .` with Next.js 15 Core Web Vitals and TypeScript rules. It completed non-interactively with zero errors and 30 warnings. Existing unused-code and hook dependency warnings remain visible. The API and Admin Web production builds passed, as did TypeScript checks in all three applications. The Admin Web lint command is also wired into CI.

## Authenticated browser and screenshots

Microsoft Edge was driven using Playwright against a separate Admin Web and API instance with a synthetic administrator and school. Passed checks include sign-in, Arabic RTL document direction, the student directory, completeness rendering, CSV preview and explicit confirmation, XLSX preview and confirmation with a leading-zero code, cached-formula workbook rejection, and the server CSV download. A second authenticated run created a custom choice field, renamed, archived and restored a choice, verified the dynamic table column, opened the missing-value filter, and checked atomic rollback and skip-invalid behavior through browser-origin API requests. A third run created and edited a student in the UI and confirmed that a teacher receives HTTP 403 for import preview while a scoped CSV export remains allowed. An initial test incorrectly expected the scoped teacher export to be denied. The authenticated rerun used the policy documented by the route.

- [Arabic completeness](acceptance-screenshots/student-completeness-rtl.png)
- [CSV preview](acceptance-screenshots/csv-preview-rtl.png)
- [XLSX preview](acceptance-screenshots/xlsx-preview-rtl.png)
- [Custom field settings](acceptance-screenshots/custom-field-settings-rtl.png)

Screenshot capture excluded credential screens and hid student table rows that can contain invite codes.

## Live WebSocket verification

Real Socket.IO WebSocket clients joined the application gateway on loopback. Cross-tenant group and conversation access was rejected. Revoked module access, removed group and conversation membership and revoked school membership prevented sensitive delivery to existing subscribers. Password-change state with a bumped token version disconnected the old socket, and a current token could reconnect. An initial run caught an immediate room-join race before connection authorization completed. The gateway now waits for connection authorization before processing a join.

## Import security and reliability

- A signed preview binds the tenant, actor, ordered rows, mode and generated batch ID. Changed content or reordered rows using the same preview returns HTTP 409. Identical retries skip previously imported rows. Direct API callers without a batch ID retain the existing validated import path.
- The XLSX path checks compressed size, ZIP structure, entry count and actual decompressed sizes before workbook parsing. The source limit is 2 MiB, the uncompressed budget is 12 MiB and sheets are bounded to 501 rows including a header and 64 columns. Cells are limited to 2,000 characters. Formula cells are rejected, including cached formulas. Synthetic limit fixtures exercised malformed archives, sparse dimensions, oversized cells, and both compressed and expanded file limits. Preview and commit responses are marked no-store.
## Legacy option migration

A mixed legacy multiselect fixture preserved existing and archived IDs, unknown strings, ambiguous labels and a malformed numeric entry. A known interim legacy ID now migrates correctly. A regression forced a real definition change and a student write between lookup and update. The first migration reported both conflicts, left the concurrent changes intact, and a retry converted the eligible values.

## Additional defect fixed

The built API entry point is `dist/src/main.js`. The production start script now points to that file.

## API performance

The benchmark used a local Nest process, MySQL Community Server 8.0.46, synthetic tenants, one numeric field and four concurrent requests in the main read cases. Timings measure end-to-end local request or delivery time in milliseconds. RSS is the process sample after each API batch.

### Tenant with 1,000 students

| Operation | Samples | Concurrency | p50 ms | p95 ms | Errors | Query events | RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Student list, 50 per page | 16 | 4 | 26.64 | 52.73 | 0 | 160 | 174 |
| Numeric custom-field filter | 16 | 4 | 37.59 | 45.31 | 0 | 192 | 179 |
| Completeness | 16 | 4 | 28.63 | 32.83 | 0 | 96 | 182 |
| CSV export | 4 | 2 | 123.01 | 142.51 | 0 | 44 | 192 |
| Bulk import, one row per request | 6 | 2 | 220.41 | 261.59 | 0 | 156 | 194 |

### Tenant with 5,000 students

| Operation | Samples | Concurrency | p50 ms | p95 ms | Errors | Query events | RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Student list, 50 per page | 16 | 4 | 22.62 | 56.84 | 0 | 160 | 166 |
| Numeric custom-field filter | 16 | 4 | 97.10 | 110.45 | 0 | 192 | 193 |
| Completeness | 16 | 4 | 84.63 | 94.51 | 0 | 96 | 203 |
| CSV export | 4 | 2 | 336.47 | 448.74 | 0 | 44 | 308 |
| Bulk import, one row per request | 6 | 2 | 200.32 | 244.89 | 0 | 156 | 309 |

CSV export had the highest latency and RSS in the larger run. Filtering and completeness also took longer with more records, while the 50-row list stayed relatively stable. Query counts stayed the same for each workload across both sizes. No indexing or caching infrastructure was added.

### WebSocket delivery

| WebSocket recipients | Broadcast samples | p50 ms | p95 ms | Query events |
| --- | ---: | ---: | ---: | ---: |
| 1 | 10 | 4.49 | 14.61 | 80 |
| 10 | 10 | 12.40 | 36.59 | 80 |
| 25 | 10 | 27.97 | 36.03 | 80 |

Query counts are Prisma query events for each batch, including the guards and any database transaction statements. The instrumented run counted events without logging query text or parameters. Every measured broadcast reached the authorized connected clients.

These are small synthetic samples on a single host. No production capacity estimate is implied.

## Commands executed

- `robocopy` to create and refresh a clean source copy, followed by `pnpm install --frozen-lockfile` and a Node import of `read-excel-file/browser`.
- `pnpm audit --json`, `pnpm --filter @school-saas/admin-web lint`, `pnpm db:generate`, `pnpm db:migrate:deploy`, `pnpm --filter @school-saas/api test`, `pnpm --filter @school-saas/api build`, and `pnpm typecheck`.
- `pnpm --filter @school-saas/api prisma:seed` against a fresh synthetic browser database, `node apps/api/dist/src/main.js` and `pnpm --filter @school-saas/admin-web exec next dev -p 3320`.
- `node acceptance.cjs` for Playwright and `node apps/api/acceptance-runtime.cjs` for real Socket.IO clients and endpoint timings in a temporary workspace.
- Availability checks for Docker and WSL, validated byte-range download and ZIP CRC checks for the official Windows archive, and temporary startup with `mysqld --no-defaults --initialize-insecure` followed by loopback port 3318. Database identity was verified with `SELECT VERSION(), @@port, @@version_comment`. `pnpm --filter @school-saas/api exec prisma validate` and `pnpm --filter @school-saas/api exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code` ran on the fresh MySQL 8 schema.

## Remaining limitations

- The original Windows checkout still has a pnpm staging-directory rename issue. Two clean isolated frozen installs passed without temporary dependency links.
- Eleven inherited npm advisories remain, including four high findings. The separate fflate advisory remains under review.
- The MySQL 8 run used the official Windows distribution. Hosted CI, external ingress behavior, and production load were not exercised.

## Final verdict

Phase 2 passes the synthetic-data acceptance checks and is ready for the Phase 3 approval decision. Production use with real student data remains blocked by the existing infrastructure requirements, remaining dependency advisories and release approval. No Phase 3 work was started.
