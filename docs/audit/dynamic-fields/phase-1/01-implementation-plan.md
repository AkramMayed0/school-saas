# 01 — Phase 1 Implementation Plan (`Dynamic ERP Fields Hardening`)

**Objective:** Remediate all P0/P1 security, privacy, data-integrity, and foundation gaps identified in `docs/audit/dynamic-fields/` without replacing the approved Core + JSON architecture or expanding into Phase 2 entities.

---

## Scope Executed

1. **Sensitive Data & Credential Hardening (`DF-SEC-01`, `DF-SEC-04`)**
   - Sanitized `studentProfile.customFields` in `AuthService.buildUserContext` (`/api/auth/login`, `/api/auth/me`) using `[SchoolRole.STUDENT]` and explicit `select` projection.
   - Stopped persisting plaintext `initialPassword` on student/staff creation and password resets; stopped returning `initialPassword` from `listStudents`, `listStaff`, `listParents`, and `exportStudentsCSV`.
2. **Tenant, Record & Field-Level Security**
   - Enforced `STUDENT`-only Phase 1 scope in `CustomFieldsService` (rejecting unsupported entities with `400`).
   - Changed defaults to deny-by-default (`visibility = ADMIN_ONLY`, `showInExport = false`).
   - Added `assertCanWriteCustomFields` (inside `validateAndNormalizeValues`) so unauthorized roles cannot mutate restricted fields while preserving hidden values.
3. **Input Validation, Core Field Registry & CSV Injection (`DF-SEC-02`, `DF-SEC-03`, `DF-ARCH-02`, `DF-DB-04`)**
   - Added reserved-key / prototype-pollution checks, max key count (`40`), max JSON bytes (`32768`), max string lengths (`255` / `2000`), and strict `PHONE`/`DATE`/`NUMBER`/`EMAIL`/`SELECT`/`MULTI_SELECT` validation.
   - Added `CORE_OVERRIDABLE_FIELDS` registry and rejected hidden+required contradictions.
   - Enforced `SchoolFieldOverride.isRequired` across `createStudent`, `updateStudent`, and `bulkImportStudents`.
   - Neutralized CSV formula injection in `apps/admin-web/src/lib/csv.ts` and wired role-permitted `showInExport` columns into `exportStudentsCSV`.
4. **Database Migrations, Concurrency & Audit Logging (`DF-DB-01`, `DF-DB-02`, `DF-SEC-05`, `DF-SEC-06`)**
   - Added `migration_lock.toml` and `0002_phase1_dynamic_fields_hardening/migration.sql`.
   - Added `StudentProfile.version` + `SELECT ... FOR UPDATE` inside `updateStudent` `$transaction`.
   - Added `AuditLog` table, `AuditLogModule`, and `RateLimitGuard`.
5. **Automated Test Suite & CI Enforcement (`DF-QA-01`)**
   - Added `apps/api/test/unit.spec.ts` and `apps/api/test/security-e2e.spec.ts` and wired MySQL 8 + migrations + tests into `.github/workflows/ci.yml`.
