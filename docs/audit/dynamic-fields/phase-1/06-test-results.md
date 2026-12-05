# 06 — Automated & Build Test Results (`Dynamic ERP Fields — Phase 1`)

All tests below were executed **after the final code edit** on 2026-12-05 against an isolated local MySQL database (`school_saas_test`) using synthetic tenants (`Test School A`, `Test School B`) and synthetic user accounts.

---

## 1. Automated Unit & Security E2E Suite (`pnpm --filter @school-saas/api test`)

Command: `$env:DATABASE_URL="mysql://root@localhost:3306/school_saas_test"; pnpm --filter @school-saas/api test`  
Result: **12/12 PASSED** (`pass 12, fail 0, skipped 0, duration_ms 4232.2206`)

### Unit Tests (`apps/api/test/unit.spec.ts` — 4/4 PASS)
1. `CustomFieldsService: defaults & unsupported entities` — **PASS**
2. `CustomFieldsService: validates all types and rejects prototype pollution & oversized payloads` — **PASS**
3. `CustomFieldsService: role-based read sanitization` — **PASS**
4. `AuditLogService: redacts sensitive keys in metadata` — **PASS**

### Live Security & Integrity E2E Tests (`apps/api/test/security-e2e.spec.ts` — 8/8 PASS)
1. `Unsupported entity rejection & deny-by-default field creation` (`BUS` -> `400`, defaults `ADMIN_ONLY` & `showInExport: false`) — **PASS**
2. `Cross-tenant isolation with valid foreign IDs (School A vs School B)` (foreign field `PATCH`/`DELETE` -> `404`, foreign `x-school-id` -> `403`, foreign student `PATCH` -> `404`) — **PASS**
3. `Role-based authorization on schema management & audit logs` (`TEACHER`, `SUPERVISOR`, `STUDENT`, `PARENT` -> `403`) — **PASS**
4. `Field-level read sanitization & zero plaintext password exposure (/auth/me, /auth/login, listStudents)` — **PASS**
5. `Protected core fields, required policies & bulk import enforcement` (rejects `academicCode` override `400`, enforces `district` required on `createStudent` & `bulkImportStudents`, verifies `initialPassword` is `null` in DB) — **PASS**
6. `Concurrent JSON updates (no lost updates) & optimistic version check` (simultaneous `PATCH`es preserve both `conc_a` & `conc_b`; stale `expectedVersion` -> `409 Conflict`) — **PASS**
7. `Preset idempotency under concurrency + Archive & Restore integrity` (concurrent `apply-preset` -> `201`, archive hides field while preserving DB value, restore brings it back) — **PASS**
8. `Audit logs contain actions without exposing sensitive values, plus rate limiting` (no `SECRET_ADMIN_ONLY` / `ASTHMA_STAFF_ONLY` / passwords in logs; burst triggers `429`) — **PASS**

---

## 2. Migration, Typecheck & Build Verification

| Check | Command | Result |
| :--- | :--- | :--- |
| Clean DB migration deploy | `prisma migrate deploy` on `school_saas_test` (`0001_init` + `0002`) | **PASS** (`All migrations have been successfully applied`) |
| Schema drift check | `prisma migrate diff --from-schema-datasource ... --exit-code` | **PASS** (`No difference detected`) |
| Monorepo TypeScript check | `pnpm typecheck` (`api`, `admin-web`, `app`) | **PASS** (`exit code 0`) |
| Backend production build | `pnpm --filter @school-saas/api build` (`nest build`) | **PASS** (`exit code 0`) |
| Admin Web production build | `pnpm --filter @school-saas/admin-web build` (`next build`) | **PASS** (`exit code 0`, 7/7 routes) |

---

## 3. Not Verified / Out of Phase 1 Scope
- `apps/app` (Expo mobile app) runtime rendering of `customFields` (**NOT VERIFIED** — mobile integration is Phase 2).
- Browser-driven CSV file download test of `exportToCsv` (**NOT VERIFIED** dynamically; `sanitizeCsvCell` verified by inspection and `next build`).
- Multi-instance Redis-backed rate limiting (**NOT VERIFIED** — current `RateLimitGuard` is single-process in-memory).
