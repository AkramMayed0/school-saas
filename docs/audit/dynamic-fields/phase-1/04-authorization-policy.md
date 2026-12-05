# 04 — Centralized Authorization Policy (`Dynamic ERP Fields — Phase 1`)

---

## 1. Tenant & Record-Level Isolation
- **Tenant Context:** Derived exclusively from `JwtAuthGuard` + `RolesGuard` (`apps/api/src/core/guards/roles.guard.ts`) verifying active `SchoolMembership` (`isActive = true`) and active `School` (`isActive = true`) for `x-school-id`. Client-supplied `schoolId` in body/query without active membership is rejected with `403`.
- **Schema Mutations (`POST`, `PATCH`, `DELETE`, `PUT /overrides`, `POST /apply-preset`):** Restricted to `SCHOOL_ADMIN` and `VICE_PRINCIPAL`.
- **Unsupported Entities:** `STAFF`, `PARENT`, `CLASSROOM`, `BUS`, `INVOICE` are rejected on all `/custom-fields*` endpoints (`CustomFieldsService.assertSupportedEntity`) and disabled in `CustomFieldsSettingsPanel.tsx`.

---

## 2. Field-Level Security Matrix (Deny-by-Default)

| `CustomFieldVisibility` | `SCHOOL_ADMIN` / `VICE_PRINCIPAL` | `SUPERVISOR` / `TEACHER` | `PARENT` / `STUDENT` |
| :--- | :---: | :---: | :---: |
| **`ADMIN_ONLY`** *(Default)* | Read / Write / Export | Denied | Denied |
| **`STAFF`** | Read / Write / Export | Read *(scoped students)* | Denied |
| **`PARENT_AND_STUDENT`** | Read / Write / Export | Read *(scoped students)* | Read *(own / linked child only)* |

### Key Policy Guarantees
1. **Deny-by-Default Creation:** New custom fields default to `visibility = ADMIN_ONLY` and `showInExport = false`.
2. **Sensitive Presets:** `national_id` and `previous_school` default to `ADMIN_ONLY`; `medical_notes`, `blood_type`, `emergency_phone`, and `authorized_pickup` default to `STAFF`; only `uniform_size` and `canteen_subscribed` default to `PARENT_AND_STUDENT`.
3. **Write Protection & Hidden-Value Preservation:** `CustomFieldsService.validateAndNormalizeValues` checks `canRolesViewField(def.visibility, actorRoles)` before accepting any incoming field key (`403 Forbidden` if unauthorized) and preserves existing hidden keys when authorized keys are updated.
4. **Multi-Role Resolution:** If a user holds multiple roles in a school (e.g., `TEACHER` + `PARENT`), `canRolesViewField` resolves to the highest privilege among their active school roles (`ADMIN/VP` > `STAFF` > `PARENT/STUDENT`). Record-level scope (`AccessScopeService` / `getScopedClassroomIds`) still restricts which students they can access.
5. **No Stale Cache:** Visibility definitions are queried fresh from MySQL on every read/write (`AuthService.buildUserContext`, `SchoolAdminService.listStudents`, `CustomFieldsService.getSchemaForSchool`).

---

## 3. Backward-Compatibility Migration Strategy
Existing `CustomFieldDefinition` rows created prior to Phase 1 keep their stored `visibility` and `showInExport` values; `0002_phase1_dynamic_fields_hardening` sets column defaults to `ADMIN_ONLY` and `showInExport = false` for all future rows without breaking existing school configurations.
