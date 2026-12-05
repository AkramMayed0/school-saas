# 05 — Privacy & Data Protection (`Dynamic ERP Fields — Phase 1`)

---

## 1. Data Classification

| Classification | Examples | Storage & Access Controls |
| :--- | :--- | :--- |
| **Restricted Identity / Confidential** | `national_id`, `previous_school`, admin behavioral/financial notes | `CustomFieldVisibility.ADMIN_ONLY` default; never returned to `TEACHER`, `SUPERVISOR`, `PARENT`, or `STUDENT`; never logged in `AuditLog`. |
| **Sensitive Health / Emergency** | `medical_notes`, `blood_type`, `emergency_phone`, `authorized_pickup` | `CustomFieldVisibility.STAFF` default; never returned on `/auth/login`, `/auth/me`, or to `PARENT`/`STUDENT` unless explicitly permitted; redacted in `AuditLogService.sanitizeMetadata`. |
| **Standard Operational** | `uniform_size`, `canteen_subscribed`, `nationality` | `STAFF` or `PARENT_AND_STUDENT`; validated on write, sanitized on read. |
| **Credentials** | `passwordHash`, temporary onboarding passwords | `bcrypt` hashed in `User.passwordHash`; `initialPassword` no longer persisted (`null`) on new creates/resets and omitted from all read APIs and CSV exports. |

---

## 2. Audit Logging (`AuditLogModule`)
- Implemented append-only `AuditLog` table + `AuditLogService` (`apps/api/src/core/audit-log/audit-log.service.ts`).
- Records `actorUserId`, `schoolId`, `action`, `entityType`, `entityId`, `metadata` (field keys/visibility diffs only), `ipAddress`, `userAgent`, `createdAt`.
- `AuditLogService.sanitizeMetadata` recursively redacts sensitive keys (`password`, `token`, `secret`, `national_id`, `medical_notes`, `emergency_phone`, `guardianPhone`, `studentPhone`).
- Access via `GET /api/audit-logs` is restricted to `SCHOOL_ADMIN` and `VICE_PRINCIPAL` scoped to `req.schoolId`; no `PATCH` or `DELETE` endpoints exist.

---

## 3. Previously Exposed Credentials — Required Rotation & Remediation
Because earlier code versions persisted plaintext `initialPassword` in `User.initialPassword` and `StudentProfile.initialPassword` (and returned them via `listStudents`, `listStaff`, `listParents`, `/auth/me`, and CSV export):
1. **Nullify historical plaintext columns** during production cutover:
   ```sql
   UPDATE User SET initialPassword = NULL, mustChangePassword = TRUE WHERE initialPassword IS NOT NULL;
   UPDATE StudentProfile SET initialPassword = NULL WHERE initialPassword IS NOT NULL;
   ```
2. **Force password rotation** for any accounts created prior to Phase 1 whose initial passwords were never changed (`mustChangePassword = true` + admin-triggered `resetStudentPassword` / `resetStaffPassword` / `resetParentPassword` as needed).

---

## 4. Retention, Encryption, Backup & Deletion Requirements (Not Implemented in App Code)
- **Database Encryption at Rest & TLS in Transit:** Must be configured at the infrastructure/MySQL layer (TLS connections for `DATABASE_URL` and encrypted EBS/volume storage). *Not verified/implemented in application code.*
- **Retention & Deletion:** Define a school offboarding/retention policy (e.g., retain `AuditLog` for 1–3 academic years, purge archived student PII per local education/privacy policy). *Not automated yet.*
- **Backups:** Encrypted daily `mysqldump`/snapshot backups with tested restore drills before running migrations.
