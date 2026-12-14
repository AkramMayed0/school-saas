# AGENTS.md — Minimum Engineering Rules (PROPOSED)

> **Status:** `PROPOSED` — Pending Owner Approval by **Akram** (`@AkramMayed0`) on Issue #24. Not yet ratified as active team policy.

## Purpose
This document defines the **Minimum Engineering Rules** for contributors and coding agents working on `school-saas` (`apps/api`, `apps/admin-web`, `apps/app`, `packages/shared`).

---

## 1. Branching, PRs & CI Gates
1. **Protect `main` (Procedural Controls under `OD-003`):**
   - Technical GitHub Branch Protection is **not** currently enabled on `main` (`protected: false`, `HTTP 403` on GitHub Private repo plan). Do not claim technical branch protection is enabled.
   - Under approved temporary exception `OD-003` (valid until `2027-01-13` or until technical protection is enabled; see [docs/engineering/branch-protection-checklist.md](docs/engineering/branch-protection-checklist.md)):
     - Direct pushes to `main` are prohibited; all changes must go through a Pull Request.
     - `@AkramMayed0` alone authorizes and executes merges (see [.github/CODEOWNERS](.github/CODEOWNERS)).
     - Independent engineering review and explicit owner approval are required before merging.
2. **CI Must Pass:** The `verify` job in [.github/workflows/ci.yml](.github/workflows/ci.yml) must pass on the exact candidate SHA (`prisma:generate`, `prisma validate`, `prisma migrate deploy`, `prisma migrate diff --exit-code`, `pnpm typecheck`, `pnpm --filter @school-saas/api test`, `pnpm --filter @school-saas/admin-web lint`, and production builds).
3. **PR Evidence Required:** Every PR must complete [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md) with the Task ID, Changed Files, actual test command outputs, security/isolation checks, and scope boundary confirmation.

## 2. Security & Multi-Tenant Isolation Rules (Mandatory)
1. **Authorization (`@RequirePermission` + Guard Execution):**
   - Every protected API endpoint must declare `@RequirePermission(...)` and execute `RolesGuard` / `PermissionsGuard` without bypasses.
2. **Tenant Isolation (`schoolId`):**
   - Every tenant-scoped Prisma query, update, and delete must filter by `schoolId` obtained from the authenticated actor/session context.
   - Never trust `schoolId` from request `body`, `query`, or `params` for authorization or scoping.
3. **DTO Validation & Mass Assignment Protection:**
   - All request DTOs must use `class-validator` decorators with `ValidationPipe({ whitelist: true })`.
   - Reject or strip protected/unauthorized fields that the caller's role is not permitted to modify.
4. **Audit Log Redaction:**
   - Never log plaintext passwords, JWTs, secrets, or unredacted sensitive metadata in `AuditLog` entries or application logs.

## 3. Schema, Shared Packages & Scope Discipline
1. **Sequential `schema.prisma` Changes:**
   - Do **not** modify `apps/api/prisma/schema.prisma` or add migrations unless explicitly authorized in the task specification and coordinated in merge order.
2. **Shared Package (`packages/shared`) Discipline:**
   - Do **not** modify `packages/shared` without explicit task scope approval. Whenever `packages/shared` changes, rebuild it before running `tsc --noEmit` (`pnpm typecheck` handles this automatically).
3. **No Unapproved Expansion:**
   - Stay strictly within the assigned task's allowed files and scope boundaries. Do not refactor unrelated modules, relax security tests, or commit `.env` secrets.

## 4. Verification Before Pushing
Run and include actual outputs for:
- `pnpm typecheck`
- `pnpm --filter @school-saas/admin-web lint`
- `pnpm --filter @school-saas/api test` (against isolated test DB `school_saas_test`)
