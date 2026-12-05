# 01 — Independent Verification Report (`Phase 1.1`)

**Scope:** Independent verification of the `school-saas` repository and all eight Phase 1 reports under `docs/audit/dynamic-fields/phase-1/`.  
**Verification Method:** Direct source code inspection, live MySQL migration upgrade testing, unit testing, and live HTTP E2E security testing against `school_saas_test`.

---

## Verification of Phase 1 Claims

| Phase 1 Item / Finding | Phase 1 Claimed Status | Independent Phase 1.1 Finding | Evidence & File Paths | Final Status |
| :--- | :---: | :--- | :--- | :---: |
| **DF-SEC-01** (`/auth/login`, `/auth/me` sanitization) | FIXED | `/auth/login` and `/auth/me` omit `initialPassword` & `passwordHash` and sanitize `studentProfile.customFields` as `[SchoolRole.STUDENT]`. However, `buildUserContext` did not filter `parentLinks` against active memberships/schools, and `mustChangePassword` was not enforced server-side. | `apps/api/src/core/auth/auth.service.ts:248-366`; `apps/api/src/core/guards/jwt-auth.guard.ts` | **FIXED IN 1.1** |
| **DF-SEC-04** (Credential security & `initialPassword`) | FIXED | `listStudents`, `listStaff`, `listParents` omit `initialPassword`. However, `resetStudentPassword` forgot to null `User.initialPassword`, and password changes/resets did not invalidate existing JWTs (`tokenVersion`). | `apps/api/src/core/school-admin/school-admin.service.ts:718-752, 1109-1141, 1257-1286`; `apps/api/src/core/auth/jwt.strategy.ts` | **FIXED IN 1.1** |
| **Multi-Role Authorization (`TEACHER+PARENT`, `SUPERVISOR+PARENT`)** | Claimed Safe | **DEFECT FOUND:** `AccessScopeService.getScopedClassroomIds` mixed `PARENT`/`STUDENT` classrooms into staff classroom scope, allowing `TEACHER+PARENT` / `SUPERVISOR+PARENT` to access other students and perform staff actions in their child's classroom. | `apps/api/src/core/access-scope/access-scope.service.ts:42-228`; `homework.service.ts`; `attendance.service.ts` | **FIXED IN 1.1** |
| **DF-SEC-02** (CSV injection & export) | FIXED | `apps/admin-web/src/lib/csv.ts` lacked automated tests and missed `\n` / `\u00A0` leading whitespace edge cases; no server-side audited student export endpoint existed. | `apps/admin-web/src/lib/csv.ts:4-10`; `apps/api/src/core/common/csv.util.ts`; `school-admin.controller.ts` | **FIXED IN 1.1** |
| **DF-SEC-05** (Audit log privacy & coverage) | PARTIAL | `AuditLogService` relied solely on a hardcoded `SENSITIVE_META_KEYS` set (vulnerable to arbitrary admin-created field names), did not recurse into arrays, and did not log password resets or student CSV exports. | `apps/api/src/core/audit-log/audit-log.service.ts:16-90` | **FIXED IN 1.1** |
| **DF-DB-01 / DF-DB-02** (Migrations & concurrency) | FIXED | Clean `0001_init` -> `0002` -> `0003` upgrade with synthetic records verified (`No difference detected`). `createDefinition` had a `P2002` race on concurrent identical keys. | `apps/api/prisma/migrations/0003_phase1_1_security_hardening/migration.sql`; `custom-fields.service.ts:326-365` | **FIXED IN 1.1** |
| **DF-SEC-06** (Rate limiting) | FIXED | `RateLimitGuard` blindly trusted `X-Forwarded-For` (IP spoofing), used raw `req.url` including query strings, and had no hard bucket cap against memory exhaustion. | `apps/api/src/core/guards/rate-limit.guard.ts:32-112` | **FIXED IN 1.1** |
| **DF-QA-01** (Automated tests & CI) | FIXED | Existing 12 tests were real and passed, but lacked multi-role escalation, session invalidation, `mustChangePassword`, CSV serialization, and server export tests. | `apps/api/test/unit.spec.ts`; `apps/api/test/phase1-1-security.spec.ts`; `apps/api/package.json` | **FIXED IN 1.1** |
