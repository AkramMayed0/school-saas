# 08 — Prioritized Improvement Roadmap & Executive Summary (`Dynamic ERP Fields`)

---

## Executive Summary & Production-Readiness Verdict

### Production-Readiness Verdict: **NOT READY FOR PRODUCTION**
The Phase 1 implementation establishes a solid architectural foundation (`CustomFieldDefinition`, `SchoolFieldOverride`, `CustomFieldsModule`, `DynamicFieldsForm`, and `CustomFieldsSettingsPanel`). However, **critical security, data-integrity, and deployment blockers** prevent safe production rollout today:

1. **Critical PII Leak (`DF-SEC-01`):** `AuthService.buildUserContext` (`/auth/login` and `/auth/me`) returns raw `studentProfile.customFields` (and `initialPassword`) to `STUDENT` users without `CustomFieldsService.sanitizeCustomFieldsForRoles`, exposing `ADMIN_ONLY` and `STAFF` fields.
2. **Missing Prisma Migration (`DF-DB-01`):** Schema changes were applied via `prisma db push` with no SQL migration file in `apps/api/prisma/migrations/`, which will fail `prisma migrate deploy` in production.
3. **Zero Automated Tests (`DF-QA-01`):** No unit, integration, or authorization tests protect field validation or visibility boundaries.
4. **Inconsistent Enforcement & Data Risks (`DF-ARCH-04`, `DF-DB-02`, `DF-SEC-02`, `DF-SEC-03`):** Concurrent `updateStudent` calls have a JSON lost-update race; `SchoolFieldOverride` is UI-only; CSV export lacks formula-injection protection and skips custom fields; `STAFF`/`BUS`/`INVOICE` tabs appear in Settings without backend/form wiring.

---

## Prioritized Improvement Roadmap

### P0 — Critical Blockers (Must Fix Before Production)
| ID | Action | Target Files | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **DF-SEC-01** | Sanitize `studentProfile.customFields` in `AuthService.buildUserContext` using `[SchoolRole.STUDENT]` and omit `initialPassword`. | `apps/api/src/core/auth/auth.service.ts` | `/auth/login` & `/auth/me` never return `ADMIN_ONLY`/`STAFF` custom fields or `initialPassword`. |
| **DF-DB-01** | Create and commit Prisma migration for `CustomFieldDefinition`, `SchoolFieldOverride`, and `customFields` columns + `migration_lock.toml`. | `apps/api/prisma/migrations/` | `prisma migrate deploy` succeeds on clean MySQL 8 with 0 drift. |
| **DF-QA-01** | Add Jest + Supertest tests for validation, role-based visibility sanitization, `/auth/me`, and cross-tenant isolation. | `apps/api/test/` | All P0 security & validation tests pass in CI. |

### P1 — High Priority (Core Hardening & Phase 1 Completion)
| ID | Action | Target Files | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **DF-SEC-02** | Neutralize CSV formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) in `exportToCsv`. | `apps/admin-web/src/lib/csv.ts` | Formula payloads are escaped with leading `'` in exported CSVs. |
| **DF-FUNC-01** | Include role-sanitized `showInExport` custom fields in `exportStudentsCSV`. | `apps/admin-web/src/app/dashboard/page.tsx` | Exported student CSV includes permitted `showInExport` columns. |
| **DF-SEC-03** | Guard against prototype pollution (`__proto__`, `constructor`, `prototype`), max keys, and max string lengths in `CustomFieldsService`. | `apps/api/src/core/custom-fields/custom-fields.service.ts` | Oversized or reserved-key payloads return `400 Bad Request`. |
| **DF-SEC-04** | Restrict `initialPassword` in `listStudents` to `SCHOOL_ADMIN`/`VICE_PRINCIPAL` only. | `apps/api/src/core/school-admin/school-admin.service.ts` | `TEACHER`/`SUPERVISOR` do not receive `initialPassword`. |
| **DF-DB-02** | Wrap `updateStudent` read-merge-write inside `$transaction` with row lock or optimistic version check. | `apps/api/src/core/school-admin/school-admin.service.ts` | Concurrent custom field updates do not overwrite each other. |
| **DF-ARCH-02 / DF-DB-04** | Validate `SchoolFieldOverride.fieldKey` against an authoritative backend registry and enforce overridden `isRequired` in `createStudent`/`updateStudent`. | `custom-fields.service.ts`, `school-admin.service.ts` | Direct API calls cannot bypass `SchoolFieldOverride.isRequired`. |
| **DF-ARCH-04 / DF-UX-03** | Apply `fieldOverrides` in `StudentDetailDrawer`, display `customFields` in `overview` tab, and fix `bulkImportStudents` error reporting + custom field support. | `StudentDetailDrawer.tsx`, `BulkImportStudentsPanel.tsx`, `school-admin.service.ts` | Create, Edit, and Bulk Import enforce identical rules. |
| **DF-UX-01** | Add Edit Field modal (`PATCH /custom-fields/:id`) in `CustomFieldsSettingsPanel`. | `CustomFieldsSettingsPanel.tsx` | Admins can edit field metadata without archiving. |
| **DF-IMP-01** | Either disable/mark `STAFF`, `BUS`, `INVOICE` tabs as Coming Soon or complete Phase 2 wiring. | `CustomFieldsSettingsPanel.tsx` | No dead/unwired entity tabs in Settings. |
| **DF-IMP-02** | Render `PARENT_AND_STUDENT` custom fields in `apps/app` mobile screens. | `apps/app/src/` | Parents/students see permitted custom fields on mobile. |

### P2 — Medium Priority (ERP Scale & Usability)
| ID | Action |
| :--- | :--- |
| **DF-DB-03** | Migrate `optionsJson` to stable `{ id, labelAr, labelEn }` option objects. |
| **DF-ARCH-01** | Move dynamic field TypeScript types into `packages/shared`. |
| **DF-SEC-05 / DF-SEC-06** | Add `AuditLog` for schema/PII changes and global `@nestjs/throttler` rate limiting. |
| **DF-FUNC-03 / DF-FUNC-04** | Add `defaultValue`, regex/length `validationJson`, `PHONE` validation, data masking, and custom-field table filtering/completion reports. |
| **DF-UX-02 / DF-UX-04** | Add live form preview, preset field preview modal, `showInExport` toggle, section grouping, and full accessibility labels. |

### P3 — Future Enhancements
| ID | Action |
| :--- | :--- |
| **DF-FUNC-05** | Conditional field visibility (`dependsOnKey`/`dependsOnValue`) and granular field-level write permissions per role. |
