# 07 — الأدوار والصلاحيات ونطاق الوصول (`Roles, Permissions & Access Scope`)

> **الأدلة الفعلية:** [permissions.ts](../../../../../packages/shared/src/permissions.ts)، [custom-roles.service.ts](../../../../../apps/api/src/core/roles/custom-roles.service.ts)، [roles.guard.ts](../../../../../apps/api/src/core/guards/roles.guard.ts)، و[module-access.guard.ts](../../../../../apps/api/src/core/guards/module-access.guard.ts).

## 1. المكونات الحالية للتفويض (`AS-IS`)

- **الأدوار الثابتة (`SchoolRole`):** 6 أدوار (`SCHOOL_ADMIN`, `VICE_PRINCIPAL`, `SUPERVISOR`, `TEACHER`, `PARENT`, `STUDENT`) + علامتا المنصة (`isSuperAdmin`, `isMinistryAdmin` في `User`).
- **الأدوار المخصصة (`CustomRole`):** لكل مدرسة أدوار مخصصة تحفظ مصفوفة صلاحيات (`permissions Json`)؛ وتمنح `resolveEffectivePermissions` (`custom-roles.service.ts:24-64`) **جميع صلاحيات `ALL_PERMISSION_KEYS` تلقائياً** للـ `SCHOOL_ADMIN` و`VICE_PRINCIPAL`.
- **تعريفات ومجموعات وقوالب الصلاحيات:** مُعرّفة بشكل ثابت (`Hardcoded`) في `PERMISSION_TREE` و`DEFAULT_ROLE_TEMPLATES` (`packages/shared/src/permissions.ts`).
- **الحراس (`Guards`) ونطاق الموارد (`AccessScopeService`):**
  - `RolesGuard`: يتحقق من `@SuperAdminOnly`, `@MinistryOnly`, `@Roles`, و`@RequirePermission`. **تنبيه (`GAP-004`):** وحدات عديدة (`Groups`, `Communication`, `CustomFields`, `Attendance`, `Homework`, `Transport`) ما زالت تعتمد `@Roles` فقط دون `@RequirePermission`!
  - `ModuleAccessGuard`: يتحقق من تفعيل `SchoolModule` وتاريخ انتهائه وعزل `schoolId`.
  - `AccessScopeService`: يتحقق من نطاق المعلم/المشرف/ولي الأمر على الموارد؛ لكن بعض التحققات ما زالت تعتمد مطابقة نصية (`GAP-049`) أو تفتقد فحص العضوية (`GAP-060`).

---

## 2. خطوات تسجيل صلاحيات قطاع جديد حالياً (`Compile-time Modification`)

1. تعديل `packages/shared/src/permissions.ts` لإضافة `PermissionGroup` جديدة و`PermissionNode[]` وتحديث `DEFAULT_ROLE_TEMPLATES` ثم إعادة بناء `@school-saas/shared`.
2. ربط `moduleKey` في شجرة الصلاحيات بقيمة من `enum ModuleKey` في `schema.prisma`.
3. إضافة `@RequirePermission('new_sector.view')` و`@RequireModule(ModuleKey.NEW_SECTOR)` على كل Endpoint في الـ Controller الجديد.
4. تشغيل `CustomRolesService.ensureDefaultRoles` للمدارس الجديدة (مع ملاحظة أن **المدارس القائمة مسبقاً لن تحصل على الصلاحيات الجديدة تلقائياً في أدوارها المخصصة المحفوظة** ما لم تُحدّث يدوياً أو عبر سكربت!).
