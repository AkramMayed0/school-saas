# 04 — Database and Data Integrity Audit (`Dynamic ERP Fields`)

**Assessment:** The `CustomFieldDefinition` + `customFields Json?` design is sound for MySQL 8, **but** lacks a Prisma SQL migration, lacks transactional locking against concurrent lost updates, lacks immutable option IDs for `SELECT`/`MULTI_SELECT`, and does not enforce `SchoolFieldOverride` in the database/service layer.

---

## Findings

### `DF-DB-01` — No Prisma Migration Generated for Dynamic Fields Schema
- **Severity / Priority:** **Critical / P0**
- **Description:** `CustomFieldDefinition`, `SchoolFieldOverride`, and all `customFields Json?` columns were pushed to local MySQL via `prisma db push`, leaving `apps/api/prisma/migrations/` with only `0001_init/migration.sql`.
- **Evidence:** `apps/api/prisma/migrations/` contains only `0001_init/migration.sql`; `apps/api/prisma/schema.prisma:679-737`.
- **Affected Entities & Modules:** `apps/api/prisma`, CI/CD deployment.
- **Business & Security Impact:** Running `prisma migrate deploy` in staging/production will NOT create `CustomFieldDefinition` or `customFields` columns, causing immediate runtime crashes (`P2021`/`P2022`).
- **Recommended Solution:** Generate and commit an explicit Prisma migration (`0002_dynamic_custom_fields`) and add `migration_lock.toml` + `prisma migrate diff --exit-code` in CI.
- **Acceptance Criteria:** `prisma migrate deploy` on a clean MySQL 8 database produces zero schema drift.
- **Verification Status:** VERIFIED.

### `DF-DB-02` — Lost-Update Race Condition on Concurrent `updateStudent` Calls
- **Severity / Priority:** **High / P1**
- **Description:** `SchoolAdminService.updateStudent` (`school-admin.service.ts:880-926`) reads `profile.customFields` **outside** `$transaction`, merges incoming keys in memory (`validateAndNormalizeValues`), and writes the entire JSON column back inside `$transaction`. Concurrent updates to different custom fields overwrite each other.
- **Evidence:** `apps/api/src/core/school-admin/school-admin.service.ts:880-926`.
- **Affected Entities & Modules:** `StudentProfile.customFields`, `SchoolAdminService.updateStudent`.
- **Business & Security Impact:** Silent data loss when two staff members edit the same student simultaneously (e.g., nurse updates `medical_notes` while registrar updates `national_id`).
- **Recommended Solution:** Perform the read-merge-validate-write inside a single `prisma.$transaction` with `SELECT ... FOR UPDATE` (or optimistic concurrency `version` column on `StudentProfile`).
- **Acceptance Criteria:** Two concurrent `PATCH` updates to distinct `customFields` keys preserve both values (or return `409 Conflict` with optimistic locking).
- **Verification Status:** VERIFIED (code inspection; concurrency test NOT VERIFIED).

### `DF-DB-03` — `SELECT` / `MULTI_SELECT` Options Store Raw Display Strings Instead of Stable Option IDs
- **Severity / Priority:** **Medium / P1**
- **Description:** `CustomFieldDefinition.optionsJson` stores plain string labels (`["ذكر", "أنثى"]`), and `StudentProfile.customFields` stores those exact strings. Renaming an option label later breaks historical values and causes `normalizeFieldValue` validation to reject previously valid student records on next edit.
- **Evidence:** `apps/api/src/core/custom-fields/custom-fields.service.ts:57, 483-506`.
- **Affected Entities & Modules:** `CustomFieldDefinition.optionsJson`, `StudentProfile.customFields`.
- **Business & Security Impact:** Admins cannot safely fix a typo in a dropdown option after students are enrolled.
- **Recommended Solution:** Store `{ id: string, labelAr: string, labelEn?: string, isActive?: boolean }` objects in `optionsJson` (while keeping backward compatibility for string arrays) and persist option `id` in `customFields`.
- **Acceptance Criteria:** Renaming an option label updates display across all existing students without invalidating stored values.
- **Verification Status:** VERIFIED.

### `DF-DB-04` — Backend Ignores `SchoolFieldOverride.isRequired` and Existing-Record Backfill Policy
- **Severity / Priority:** **High / P1**
- **Description:**
  1. `SchoolAdminService.createStudent` and `updateStudent` never check `SchoolFieldOverride` (`isRequired`) for core optional fields (`birthDate`, `district`, `address`, `guardianPhone`, `studentPhone`).
  2. When an admin adds a **new** `isRequired: true` custom field after 500 students already exist, `updateStudent` (`school-admin.service.ts:909-917`) throws `400` on any unrelated `customFields` edit until that new field is filled, with no backfill grace policy.
- **Evidence:** `apps/api/src/core/school-admin/school-admin.service.ts:815-925`; `apps/api/src/core/custom-fields/custom-fields.service.ts:412-422`.
- **Affected Entities & Modules:** `SchoolFieldOverride`, `CustomFieldDefinition`, `SchoolAdminService`.
- **Business & Security Impact:** Direct API calls bypass core required policies; existing student edits can unexpectedly fail when new required fields are introduced.
- **Recommended Solution:** Enforce `SchoolFieldOverride.isRequired` on the backend, and add a `requiredMode` (`NEW_ONLY` vs `ALL_ON_EDIT`) or data-completion report for backfilling existing records.
- **Acceptance Criteria:** Backend rejects missing overridden required core fields; admins can choose whether new required fields block existing-record edits.
- **Verification Status:** VERIFIED.

### `DF-DB-05` — Core Fields That Must Remain Immutable Core Columns
- **Severity / Priority:** **Info / P0 (Design Guardrail)**
- **Description:** The following fields drive RBAC, tenant isolation, billing, academic rollover, or unique login identity and **must never** be moved into `customFields` or made hideable via `SchoolFieldOverride`:
  - `StudentProfile`: `id`, `schoolId`, `userId`, `academicCode`, `classroomId`, `parentInviteCode`, `status`, `graduatedYear`.
  - `User`: `username`, `passwordHash`, `fullName`, `isActive`.
  - `FeeInvoice`: `amount`, `dueDate`, `status`, `studentProfileId`.
  - `Bus`: `plateNumber`, `routeName`, `supervisorUserId`.
- **Evidence:** `apps/api/prisma/schema.prisma:249-283, 589-662`; `apps/api/src/core/access-scope/access-scope.service.ts:101-225`.
- **Verification Status:** VERIFIED.
