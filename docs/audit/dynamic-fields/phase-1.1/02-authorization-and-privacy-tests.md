# 02 — Authorization & Privacy Tests (`Phase 1.1`)

## 1. Multi-Role & Record-Scope Isolation Matrix

| Scenario Tested | Expected Behavior | Actual Verified Result | Test Reference |
| :--- | :--- | :--- | :--- |
| `TEACHER` (Class A) + `PARENT` (child in Class B) accesses unlinked student in Class B | `403 Forbidden` | `403 Forbidden` | `phase1-1-security.spec.ts` Test 1 |
| `SUPERVISOR` (Grade 1) + `PARENT` (child in Grade 2 / Class B) accesses unlinked student in Class B | `403 Forbidden` | `403 Forbidden` | `phase1-1-security.spec.ts` Test 1 |
| `TEACHER+PARENT` / `SUPERVISOR+PARENT` records attendance or creates homework in child's Class B | `403 Forbidden` | `403 Forbidden` | `phase1-1-security.spec.ts` Test 1 |
| `TEACHER+PARENT` / `SUPERVISOR+PARENT` lists homework in child's Class B | `200 OK`, sees **only** own child's submission (other students' submissions stripped) | `200 OK`, `CHILD_SUBMISSION` present, `OTHER_STUDENT_SECRET_SUBMISSION` absent | `phase1-1-security.spec.ts` Test 1 |
| `TEACHER+PARENT` calls `GET /api/school-admin/students` | Sees Class A students only, never Class B | Only Class A student returned | `phase1-1-security.spec.ts` Test 1 |
| Revoked membership (`isActive = false`) | `403 Forbidden` | `403 Forbidden` | `phase1-1-security.spec.ts` Test 2 |
| Multi-school user (active School A, inactive School B) | `200 OK` on School A, `403 Forbidden` on School B | `200` on School A, `403` on School B | `phase1-1-security.spec.ts` Test 2 |
| Pure `PARENT` accessing unlinked student | `403 Forbidden` | `403 Forbidden` | `phase1-1-security.spec.ts` Test 2 |
| Cross-tenant valid foreign IDs (Admin B -> School A field/student) | `404 Not Found` (with School B header), `403 Forbidden` (with School A header) | `404` / `403` | `security-e2e.spec.ts` Test 2 |

---

## 2. Sensitive Field Permissions & Historical Definition Remediation

- **Read/Write/Export Separation:**
  - Read: `CustomFieldsService.sanitizeCustomFieldsForRoles` enforces `ADMIN_ONLY` > `STAFF` > `PARENT_AND_STUDENT`.
  - Write: `CustomFieldsService.validateAndNormalizeValues` checks `canRolesViewField` and preserves hidden keys on partial updates; schema-level `PATCH /students/:id` is restricted to `SCHOOL_ADMIN` and `VICE_PRINCIPAL`.
  - Export: `SchoolAdminService.exportStudentsCsv` enforces `isActive && showInExport && canRolesViewField(def.visibility, schoolRoles)` and restricts core PII (`birthDate`, `district`, `address`, `guardianPhone`, `studentPhone`) to `SCHOOL_ADMIN` / `VICE_PRINCIPAL`.
  - Filter: Custom-field filtering is not implemented in Phase 1/1.1 (deferred to Phase 2).
- **Historical Pre-Phase 1 Definitions:**
  - Migration `0002_phase1_dynamic_fields_hardening` sets column defaults `visibility = 'ADMIN_ONLY'` and `showInExport = false` for new definitions without silently overwriting existing school configurations.
  - **Safe Remediation Strategy:** Before production cutover, run a read-only audit query to list any historical `CustomFieldDefinition` rows with `visibility != 'ADMIN_ONLY'` or `showInExport = true` created prior to Phase 1, and review/confirm them with each school administrator before tightening visibility.
