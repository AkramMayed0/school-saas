# 03 — Database & Migration Report (`Dynamic ERP Fields — Phase 1`)

---

## 1. Migration & Drift Status (`DF-DB-01`)
- **Finding ID:** `DF-DB-01`
- **Original Issue:** Dynamic fields schema changes were pushed with `prisma db push` without a version-controlled Prisma migration or `migration_lock.toml`.
- **Implementation Changes:**
  - Added `apps/api/prisma/migrations/migration_lock.toml` (`provider = "mysql"`).
  - Created `apps/api/prisma/migrations/0002_phase1_dynamic_fields_hardening/migration.sql` containing `ALTER TABLE` (`customFields`, `StudentProfile.version`) and `CREATE TABLE` (`CustomFieldDefinition`, `SchoolFieldOverride`, `AuditLog`).
  - Added `prisma migrate deploy` and `prisma migrate diff --from-schema-datasource ... --to-schema-datamodel ... --exit-code` to `.github/workflows/ci.yml`.
- **Tests Executed:**
  1. Clean MySQL database `school_saas_test`: `prisma migrate deploy` applied `0001_init` + `0002_phase1_dynamic_fields_hardening`, followed by `prisma migrate diff --exit-code` → **`No difference detected.`** (`exit code 0`).
  2. Existing local database `school_saas`: non-destructive `prisma db push` + `prisma migrate resolve --applied 0002_phase1_dynamic_fields_hardening` + `prisma migrate status` → **`Database schema is up to date!`** (`exit code 0`, zero data loss).
- **Remaining Limitations:** None for Phase 1.
- **Status:** **FIXED**

---

## 2. Concurrency & Data Integrity (`DF-DB-02`, `DF-DB-03`, `DF-DB-04`)
- **DF-DB-02 (Concurrent Lost Updates):** Fixed in `apps/api/src/core/school-admin/school-admin.service.ts:905-1005` using `SELECT ... FOR UPDATE` inside `prisma.$transaction` plus `StudentProfile.version` optimistic concurrency check (`expectedVersion` -> `409 Conflict`). Verified in `test/security-e2e.spec.ts` Test 6 (`PASS`). **Status: FIXED**.
- **DF-DB-04 (Core Field Overrides & Protected Keys):** Implemented authoritative `CORE_OVERRIDABLE_FIELDS` registry (`birthDate`, `district`, `address`, `guardianPhone`, `studentPhone`), hidden+required contradiction rejection, and backend `validateRequiredCoreOverrides` across `createStudent`, `updateStudent`, and `bulkImportStudents`. Verified in `test/unit.spec.ts` Test 1 & `test/security-e2e.spec.ts` Test 5 (`PASS`). **Status: FIXED**.
- **DF-DB-03 (Stable Option IDs):** Deferred to Phase 2 (`optionsJson` still stores string labels, though duplicate/empty/oversized options are now validated). **Status: OPEN (Deferred to Phase 2)**.

---

## 3. Rollback, Backup & Recovery Procedures

### Pre-Deployment Backup
Before running `prisma migrate deploy` in staging/production:
```bash
mysqldump --single-transaction --routines --triggers -u <user> -p <database> > backup-pre-0002-$(date +%F).sql
```

### Forward Deployment
```bash
pnpm --filter @school-saas/api prisma:migrate:deploy
```

### Rollback Procedure (If Deployment Must Be Reverted)
1. Stop API instances to prevent writes against mismatched columns.
2. **Data-preserving rollback:** Restore from `backup-pre-0002-*.sql` if reverting completely, OR if keeping `customFields` data intact, roll back only the application container to the compatible build while leaving `0002` columns in MySQL (the added nullable columns `customFields`, `version`, and new tables are backward-compatible with older read queries that ignore them).
3. Never run `prisma migrate reset` on production.
