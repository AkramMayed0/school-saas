# 04 — Automated Test & Build Results (`Phase 1.1`)

All checks below were executed **after the final code edit** on 2026-12-05 against isolated local MySQL databases (`school_saas_test` and temporary `school_saas_upgrade_test`).

---

## 1. Full Automated Test Suite (`pnpm --filter @school-saas/api test`)

**Command:** `$env:DATABASE_URL="mysql://root@localhost:3306/school_saas_test"; pnpm --filter @school-saas/api test`  
**Result:** **20/20 PASSED** (`pass 20, fail 0, cancelled 0, skipped 0, duration_ms 4626.5341`)

- `apps/api/test/unit.spec.ts`: **7/7 PASS**
  - Existing 4 tests (defaults/unsupported entities, type validation/prototype pollution/payload size, role-based read sanitization, audit hardcoded key redaction)
  - Added 3 tests: arbitrary pattern/array/container audit redaction, CSV formula injection with malicious prefixes & leading whitespace (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`, spaces, `\u00A0`), and `RateLimitGuard` IP-spoofing/query-string/bound checks.
- `apps/api/test/security-e2e.spec.ts`: **8/8 PASS**
- `apps/api/test/phase1-1-security.spec.ts`: **5/5 PASS**
  1. Multi-role `TEACHER+PARENT` & `SUPERVISOR+PARENT` non-escalation across attendance, homework, and student listing.
  2. Revoked membership, multi-school membership, and unlinked student access checks.
  3. Server-side `mustChangePassword` enforcement, `tokenVersion` session invalidation on password change & admin reset, `initialPassword` nullification.
  4. Server-side `GET /api/school-admin/students/export` authorization, `showInExport` filtering, CSV formula escaping, and `STUDENT_EXPORT_CSV` audit logging.
  5. Concurrent `createDefinition` duplicate-key race handling.

---

## 2. Migration Upgrade, Typecheck & Build Verification

| Check | Command | Result |
| :--- | :--- | :--- |
| Clean previous-version upgrade (`0001_init` + synthetic records -> `0002` + `0003`) | `prisma migrate resolve --applied 0001_init` -> `prisma migrate deploy` -> `prisma migrate diff --exit-code` on `school_saas_upgrade_test` | **PASS** (`All migrations have been successfully applied`; `No difference detected.`; synthetic `StudentProfile` & `User` rows preserved) |
| Monorepo TypeScript check | `pnpm typecheck` (`api`, `admin-web`, `app`) | **PASS** (`exit code 0`) |
| API production build | `pnpm --filter @school-saas/api build` | **PASS** (`exit code 0`) |
| Admin Web production build | `pnpm --filter @school-saas/admin-web build` | **PASS** (`exit code 0`, 7/7 routes) |

---

## 3. CI & Branch Protection Status

- `.github/workflows/ci.yml` executes `prisma migrate deploy`, `prisma migrate diff --exit-code`, `tsc --noEmit` across all 3 apps, `pnpm --filter @school-saas/api test` (now running all 20 tests via `apps/api/package.json`), and both production builds.
- **Branch Protection Limitation:** GitHub branch protection on `main` is not enforced on the current Free private repository plan (`HTTP 403`).
- **Safe Temporary Merge Policy:** Until GitHub plan upgrade or repository visibility change enables enforced status checks:
  1. Require a pull request for all changes to `main` (no direct pushes).
  2. Require manual verification that the `CI / verify` GitHub Actions check is green on the PR head commit before merging.
  3. Require `CODEOWNERS` / security reviewer sign-off on any changes to `apps/api/src/core/` or `apps/api/prisma/migrations/`.
