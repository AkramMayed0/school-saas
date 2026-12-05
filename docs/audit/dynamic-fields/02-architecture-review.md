# 02 — Architecture Review (`Dynamic ERP Fields`)

**Overall Assessment:** The **Hybrid Core + JSON (`CustomFieldDefinition` + `customFields Json?`)** architecture is well-suited for a multi-tenant MySQL 8 + Prisma SaaS ERP, but the current implementation couples validation and sanitization only to `SchoolAdminService` student endpoints instead of enforcing them consistently across all read/write paths and shared contracts.

---

## Findings

### `DF-ARCH-01` — No Shared TypeScript Contracts in `packages/shared`
- **Severity / Priority:** Medium / P2
- **Description:** `CustomFieldEntity`, `CustomFieldType`, `CustomFieldVisibility`, `CustomFieldDefinition`, and `SchoolFieldOverride` types are duplicated locally inside `apps/admin-web/src/components/features/settings/DynamicFieldsForm.tsx:6-60` instead of living in `@school-saas/shared`.
- **Evidence:** `apps/admin-web/src/components/features/settings/DynamicFieldsForm.tsx:6-60`; `packages/shared/src/` has no custom-fields exports.
- **Affected Entities & Modules:** `packages/shared`, `apps/admin-web`, `apps/app`, `apps/api`.
- **Business & Security Impact:** Drift between web, mobile, and API contracts as new field types (`FILE`, validation rules) are added.
- **Recommended Solution:** Move shared DTO/schema interfaces and helper formatters into `packages/shared`.
- **Acceptance Criteria:** Both `admin-web` and `apps/app` import dynamic field types from `@school-saas/shared`.
- **Verification Status:** VERIFIED.

### `DF-ARCH-02` — Centralize Core Field Registry Instead of Hardcoding in Settings UI
- **Severity / Priority:** Medium / P1
- **Description:** The list of overridable core fields (`birthDate`, `district`, `address`, `guardianPhone`, `studentPhone`) is hardcoded in `CustomFieldsSettingsPanel.tsx:22-31` and manually queried in `AddStudentDrawer.tsx:36-40`, while `CustomFieldsService.upsertOverrides` (`custom-fields.service.ts:304-335`) accepts arbitrary `fieldKey` strings without verifying they belong to a valid registry for that `entityType`.
- **Evidence:** `apps/admin-web/src/components/features/settings/CustomFieldsSettingsPanel.tsx:22-31`; `apps/api/src/core/custom-fields/custom-fields.service.ts:304-335`.
- **Affected Entities & Modules:** `CustomFieldsService`, `SchoolFieldOverride`, `STUDENT`.
- **Business & Security Impact:** Arbitrary/typo `fieldKey` entries can be stored in `SchoolFieldOverride`, and mandatory system identifiers could be mistakenly overridden if exposed later.
- **Recommended Solution:** Define an authoritative `CORE_OVERRIDABLE_FIELDS` registry per `CustomFieldEntity` in the backend and reject unknown or non-overridable core keys (e.g., `fullName`, `academicCode`) in `upsertOverrides`.
- **Acceptance Criteria:** `PUT /custom-fields/overrides` returns `400 Bad Request` for invalid or protected core keys.
- **Verification Status:** VERIFIED.

### `DF-ARCH-03` — Presets Are Hardcoded in Backend Service Without Versioning or Conflict Preview
- **Severity / Priority:** Low / P2
- **Description:** `STUDENT_PRESETS` is hardcoded in `custom-fields.service.ts:31-125` and `applyPreset` silently skips existing `key`s without showing the admin which fields will be added or skipped.
- **Evidence:** `apps/api/src/core/custom-fields/custom-fields.service.ts:31-125, 337-384`.
- **Affected Entities & Modules:** `CustomFieldsService`, `CustomFieldsSettingsPanel`.
- **Business & Security Impact:** Admins cannot preview preset fields before applying, nor customize preset field selection.
- **Recommended Solution:** Expose preset field definitions in `GET /custom-fields` (or `GET /custom-fields/presets`) so the UI can show a preview modal with checkboxes before applying.
- **Acceptance Criteria:** Admin can preview exact fields/types/visibility of any preset before applying it.
- **Verification Status:** VERIFIED.

### `DF-ARCH-04` — Inconsistent Enforcement Across Single Create, Edit, and Bulk Import
- **Severity / Priority:** High / P1
- **Description:** Three separate student mutation paths behave differently:
  1. `AddStudentDrawer` reads `fieldOverrides` + `customFieldDefs`.
  2. `StudentDetailDrawer` reads `customFieldDefs` but ignores `fieldOverrides` (`StudentDetailDrawer.tsx:685-745`).
  3. `bulkImportStudents` (`school-admin.service.ts:1036-1081`) ignores both `fieldOverrides` and `customFields` (and catches errors with a hardcoded wrong message `'اسم المستخدم مسجل مسبقاً'`).
- **Evidence:** `apps/admin-web/src/components/features/students/StudentDetailDrawer.tsx:685-745`; `apps/api/src/core/school-admin/school-admin.service.ts:1036-1081`.
- **Affected Entities & Modules:** `SchoolAdminService`, `AddStudentDrawer`, `StudentDetailDrawer`, `BulkImportStudentsPanel`.
- **Business & Security Impact:** Required field policies can be bypassed via Edit or Bulk Import, and bulk import fails with misleading errors when a custom field is marked required.
- **Recommended Solution:** Enforce both `CustomFieldDefinition` and `SchoolFieldOverride` uniformly in backend `createStudent`/`updateStudent`/`bulkImportStudents`, and share field override rendering across Create and Edit drawers.
- **Acceptance Criteria:** Create, Edit, and Bulk Import enforce identical validation rules and return accurate per-row error reasons.
- **Verification Status:** VERIFIED.
