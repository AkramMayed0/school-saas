# 03 — Security and Privacy Audit (`Dynamic ERP Fields`)

**Priority Focus:** Student PII protection, medical/identity data isolation, cross-tenant isolation, RBAC, and injection/payload safety.

---

## 1. Non-Destructive Security Checks Executed (Live API)

Executed against `http://localhost:3001/api` using isolated synthetic seed accounts (`noor_admin`, `fahad_sup`, `noor_stu101`, `abu_ahmed`) without modifying records:

| Check | Endpoint / Action | Observed Status | Result |
| :--- | :--- | :---: | :--- |
| Admin read schema | `GET /custom-fields?entityType=STUDENT&includeInactive=true` | `200` | PASS |
| Student read schema | `GET /custom-fields?entityType=STUDENT` | `200` (`presets: []`) | PASS |
| Cross-tenant read | `GET /custom-fields` with foreign `x-school-id` | `403` | PASS |
| Supervisor create field | `POST /custom-fields` as `SUPERVISOR` | `403` | PASS |
| Student create field | `POST /custom-fields` as `STUDENT` | `403` | PASS |
| Parent modify overrides | `PUT /custom-fields/overrides` as `PARENT` | `403` | PASS |
| Supervisor apply preset | `POST /custom-fields/apply-preset` as `SUPERVISOR` | `403` | PASS |
| Student `/auth/me` PII check | `GET /auth/me` as `noor_stu101` | `200` | **FAIL (`DF-SEC-01`)** — raw `studentProfile.customFields` and `initialPassword` keys returned unsanitized |

---

## 2. Security & Privacy Findings

### `DF-SEC-01` — Unsanitized `studentProfile.customFields` (and `initialPassword`) Exposed in `/auth/login` and `/auth/me`
- **Severity / Priority:** **Critical / P0**
- **Description:** `AuthService.buildUserContext` (`auth.service.ts:269-275, 315`) queries `user.studentProfile` with `include: { classroom: ... }` and returns the entire `studentProfile` object directly to the authenticated user on login and `GET /api/auth/me` without calling `CustomFieldsService.sanitizeCustomFieldsForRoles`.
- **Evidence:** `apps/api/src/core/auth/auth.service.ts:269-275, 315`; verified live via `GET /api/auth/me` (`studentProfile.hasCustomFieldsKey=True`, `studentProfile.hasInitialPasswordKey=True`).
- **Affected Entities & Modules:** `AuthService`, `StudentProfile`, `apps/app`.
- **Business & Security Impact:** Any `STUDENT` can read **`ADMIN_ONLY`** and **`STAFF`** custom fields (e.g., `previous_school`, confidential behavioral/financial exemptions, `national_id`, `medical_notes`) by inspecting `/api/auth/login` or `/api/auth/me`, completely bypassing `CustomFieldVisibility`.
- **Recommended Solution:** Sanitize `user.studentProfile.customFields` in `AuthService.buildUserContext` using `[SchoolRole.STUDENT]` (and omit `initialPassword` from `studentProfile` select).
- **Acceptance Criteria:** `/auth/login` and `/auth/me` return only `PARENT_AND_STUDENT` custom fields inside `studentProfile.customFields` and never return `initialPassword`.
- **Verification Status:** **VERIFIED** (code + live API `/auth/me`).

### `DF-SEC-02` — CSV Formula Injection Risk in `exportToCsv`
- **Severity / Priority:** **High / P1**
- **Description:** `apps/admin-web/src/lib/csv.ts:4-10` escapes double quotes (`"`) but does not neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`). When `customFields` (free-text `TEXT`/`TEXTAREA` entered by users) are exported to CSV, Excel/LibreOffice can execute injected formulas.
- **Evidence:** `apps/admin-web/src/lib/csv.ts:9` (`row.map((v) => \`"${String(v ?? '').replace(/"/g, '""')}"\`)`).
- **Affected Entities & Modules:** `apps/admin-web/src/lib/csv.ts`, all CSV exports.
- **Business & Security Impact:** Client-side formula execution when school admins open exported student/staff/finance CSV files in Excel.
- **Recommended Solution:** Prefix any cell whose trimmed or leading value starts with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote `'` before quoting.
- **Acceptance Criteria:** Cells starting with `=CMD(...)` or `+1+1` are exported as `'=CMD(...)` inside quotes.
- **Verification Status:** VERIFIED (code inspection).

### `DF-SEC-03` — Missing Prototype Pollution & Payload Size Guards on `customFields` JSON
- **Severity / Priority:** **High / P1**
- **Description:** `CreateStudentDto` and `UpdateStudentDto` use `@IsObject()` (`school-admin.dto.ts:149-151, 195-197`), and `validateAndNormalizeValues` iterates `Object.entries(incoming)` and spreads `options.existing` into a plain `{}` object (`custom-fields.service.ts:401-410`) without rejecting `__proto__`, `constructor`, `prototype`, limiting max key count, or limiting max string byte size (`TEXT`/`TEXTAREA` can accept multi-megabyte strings).
- **Evidence:** `apps/api/src/core/school-admin/dto/school-admin.dto.ts:149-151, 195-197`; `apps/api/src/core/custom-fields/custom-fields.service.ts:401-410, 463-506`.
- **Affected Entities & Modules:** `CustomFieldsService`, `SchoolAdminService`.
- **Business & Security Impact:** Memory/DB bloat (DoS via oversized JSON payloads) and potential prototype pollution in downstream object consumers.
- **Recommended Solution:** Reject reserved keys (`__proto__`, `constructor`, `prototype`), enforce `MAX_KEYS = 50` and max value length (`TEXT <= 255`, `TEXTAREA <= 2000`), and use `Object.create(null)` or `Map` during normalization.
- **Acceptance Criteria:** Payloads with >2000 chars or `__proto__` keys fail with `400 Bad Request`.
- **Verification Status:** VERIFIED (code inspection).

### `DF-SEC-04` — `listStudents` Exposes `initialPassword` to `TEACHER` and `SUPERVISOR`
- **Severity / Priority:** **High / P1**
- **Description:** `SchoolAdminService.listStudents` (`school-admin.service.ts:751-798`) is accessible to `TEACHER` and `SUPERVISOR` (`school-admin.controller.ts:147-159`), and while it sanitizes `customFields` for `schoolRoles`, line 796 unconditionally returns `initialPassword: s.initialPassword ?? null` to teachers and supervisors.
- **Evidence:** `apps/api/src/core/school-admin/school-admin.service.ts:796`; `school-admin.controller.ts:147-159`.
- **Affected Entities & Modules:** `SchoolAdminService.listStudents`.
- **Business & Security Impact:** Account takeover risk—teachers/supervisors can view students' initial passwords.
- **Recommended Solution:** Return `initialPassword` only when `schoolRoles` includes `SCHOOL_ADMIN` or `VICE_PRINCIPAL` (and phase out plaintext `initialPassword` per Issue #5).
- **Acceptance Criteria:** `GET /school-admin/students` as `TEACHER` or `SUPERVISOR` omits `initialPassword`.
- **Verification Status:** VERIFIED (code inspection).

### `DF-SEC-05` — No Audit Trail for Schema Changes or Sensitive PII Access/Edits
- **Severity / Priority:** **Medium / P1**
- **Description:** Creating, modifying, or archiving `CustomFieldDefinition` (including changing `visibility` from `ADMIN_ONLY` to `PARENT_AND_STUDENT`) and modifying sensitive student fields (`national_id`, `medical_notes`) produce zero audit log records.
- **Evidence:** `apps/api/src/core/custom-fields/custom-fields.service.ts` and `apps/api/prisma/schema.prisma` (no `AuditLog` model).
- **Affected Entities & Modules:** `CustomFieldsModule`, `SchoolAdminModule`.
- **Business & Security Impact:** Impossible to investigate who exposed a restricted field or altered student identity/medical data.
- **Recommended Solution:** Add an append-only `AuditLog` table recording `actorUserId`, `schoolId`, `action`, `entityType`, `entityId`, and diff metadata.
- **Acceptance Criteria:** Visibility changes and sensitive field edits emit immutable audit records.
- **Verification Status:** VERIFIED.

### `DF-SEC-06` — No Rate Limiting on `CustomFieldsController` or Large Bulk Mutations
- **Severity / Priority:** **Medium / P2**
- **Description:** No `@nestjs/throttler` or request rate limiting is configured globally or on `/custom-fields/*`.
- **Evidence:** `apps/api/src/app.module.ts:1-31`, `apps/api/src/core/custom-fields/custom-fields.controller.ts:1-108`.
- **Affected Entities & Modules:** `apps/api`.
- **Business & Security Impact:** Automated abuse or rapid schema churn could degrade MySQL performance.
- **Recommended Solution:** Configure `@nestjs/throttler` globally and apply tighter limits on schema write endpoints.
- **Acceptance Criteria:** Excessive requests return `429 Too Many Requests`.
- **Verification Status:** VERIFIED.
