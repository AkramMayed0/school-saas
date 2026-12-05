# Performance and test results

## Verification on 2026-12-05

| Check | Result |
| --- | --- |
| Prisma schema validation | Passed |
| Fresh synthetic database migration deploy | All four migrations applied on MariaDB 10.4.32 |
| Prisma migration diff | No difference detected |
| API tests | 27 passed, 0 failed, including the original 20 |
| API, Admin Web and Expo TypeScript checks | Passed |
| API and Admin Web production builds | Passed |
| Expo production web export | Passed, 330 modules bundled |
| Synthetic XLSX reader smoke test | Read stable headers, Arabic text and a leading-zero identifier. An uncached formula was not evaluated. |
| Standalone Admin Web lint | Blocked by the interactive ESLint setup prompt in the existing `next lint` script |
| Hosted MySQL 8 CI and signed-in browser workflow | Not run locally |

The test suite includes a late username collision that rolls back an atomic import, retry deduplication for generated academic codes, and gateway handler regression coverage for foreign membership, revoked subscriptions and rotated credentials. The gateway check uses mocked sockets with real application services and synthetic database records.

The local Windows pnpm installer repeatedly failed while renaming a dependency staging directory. The manifest and lockfile were updated normally. For local verification only, the same Excel reader version was installed into a temporary npm directory and linked into the workspace. A clean frozen install on hosted CI remains unverified.

## SQL benchmark

A temporary synthetic table contained 20,000 rows split evenly between two tenants and indexed by school ID. MariaDB server profiling recorded a single execution of each predicate.

| Predicate | Result | SQL time |
| --- | --- | --- |
| Numeric range plus select equality, limited to 50 IDs | 50 IDs | 15.12 ms |
| Array membership, limited to 50 IDs | 50 IDs | 2.40 ms |
| Numeric range plus select equality, count | 222 matches | 64.97 ms |

The benchmark used SQL predicates in isolation and did not measure endpoint latency, Prisma ID materialization, concurrency, MySQL 8 execution plans or cold-cache performance. The numeric benchmark used DECIMAL(30,10) with the same scalar-type guard as the final filter. Tenant and classroom restrictions reduce the eligible rows, but JSON predicates still inspect eligible JSON values without field-specific indexes.
