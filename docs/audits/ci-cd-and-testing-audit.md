# CI/CD Pipeline & Automated Testing Audit Report

**Repository:** `AkramMayed0/school-saas` (Private)  
**Audit Date:** 2026-12-05  
**Scope:** GitHub Actions workflows, repository governance/protections, package scripts, testing frameworks/suites, security & authorization test coverage, security scanning, and database migration verification.  
**Repository Sync Note (Verified):** Local workspace `HEAD` is at `fb9feb5`, while `origin/main` has 1 additional merged Pull Request (`#17`: `fix(api): enforce student/parent ownership and access scoping (#1)`, merged `2026-12-05T01:15:40Z`). Both local `HEAD` and `origin/main` (inspected read-only via `gh pr view 17`, `gh pr diff 17`, and `gh api`) were audited. No repository files or workflows were modified.

---

## Executive Summary

The repository has a **working baseline build/typecheck CI pipeline** (`.github/workflows/ci.yml`) that successfully compiles TypeScript, generates the Prisma client, and builds `@school-saas/api` and `@school-saas/admin-web` on pushes and PRs to `main`.

However, from a **DevSecOps, QA, and Application Security** standpoint, the pipeline provides **compile-time verification only**:
- **Mandatory Merge Gates:** **None.** Both GitHub Branch Protection and Repository Rulesets return `HTTP 403` (disabled because the repository is private on a non-Pro GitHub plan). CI failures **do not block** merging PRs or pushing directly to `main`.
- **Automated Test Execution:** **0% across all categories.** No testing frameworks (`jest`, `vitest`, `supertest`, `playwright`, `@nestjs/testing`) are installed, no `test` scripts exist in any `package.json`, and `0` `*.spec.*` / `*.test.*` files exist in either local `HEAD` or `origin/main` (including PR `#17`).
- **Security Scanning:** Code scanning (SAST), Dependabot vulnerability alerts, Secret Scanning, `pnpm audit`, and real MySQL migration execution (`prisma migrate deploy`) are all **absent/disabled**.

---

## 1. Existing CI/CD Analysis

### 1.1 Workflows, Scripts & Deployment Configurations Inventory

| Artifact | Path | Verified Status / Contents |
| :--- | :--- | :--- |
| GitHub Actions Workflow | `.github/workflows/ci.yml` | Single active workflow (`CI`, ID `441409037`). |
| PR Template | `.github/PULL_REQUEST_TEMPLATE.md` | Manual checklist reminding authors to check typecheck, `.env`, and migrations (not enforced). |
| Code Owners | `.github/CODEOWNERS` | `* @AkramMayed0` (inert without branch protection requiring code-owner review). |
| Workspace Root Scripts | `package.json:4-13` | `dev:api`, `dev:admin`, `dev:app`, `db:generate`, `db:push`, `db:migrate:dev`, `db:migrate:deploy`, `typecheck`. **No `test` or `lint` scripts.** |
| API Package Scripts | `apps/api/package.json:5-13` | `build`, `start`, `start:dev`, `start:prod`, `prisma:generate`, `prisma:push`, `prisma:migrate:dev`, `prisma:migrate:deploy`, `prisma:seed`. **No `test` script.** |
| Admin Web Scripts | `apps/admin-web/package.json:5-9` | `dev`, `build`, `start`, `lint` (`next lint`). **No `test` script; `lint` is not run in CI.** |
| Mobile App Scripts | `apps/app/package.json:6-12` | `start`, `android`, `ios`, `web`, `typecheck` (`tsc --noEmit`). **No `test`, `lint`, or `export` check in CI.** |
| Shared Package Scripts | `packages/shared/package.json:6-8` | `typecheck` (`tsc --noEmit`). **Not invoked directly by `ci.yml`** (checked transitively by consumer apps). |
| Deployment / IaC Configs | Workspace root & `apps/*` | **None found.** No `Dockerfile`, `docker-compose.yml`, `vercel.json`, `eas.json`, CD workflow, or GitHub Environments (`environments` count = `0`). Only local dev launcher `start-all.bat` exists. |

### 1.2 Detailed Workflow Breakdown (`.github/workflows/ci.yml`)

- **Triggers (`ci.yml:3-7`):**
  - `push` to `branches: [main]`
  - `pull_request` targeting `branches: [main]`
- **Jobs & Steps (`verify` job on `ubuntu-latest`, `ci.yml:9-47`):**
  1. `Checkout repository` (`ci.yml:14-15`): `actions/checkout@v4`.
  2. `Setup pnpm` (`ci.yml:17-20`): `pnpm/action-setup@v4` pinned to `version: 12.23.0` (matches `pnpm-workspace.yaml` with `allowBuilds` for `@prisma/client`, `@prisma/engines`, `esbuild`, `prisma`).
  3. `Setup Node.js` (`ci.yml:22-26`): `actions/setup-node@v4` on `node-version: '22'` with `cache: 'pnpm'`. *(Note: Recent CI runs emit a Node 20 deprecation annotation on `v4` actions forced onto Node 24 runner runtime.)*
  4. `Install dependencies` (`ci.yml:28-29`): `pnpm install --frozen-lockfile`.
  5. `Generate Prisma Client & Validate Schema` (`ci.yml:31-36`): Sets a dummy `DATABASE_URL: mysql://ci:ci@localhost:3306/school_saas` and executes `pnpm --filter @school-saas/api prisma:generate` followed by `pnpm --filter @school-saas/api exec prisma validate`.
  6. `Typecheck all apps` (`ci.yml:38-42`): Sequentially executes `tsc --noEmit` in `@school-saas/api`, `@school-saas/admin-web`, and `@school-saas/app`.
  7. `Build API & Admin Web` (`ci.yml:44-47`): Sequentially executes `pnpm --filter @school-saas/api build` (`nest build`) and `pnpm --filter @school-saas/admin-web build` (`next build`).

### 1.3 Mandatory Checks, Blocking Behavior & Branch Protection (Verified)

| Control | Verified Status | Evidence |
| :--- | :--- | :--- |
| **Branch Protection on `main`** | **Not Configured / Disabled** (`HTTP 403`) | `gh api repos/AkramMayed0/school-saas/branches/main/protection` → `"Upgrade to GitHub Pro or make this repository public to enable this feature."` |
| **Repository Rulesets** | **Not Configured / Disabled** (`HTTP 403`) | `gh api repos/AkramMayed0/school-saas/rulesets` → `"Upgrade to GitHub Pro or make this repository public to enable this feature."` |
| **Required Status Checks** | **None Enforced** | Because branch protection is disabled, a failing `verify` check **does not block** merging a PR or pushing directly to `main`. |
| **Required PR Reviews / CODEOWNERS** | **None Enforced** | `allow_merge_commit`, `allow_squash_merge`, `allow_rebase_merge` are all `true`; `.github/CODEOWNERS` is not enforced. |
| **CD / Deployment Gates** | **None** | `gh api repos/AkramMayed0/school-saas/environments` returns `{"total_count":0,"environments":[]}`. No deployment workflow exists. |

---

## 2. Testing Coverage Analysis

### 2.1 Framework & Test File Verification
Inspection of all 5 `package.json` manifests (`package.json`, `apps/api/package.json`, `apps/admin-web/package.json`, `apps/app/package.json`, `packages/shared/package.json`) and recursive file search for `*.spec.*`, `*.test.*`, `jest.config.*`, `vitest.config.*`, `playwright.config.*`, and `cypress*` confirms:
- **Installed test frameworks:** None (`0`). No `jest`, `vitest`, `supertest`, `@nestjs/testing`, `@playwright/test`, `cypress`, or `@testing-library/*` packages exist.
- **Existing test files:** `0` across all packages and `0` added in remote PR `#17`.
- **Linting:** `apps/admin-web/package.json:9` declares `"lint": "next lint"`, yet `eslint` is not installed in `devDependencies` (`apps/admin-web/package.json:19-27`), and `ci.yml` never runs it.

### 2.2 Testing Coverage Matrix

| Test Category | Local `HEAD` (`fb9feb5`) | `origin/main` (incl. PR `#17`) | Executed in CI | Notes / Evidence |
| :--- | :---: | :---: | :---: | :--- |
| **Static Type Checking (`tsc`)** | Present | Present | **Yes** | Runs on `api`, `admin-web`, `app` (`ci.yml:38-42`). `packages/shared` only tested transitively. |
| **Production Build Check** | Present | Present | **Yes** | Runs `nest build` and `next build` (`ci.yml:44-47`). Expo bundle (`expo export`) is not tested. |
| **Unit Tests** | **0%** | **0%** | **No** | No framework or `.spec.ts`/`.test.ts` files exist. |
| **Integration Tests** | **0%** | **0%** | **No** | No NestJS module/service tests against DB or mocks. |
| **API / HTTP Contract Tests** | **0%** | **0%** | **No** | Live contract mismatches (e.g., `ChatScreen.tsx` `id` vs `userId`, `outsideWorkingHours` vs `outsideWorkHoursReply`) went undetected. |
| **End-to-End (E2E) Tests** | **0%** | **0%** | **No** | No Playwright/Cypress/Supertest flows across API + DB + UI. |
| **Database & Migration Tests** | **0%** | **0%** | **No** | Only `prisma validate` runs with a dummy URL (`ci.yml:32-36`). `migrate deploy`, `seed.ts`, and transactions are untested. |
| **Business Logic Tests** | **0%** | **0%** | **No** | Rollover promotion/graduation, payment status math, invite limits, and work-hour logic have 0 tests. |
| **Regression Tests** | **0%** | **0%** | **No** | Every fix (including PR `#17`) ships without automated regression protection. |
| **Security & Authorization Tests** | **0%** | **0%** | **No** | Guards (`RolesGuard`, `ModuleAccessGuard`), `AccessScopeService`, and `CommunicationGateway` have 0 tests. |

---

## 3. Security and Authorization Coverage

Even where runtime authorization controls exist (such as `RolesGuard`, `ModuleAccessGuard`, or `AccessScopeService` added on `origin/main` via PR `#17`), **zero automated tests verify them**.

### 3.1 Security Coverage Matrix

| Security Control / Threat Area | Runtime Implementation State (Verified) | Automated Test Coverage | Executed in CI | Evidence & Verification Notes |
| :--- | :--- | :---: | :---: | :--- |
| **Student ownership validation** | Missing on `HEAD`; added in PR `#17` via `AccessScopeService.assertCanAccessStudent` on `origin/main` | **0%** | **No** | PR `#17` modified 11 files with `0` test files (`gh pr diff 17 --name-only`). |
| **`ParentStudentLink` relationship validation** | Enforced in `auth.service.ts:148-159`, `groups.service.ts:591-605`, and PR `#17` `AccessScopeService` | **0%** | **No** | No test verifies a parent cannot read unlinked children or link self. |
| **Teacher & supervisor classroom scoping** | Implemented in `SchoolAdminService.getScopedClassroomIds` & PR `#17` `AccessScopeService`; missing in `GroupsService` moderation | **0%** | **No** | No test verifies scoped vs `allClassrooms` supervisor or `TEACHER` classroom boundaries. |
| **Role-based access control (RBAC)** | Implemented via `@Roles` + `RolesGuard` (`roles.guard.ts`) | **0%** | **No** | No test verifies `403` for `STUDENT`/`PARENT`/`TEACHER` on admin-only endpoints. |
| **IDOR / BOLA vulnerabilities** | Partially mitigated in PR `#17` (`attendance`, `finance`, `homework`, `transport`); **still unmitigated** on `HEAD` and in `CommunicationService.deleteMessage` & `GroupsService.markGroupRead`/`listMembers` | **0%** | **No** | `communication.service.ts:177-193`, `groups.service.ts:213-228, 352-366`. |
| **Cross-school tenant isolation** | Implemented in `RolesGuard` / `ModuleAccessGuard` via `x-school-id`; **bypassable in WebSocket** (`CommunicationGateway`) | **0%** | **No** | `communication.gateway.ts:46-58` lacks `schoolId`/membership check; 0 isolation tests. |
| **Unauthorized data reads & writes** | Partially guarded; `markGroupRead` auto-creates `GroupMember` without `ensureGroupAccess` | **0%** | **No** | `groups.service.ts:213-228`. No negative authorization tests exist. |
| **Sensitive PII exposure** | `initialPassword` exposed in `school-admin.service.ts:589, 701, 785`; bus rider addresses/phones exposed in `transport.service.ts:26-34` on `HEAD` (scoped on `origin/main` in PR `#17`) | **0%** | **No** | No DTO serialization / snapshot tests preventing accidental PII leaks. |
| **Authentication & session security** | Hardcoded fallback `JWT_SECRET` in `auth.module.ts:12`, `jwt.strategy.ts:12`, `communication.gateway.ts:33`; `JwtStrategy.validate` skips `isActive`; no rate limiting | **0%** | **No** | No auth, token expiry, deactivated-user, or brute-force tests exist. |
| **Financial data access & invariants** | `recordPayment` reads prior payments outside `$transaction`, permits overpayment, has no void/refund (`finance.service.ts:128-174`) | **0%** | **No** | No concurrency, negative amount, overpayment, or parent-isolation tests exist. |

---

## 4. Security Scanning

| Scanning Control | Current Status | Evidence |
| :--- | :--- | :--- |
| **Static Application Security Testing (SAST)** | **Disabled / Absent** | `gh api repos/AkramMayed0/school-saas/code-scanning/alerts` → `HTTP 403: Code scanning is not enabled`. No CodeQL, Semgrep, or ESLint security workflow exists. |
| **Dependency Vulnerability Scanning** | **Disabled / Absent** | `gh api repos/AkramMayed0/school-saas/vulnerability-alerts` → `HTTP 404: Vulnerability alerts are disabled`. No `.github/dependabot.yml` and no `pnpm audit` step in `ci.yml`. *(Note: `pnpm install --frozen-lockfile` runs pnpm's built-in lockfile supply-chain policy check, which is not a CVE advisory scan.)* |
| **Secret Scanning** | **Disabled / Absent** | `gh api repos/AkramMayed0/school-saas/secret-scanning/alerts` → `HTTP 404: Secret scanning is disabled`. No Gitleaks or TruffleHog step in `ci.yml`. Hardcoded demo credentials in `login/page.tsx` and fallback `JWT_SECRET` in source are unflagged. |
| **Database Migration Validation** | **Shallow (Syntax Only)** | `ci.yml:31-36` runs `prisma validate` with a dummy URL (`mysql://ci:ci@localhost:3306/school_saas`). It does **not** run `prisma migrate deploy` against MySQL, does **not** detect un-migrated schema drift (`prisma migrate diff --exit-code`), and `apps/api/prisma/migrations/` is missing `migration_lock.toml`. |
| **Build & Deployment Security Checks** | **Absent** | No `next lint`, no Docker/Trivy image scanning, no SBOM generation, no production env/header verification, and no deployment workflow. |

---

## 5. Gap Analysis

### GAP-CI-01 — No Enforcement Gate on `main` (Branch Protection Disabled)
- **Current Implementation:** CI runs on pushes and PRs to `main`, but GitHub branch protection and rulesets are disabled (`HTTP 403` on private Free repo).
- **Missing Verification / Control:** Required passing `verify` status check, required PR review (`>= 1` approval), and enforced `CODEOWNERS` review before merge.
- **Associated Risk:** Broken builds, failing tests (once added), or unreviewed security regressions can be merged or pushed straight to `main`.
- **Severity:** **Critical**
- **Recommended Improvement:** Upgrade to GitHub Pro/Team (or organization plan supporting branch protection on private repos) and enforce required PRs, `1+` review, `CODEOWNERS`, and required CI checks on `main`.
- **Evidence:** `gh api repos/AkramMayed0/school-saas/branches/main/protection` (`HTTP 403`), `gh api repos/AkramMayed0/school-saas/rulesets` (`HTTP 403`), `.github/CODEOWNERS:1-2`.

### GAP-CI-02 — Zero Automated Tests in Repository or CI
- **Current Implementation:** `.github/workflows/ci.yml:38-47` ends at `tsc --noEmit`, `nest build`, and `next build`. No test runner is installed in any `package.json`.
- **Missing Verification:** Unit, API integration, authorization/IDOR, WebSocket, database transaction, and UI contract tests.
- **Associated Risk:** Business logic defects, cross-tenant/IDOR leaks, API-to-mobile contract drift (such as `ChatScreen.tsx` `contact.id` vs `userId`), and regressions in security patches (like PR `#17`) ship undetected.
- **Severity:** **Critical**
- **Recommended Improvement:** Install Jest + Supertest + `@nestjs/testing` in `apps/api` (and Vitest/Playwright in `apps/admin-web`), add a `test` CI job with a MySQL 8 service container, and require 100% pass for all authorization and financial tests.
- **Evidence:** `.github/workflows/ci.yml:38-47`, `package.json:4-13`, `apps/api/package.json:5-13`, `apps/admin-web/package.json:5-9`, `apps/app/package.json:6-12`.

### GAP-CI-03 — No Security & Authorization Regression Suite for RBAC, Scope & WebSockets
- **Current Implementation:** Authorization depends solely on manual coding across guards (`RolesGuard`, `ModuleAccessGuard`), services (`CommunicationService`, `GroupsService`, `AccessScopeService` on `origin/main`), and `CommunicationGateway`.
- **Missing Verification:** Automated negative tests asserting `403`/`401` across all 10 security dimensions (student ownership, `ParentStudentLink`, supervisor/teacher scoping, WebSocket room joins, message deletion, `/groups/:id/read`, deactivated JWTs).
- **Associated Risk:** Any future controller/service refactor can silently reintroduce minor-PII or cross-school data leaks.
- **Severity:** **Critical**
- **Recommended Improvement:** Build a matrix-driven NestJS Supertest security suite (`test/security/*.e2e-spec.ts`) seeding 2 schools, 2 parents, 2 students, a scoped supervisor, and a teacher, asserting access boundaries on every endpoint and WebSocket event.
- **Evidence:** `apps/api/src/core/guards/roles.guard.ts:18-90`, `apps/api/src/core/guards/module-access.guard.ts:18-70`, `apps/api/src/modules/communication/communication.gateway.ts:46-58`, `apps/api/src/modules/groups/groups.service.ts:213-228`.

### GAP-CI-04 — Database Migrations & Seed Script Not Executed in CI
- **Current Implementation:** `ci.yml:31-36` executes `prisma generate` and `prisma validate` against an unreachable dummy `DATABASE_URL`.
- **Missing Verification:** Live `prisma migrate deploy` execution against MySQL, schema-to-migration drift check (`prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --exit-code`), `migration_lock.toml` presence, and `prisma/seed.ts` verification.
- **Associated Risk:** Broken SQL migrations, MySQL index/key length errors (`191` char utf8mb4 limits), or `schema.prisma` changes committed without a corresponding migration file pass CI cleanly and fail only during production deployment.
- **Severity:** **High**
- **Recommended Improvement:** Add a MySQL service container to CI, commit `migration_lock.toml`, run `prisma migrate deploy`, run `prisma migrate diff --exit-code` to fail PRs with un-migrated schema edits, and execute `prisma:seed` in CI.
- **Evidence:** `.github/workflows/ci.yml:31-36`, `apps/api/prisma/migrations/` (only `0001_init/` present), `apps/api/prisma/seed.ts:1-315`.

### GAP-CI-05 — Missing SAST, Dependency CVE Scanning & Secret Scanning
- **Current Implementation:** No SAST, no `pnpm audit`, no Dependabot alerts/config, and no secret scanner runs on PRs or commits.
- **Missing Verification:** Static taint/pattern analysis (CodeQL/Semgrep), vulnerable npm package detection (`socket.io`, `next`, `nestjs`, `expo`), and detection of hardcoded secrets/tokens (`JWT_SECRET` fallback, login demo credentials).
- **Associated Risk:** Known CVEs in dependencies or accidentally committed `.env` secrets/API keys remain undetected in Git history.
- **Severity:** **High**
- **Recommended Improvement:** Enable GitHub Dependabot (`dependabot.yml`) + `pnpm audit --prod --audit-level=high`, add Gitleaks secret scanning, and add Semgrep (or CodeQL if plan/visibility allows) to CI.
- **Evidence:** GitHub API `403`/`404` responses on `code-scanning`, `vulnerability-alerts`, `secret-scanning`; `.github/workflows/ci.yml:1-47`; `apps/api/src/core/auth/jwt.strategy.ts:12`.

### GAP-CI-06 — Unchecked Linting, Shared Package Isolation & Expo Bundle Export
- **Current Implementation:** `admin-web` defines `next lint` (`apps/admin-web/package.json:9`) without ESLint installed and without running it in CI; `packages/shared` `typecheck` is skipped as an explicit CI step; `apps/app` only runs `tsc --noEmit` (not `expo export`).
- **Missing Verification:** React/Next lint rules (hooks dependencies, unsafe HTML/links), standalone `@school-saas/shared` build/typecheck, and Metro bundler resolution (`apps/app` web/native bundling).
- **Associated Risk:** Broken Metro imports or lint/hook bugs pass CI and fail at runtime or `expo start`.
- **Severity:** **Medium**
- **Recommended Improvement:** Configure ESLint across workspaces, run `pnpm --filter @school-saas/shared typecheck` and lint in CI, and add `npx expo export --platform web` (or Metro dry-build) to CI.
- **Evidence:** `.github/workflows/ci.yml:38-47`, `apps/admin-web/package.json:9`, `packages/shared/package.json:7`, `apps/app/package.json:6-12`.

### GAP-CI-07 — No Deployment Pipeline, Containerization or Post-Deploy Smoke Checks
- **Current Implementation:** Zero CD workflows, Dockerfiles, or GitHub Environments exist. Only `start-all.bat` exists for local Windows XAMPP development.
- **Missing Verification:** Reproducible production artifact packaging, pre-deploy migration gating, `/api/health` readiness check, and rollback verification.
- **Associated Risk:** Manual deployments with configuration drift, missing env vars (`JWT_SECRET`), or unapplied database migrations causing downtime.
- **Severity:** **High**
- **Recommended Improvement:** Add multi-stage Dockerfiles for `api` and `admin-web`, a `/api/health` endpoint, and a gated staging/production CD workflow running `prisma migrate deploy` before rolling traffic.
- **Evidence:** `start-all.bat:1-43`, `gh api repos/AkramMayed0/school-saas/environments` (`total_count: 0`), `apps/api/src/main.ts:1-28`.

---

## 6. Final Report

### 6.1 Current CI/CD Architecture

```text
Developer Push / PR to main
        │
        ▼
[ GitHub Actions: ci.yml -> verify (ubuntu-latest) ]   <-- Advisory only (NOT enforced by branch protection)
   ├─ pnpm install --frozen-lockfile
   ├─ prisma generate + prisma validate (dummy DATABASE_URL; no MySQL)
   ├─ tsc --noEmit (api, admin-web, app)
   └─ nest build + next build
        │
        ▼
[ No Tests | No SAST | No Audit | No Secret Scan | No CD / Deploy ]
```

### 6.2 Missing Critical Test Scenarios (Minimum Must-Have Suite)
1. **Cross-Tenant Isolation:** User in School A calling endpoints with `x-school-id: School_B` (REST + Socket.IO `join_conversation`/`join_group`) must receive `403`.
2. **Horizontal IDOR Matrix:** `STUDENT_1` and `PARENT_1` requesting `STUDENT_2` (unlinked) across `/attendance/student/:id`, `/homework/grades/student/:id`, `/homework/grades/classroom/:id`, `/finance/invoices/student/:id`, `/transport/student/:id/events`, and `/transport/buses` must be denied or redacted.
3. **Messaging & Groups Auth:** Calling `DELETE /communication/messages/:id` on the other participant's message must fail (`403`); calling `POST /groups/:id/read` or `GET /groups/:id/members` on a restricted group must fail (`403`) without creating `GroupMember`; calling `listContacts` as `STUDENT`/`PARENT` must not expose unrelated students/parents.
4. **Auth & Token Lifecycle:** Concurrent `activateParentWithCode` / `linkChildWithCode` hitting `inviteMaxUses = 1` must allow only 1 success; deactivated `User` (`isActive = false`) JWT must be rejected (`401`); brute-force login attempts must trigger `429`.
5. **Financial Integrity:** Concurrent `recordPayment` calls totaling > `invoice.amount` must reject overpayment inside `$transaction`; voiding/cancelling must preserve audit history.
6. **Attendance & Rollover:** Saving attendance twice for the same day must not emit duplicate `student.absent` notifications; `rolloverAcademicYear` must promote, graduate, retain repeaters, and carry over `Group.classroomId` / `SupervisorScope`.
7. **Prisma Migration & Drift Check:** Running `prisma migrate deploy` + `prisma migrate diff --exit-code` on clean MySQL 8 must pass with 0 drift.

### 6.3 CI/CD Maturity Assessment
- **Maturity Level:** **Level 1.5 / 5 (Initial / Build-Only CI)**
  - *Exists:* Reproducible lockfile (`pnpm-lock.yaml`), TypeScript + build checks on PR/push, baseline Prisma migration (`0001_init`), PR template.
  - *Missing for Level 3+ (Production Grade):* Enforced branch protection, automated tests in CI, live DB migration verification, security scanning (SAST/SCA/Secrets), lint checks, and gated CD.

### 6.4 Prioritized Improvement Roadmap

| Priority | Action | Target Files |
| :---: | :--- | :--- |
| **P0** | Enable GitHub Branch Protection / Rulesets on `main` (require passing CI + 1 PR approval; upgrade plan if needed). | GitHub Repo Settings |
| **P0** | Add Jest + Supertest test harness in `apps/api` + MySQL 8 service container in CI; implement cross-tenant, IDOR, WebSocket, and auth tests. | `apps/api/package.json`, `apps/api/test/`, `.github/workflows/ci.yml` |
| **P0** | Add `prisma migrate deploy`, `prisma migrate diff --exit-code` (drift detection), and `migration_lock.toml` in CI. | `.github/workflows/ci.yml`, `apps/api/prisma/migrations/` |
| **P1** | Add Gitleaks secret scanning + `pnpm audit --audit-level=high` + `.github/dependabot.yml` (enable GitHub security features if plan permits). | `.github/workflows/security.yml`, `.github/dependabot.yml` |
| **P1** | Add ESLint/Semgrep SAST + `next lint` + `packages/shared` typecheck + `expo export --platform web` check to CI. | `.github/workflows/ci.yml`, workspace `package.json`s |
| **P1** | Add API-to-client contract tests (validating response shapes consumed by `admin-web` and `app`) and financial/rollover integration tests. | `apps/api/test/`, `apps/admin-web/` |
| **P2** | Containerize `api` and `admin-web` (Dockerfiles + Trivy image scan) and add gated staging/prod CD workflow with `/api/health` smoke checks. | `Dockerfile*`, `.github/workflows/deploy.yml` |

### 6.5 Recommended Production-Ready CI/CD Pipeline (Target Architecture)

```yaml
# Recommended multi-job workflow for school-saas (Pull Requests + Protected main)
# Job 1: quality-and-static (parallel)
#   - pnpm install --frozen-lockfile
#   - ESLint across all workspaces + Semgrep SAST rules
#   - Secret scan (Gitleaks) + Dependency audit (pnpm audit --prod --audit-level=high)
#   - tsc --noEmit on packages/shared, apps/api, apps/admin-web, apps/app
#
# Job 2: db-and-api-tests (services: mysql:8.0)
#   - prisma generate
#   - prisma migrate deploy (against live MySQL 8 service)
#   - prisma migrate diff --from-migrations ... --to-schema-datamodel ... --exit-code
#   - tsx prisma/seed.ts (verify seed succeeds cleanly)
#   - pnpm --filter @school-saas/api test:unit
#   - pnpm --filter @school-saas/api test:e2e (RBAC, IDOR, WS auth, Finance, Rollover)
#
# Job 3: build-artifacts (needs: [quality-and-static, db-and-api-tests])
#   - nest build (@school-saas/api)
#   - next build (@school-saas/admin-web)
#   - expo export --platform web (@school-saas/app)
#   - Docker image build + Trivy vulnerability scan (on main)
#
# Job 4: deploy-staging / deploy-production (on main / tag, GitHub Environment approval)
#   - Run prisma migrate deploy against target DB
#   - Deploy API + Admin Web
#   - Smoke test GET /api/health -> HTTP 200
```

---

## 7. Verification Boundaries & Assumptions

- **Verified Directly:** Contents of `.github/workflows/ci.yml`, all 5 `package.json` files, `tsconfig.json` files, `pnpm-workspace.yaml`, `.gitignore`, PR template, `CODEOWNERS`, `start-all.bat`, `apps/api/prisma/migrations/`, absence of test/lint files, GitHub workflow run history (`47460151304`, `47460158688`), PR `#17` changed file list + `access-scope.service.ts` on `origin/main`, and GitHub API responses (`403`/`404`) for branch protection, rulesets, environments, code scanning, secret scanning, and Dependabot alerts.
- **Assumptions:** Local MySQL version was not queried (`mysql --version`)—assumed MySQL 8 compatible with Prisma 6 schema and XAMPP setup (`start-all.bat`).
- **Could Not Be Verified:** Private GitHub billing tier details (only confirmed API returns `Upgrade to GitHub Pro...` for branch protection, rulesets, and code scanning) and external hosting/production deployment infrastructure outside the repository (none exists in repo).
