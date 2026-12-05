# 07 — Remaining Risks & Deferred Items (`Dynamic ERP Fields — Phase 1`)

| ID | Risk / Gap | Severity / Priority | Current State / Mitigation | Planned Phase |
| :--- | :--- | :---: | :--- | :---: |
| **DF-DB-03** | `SELECT` / `MULTI_SELECT` options stored as string labels instead of stable option IDs. | Medium / P2 | Duplicate/empty/oversized options are validated, but renaming an option label still requires manual migration of existing values. | Phase 2 |
| **DF-IMP-02** | Mobile app (`apps/app`) does not render `PARENT_AND_STUDENT` custom fields yet. | Medium / P1 | `/auth/me` returns sanitized `PARENT_AND_STUDENT` `customFields`, ready for mobile UI consumption. | Phase 2 |
| **DF-IMP-01** | `STAFF`, `BUS`, `INVOICE`, `CLASSROOM`, `PARENT` custom fields not wired yet. | Medium / P1 | Disabled in `CustomFieldsSettingsPanel` UI and rejected (`400`) on backend so no misleading/unvalidated data is created. | Phase 2 |
| **DF-FUNC-02 (CSV Template)** | `BulkImportStudentsPanel.tsx` UI does not yet include dynamic custom field columns in its downloadable CSV template. | Medium / P2 | Backend `bulkImportStudents` now validates `customFields` and `SchoolFieldOverride.isRequired` and returns real per-row error reasons. | Phase 2 |
| **DF-SEC-06 (Distributed)** | `RateLimitGuard` uses an in-memory `Map` per Node process. | Low / P2 | Sufficient for single-instance deployment; swap to Redis store before horizontal multi-replica API scaling. | Phase 2/3 |
| **DF-SEC-05 (Export Log)** | Client-side `exportStudentsCSV` does not emit a server-side `AuditLog` entry. | Low / P2 | Add server-side export endpoint or audit beacon when moving exports server-side. | Phase 2 |
| **DF-ARCH-01** | Shared types not yet extracted to `packages/shared`. | Low / P2 | Types match between API DTOs and `DynamicFieldsForm.tsx`. | Phase 2 |
| **Repo Governance** | GitHub branch protection on `main` (`HTTP 403` on Free private plan) cannot enforce CI checks on merge until plan upgrade. | High / Ops | CI workflow (`.github/workflows/ci.yml`) now runs migrations + all 12 tests and fails on regression. | Ops |
