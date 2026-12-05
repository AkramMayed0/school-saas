# 01 — Current Implementation Inventory (`Dynamic ERP Fields`)

**Audit Date:** 2026-12-05  
**Scope:** Full repository inspection (`apps/api`, `apps/admin-web`, `apps/app`, `packages/shared`, `apps/api/prisma`).  
**Verdict:** **Partially Implemented (MVP Phase 1 for `STUDENT` only; not production-ready).**

---

## 1. Implementation Matrix (Verified)

| Layer / Component | Status | Evidence (File & Lines) | Notes |
| :--- | :--- | :--- | :--- |
| **Prisma Schema Models & Enums** | **Implemented (Schema)** | `apps/api/prisma/schema.prisma:679-737` | `CustomFieldEntity`, `CustomFieldType`, `CustomFieldVisibility`, `CustomFieldDefinition`, `SchoolFieldOverride`. |
| **Target Table `customFields Json?` Columns** | **Implemented (Schema)** | `apps/api/prisma/schema.prisma:125, 203, 267, 598, 657` | Added on `StudentProfile`, `SchoolMembership`, `Classroom`, `Bus`, `FeeInvoice`. (`ParentStudentLink` omitted). |
| **Prisma SQL Migration** | **Missing** | `apps/api/prisma/migrations/` (only `0001_init/migration.sql`) | Applied via `prisma db push` only; no migration file exists for Dynamic Fields. |
| **Backend Module (`CustomFieldsModule`)** | **Implemented** | `apps/api/src/core/custom-fields/custom-fields.module.ts:1-12`, `app.module.ts:5, 21` | `@Global()` module exposing `CustomFieldsController` and `CustomFieldsService`. |
| **Custom Field Definition CRUD & Presets** | **Implemented** | `apps/api/src/core/custom-fields/custom-fields.controller.ts:37-108`, `custom-fields.service.ts:132-380` | `GET /custom-fields`, `POST`, `PATCH /:id`, `PATCH /reorder`, `DELETE /:id` (archive), `PUT /overrides`, `POST /apply-preset`. |
| **Presets (`STUDENT` only)** | **Implemented (1 entity)** | `apps/api/src/core/custom-fields/custom-fields.service.ts:31-125` | 3 presets (`identity_admission`, `medical_emergency`, `services_uniform`). Empty `[]` for all other entities. |
| **Value Validation & Role Sanitization** | **Partially Implemented** | `custom-fields.service.ts:386-515`, `school-admin.service.ts:751-945` | Wired **only** into `SchoolAdminService.listStudents`, `createStudent`, `updateStudent`. **Missing** in `AuthService.buildUserContext` (`/auth/login`, `/auth/me`) and `bulkImportStudents`. |
| **Core Field Overrides Enforcement** | **Partially Implemented (UI-only)** | `AddStudentDrawer.tsx:36-47`, `CustomFieldsSettingsPanel.tsx:22-28` | Enforced in `AddStudentDrawer` UI only; **ignored** in `StudentDetailDrawer`, `bulkImportStudents`, and backend `createStudent`/`updateStudent`. |
| **Admin Web Settings UI** | **Implemented** | `apps/admin-web/src/components/features/settings/CustomFieldsSettingsPanel.tsx:1-548` | Supports entity tabs, presets, add field, reorder, archive/restore, core overrides. Shows tabs for `STAFF`/`BUS`/`INVOICE` that have no backend wiring yet. |
| **Admin Web Dynamic Form Renderer** | **Implemented** | `apps/admin-web/src/components/features/settings/DynamicFieldsForm.tsx:1-213` | Renders `TEXT`, `TEXTAREA`, `NUMBER`, `DATE`, `PHONE`, `EMAIL`, `SELECT`, `MULTI_SELECT`, `BOOLEAN`. |
| **Admin Web Student Forms & Table** | **Partially Implemented** | `AddStudentDrawer.tsx`, `StudentDetailDrawer.tsx`, `dashboard/page.tsx:900-930` | Create, edit (`profile` tab), and `showInTable` columns work for `STUDENT`. **Missing** in `StudentDetailDrawer` `overview` tab and `Staff`/`Bus`/`Invoice` forms. |
| **CSV Import & Export Integration** | **Missing** | `dashboard/page.tsx:528-560`, `BulkImportStudentsPanel.tsx`, `school-admin.service.ts:1036-1081` | `exportStudentsCSV` hardcodes 11 columns and ignores `showInExport`; `bulkImportStudents` ignores `customFields`. |
| **Mobile App (`apps/app`) Integration** | **Missing** | `apps/app/src/` (`0` matches for `customFields` / `custom-fields`) | Parents and students on mobile cannot view `PARENT_AND_STUDENT` custom fields. |
| **Automated Tests** | **Missing** | `apps/api/`, `apps/admin-web/`, `apps/app/` (`0` test files) | Zero unit, integration, security, or E2E tests exist. |

---

## 2. Key Discovery Findings

### `DF-IMP-01` — Settings UI Exposes Unwired Entities (`STAFF`, `BUS`, `INVOICE`)
- **Severity / Priority:** Medium / P1
- **Description:** `CustomFieldsSettingsPanel.tsx:314-319` allows admins to create custom fields for `STAFF`, `BUS`, and `INVOICE`, and `schema.prisma` adds `customFields Json?` on those models. However, `StaffPanel`, `AddStaffDrawer`, `StaffDetailDrawer`, `TransportPanel`, `FinancePanel`, and their backend services (`createStaff`, `updateStaff`, `createBus`, `createInvoice`) never read, validate, save, or render `customFields`.
- **Evidence:** `apps/admin-web/src/components/features/settings/CustomFieldsSettingsPanel.tsx:314-319`; `apps/api/prisma/schema.prisma:125, 598, 657`.
- **Affected Entities & Modules:** `STAFF`, `BUS`, `INVOICE` (`SchoolAdminModule`, `TransportModule`, `FinanceModule`).
- **Business & Security Impact:** Admins configure fields expecting them to appear in staff/bus/invoice forms, leading to confusion and wasted setup time.
- **Recommended Solution:** Either mark `STAFF`, `BUS`, `INVOICE` as "Coming Soon / Disabled" in the UI until wired, or complete backend + UI wiring in Phase 2.
- **Acceptance Criteria:** Every entity tab selectable in Settings has matching backend validation/sanitization and form rendering.
- **Verification Status:** VERIFIED (code inspection across `apps/api/src` and `apps/admin-web/src`).

### `DF-IMP-02` — Mobile Application Has Zero Dynamic Fields Integration
- **Severity / Priority:** Medium / P1
- **Description:** `CustomFieldVisibility.PARENT_AND_STUDENT` is exposed in the Settings UI, yet `apps/app/src/` makes zero calls to `/custom-fields` and never renders `customFields`.
- **Evidence:** Recursive search across `apps/app/src/` returned `0` matches for `customFields` or `custom-fields`.
- **Affected Entities & Modules:** `STUDENT`, `apps/app`.
- **Business & Security Impact:** Fields marked visible to parents/students are invisible in the mobile app.
- **Recommended Solution:** Add a lightweight `DynamicFieldsDisplay` component in `apps/app` consuming sanitized `customFields` + `GET /custom-fields?entityType=STUDENT`.
- **Acceptance Criteria:** Parent/Student mobile profile screens render `PARENT_AND_STUDENT` custom fields and never display `STAFF`/`ADMIN_ONLY` fields.
- **Verification Status:** VERIFIED.
