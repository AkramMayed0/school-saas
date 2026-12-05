# 05 — Functional & Business Gap Analysis (`Dynamic ERP Fields`)

Evaluated from the perspectives of **School Principals, Registrars, Teachers, Accountants, Supervisors, Parents, and Students**.

---

## Findings

### `DF-FUNC-01` — CSV Export (`exportStudentsCSV`) Ignores `showInExport` and Custom Fields
- **Severity / Priority:** High / P1
- **Description:** `CustomFieldDefinition` defines `showInExport` (`schema.prisma:706`, default `true`), yet `exportStudentsCSV` in `apps/admin-web/src/app/dashboard/page.tsx:528-560` hardcodes 11 static columns and exports zero custom fields.
- **Evidence:** `apps/admin-web/src/app/dashboard/page.tsx:528-560`; `apps/api/prisma/schema.prisma:706`.
- **Affected Entities & Modules:** `STUDENT`, `dashboard/page.tsx`.
- **Business & Security Impact:** Registrars cannot export customized student records (e.g., `national_id`, `blood_type`), making `showInExport` non-functional.
- **Recommended Solution:** Dynamically append active `showInExport` definitions (already filtered by caller role!) to `exportStudentsCSV` headers and rows, using CSV-injection-safe `exportToCsv`.
- **Acceptance Criteria:** Exported CSV includes all active `showInExport` fields permitted for the user's role.
- **Verification Status:** VERIFIED.

### `DF-FUNC-02` — Bulk CSV Import Ignores Custom Fields and Masks Validation Errors
- **Severity / Priority:** High / P1
- **Description:** `BulkImportStudentsPanel` and `SchoolAdminService.bulkImportStudents` (`school-admin.service.ts:1036-1081`) do not accept `customFields` columns, and any `BadRequestException` thrown by `createStudent` (including missing required custom fields) is swallowed by `catch` and reported as `'اسم المستخدم مسجل مسبقاً'`.
- **Evidence:** `apps/api/src/core/school-admin/school-admin.service.ts:1066-1081`.
- **Affected Entities & Modules:** `STUDENT`, `BulkImportStudentsPanel`, `SchoolAdminService`.
- **Business & Security Impact:** Schools with required custom fields cannot bulk-import students and receive false duplicate-username errors.
- **Recommended Solution:** Generate dynamic CSV import templates from active `STUDENT` custom fields, accept `customFields` in `BulkImportStudentsDto`, and surface actual error messages in `skipped[].reason`.
- **Acceptance Criteria:** Bulk import validates and persists `customFields` and reports exact per-row validation errors.
- **Verification Status:** VERIFIED.

### `DF-FUNC-03` — Missing Validation Rules, Default Values & Data Masking
- **Severity / Priority:** Medium / P2
- **Description:** `CustomFieldDefinition` supports basic type checks (`NUMBER`, `DATE`, `EMAIL`, `SELECT`) but lacks:
  - `defaultValue` (auto-populated in forms).
  - `validationJson` (`min`, `max`, `minLength`, `maxLength`, regex pattern — e.g., 10-digit National ID).
  - `PHONE` format validation (`normalizeFieldValue` falls through to plain `String(raw).trim()` in `custom-fields.service.ts:504-506`).
  - Sensitive data classification & masking (e.g., masking `national_id` as `******1234` in tables).
- **Evidence:** `apps/api/src/core/custom-fields/custom-fields.service.ts:456-507`.
- **Affected Entities & Modules:** `CustomFieldsService`, `DynamicFieldsForm`.
- **Business & Security Impact:** Registrars can enter malformed National IDs or phone numbers; sensitive IDs display in full on shared screens.
- **Recommended Solution:** Add optional `defaultValue`, `validationJson`, `isSensitive`/`isMasked` metadata, and strict phone/length validation.
- **Acceptance Criteria:** Invalid regex/length/phone values are rejected by API and UI; masked fields obscure characters in table view.
- **Verification Status:** VERIFIED.

### `DF-FUNC-04` — Missing Search, Filtering & Data Completion Reports
- **Severity / Priority:** Medium / P2
- **Description:** Admins and supervisors cannot filter the Students directory by custom `SELECT`/`BOOLEAN` fields (e.g., *"Show all students with allergies"* or *"Show students missing National ID"*), nor view a data-completion report.
- **Evidence:** `apps/admin-web/src/app/dashboard/page.tsx:498-526` (`filteredStudents` only filters `fullName`, `academicCode`, `username`, `classroomId`, `status`).
- **Affected Entities & Modules:** `STUDENT`, `dashboard/page.tsx`, `SchoolAdminService`.
- **Business & Security Impact:** Reduces operational value for registrars and school nurses.
- **Recommended Solution:** Add custom-field filter dropdowns for `SELECT`/`BOOLEAN` fields and a "Missing Required Data" completion counter/filter.
- **Acceptance Criteria:** Admin can filter students by active `SELECT`/`BOOLEAN` custom fields and identify incomplete profiles.
- **Verification Status:** VERIFIED.

### `DF-FUNC-05` — Conditional Fields & Form Customization (P3)
- **Severity / Priority:** Low / P3
- **Description:** Currently all active fields render unconditionally. Schools may later want conditional visibility (e.g., show *"Allergy details"* only when *"Has allergy = Yes"*), and custom field-level write permissions (e.g., nurse can edit `medical_notes` without full `SCHOOL_ADMIN` rights).
- **Evidence:** `apps/api/prisma/schema.prisma:693-715`; `DynamicFieldsForm.tsx:96-212`.
- **Affected Entities & Modules:** `CustomFieldsModule`, `DynamicFieldsForm`.
- **Recommended Solution:** Defer conditional rules (`dependsOnKey`/`dependsOnValue`) and granular role write permissions to Phase 3 after Phase 1/2 stabilization.
- **Acceptance Criteria:** Documented in roadmap as P3 enhancement.
- **Verification Status:** VERIFIED.
