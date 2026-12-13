# 11 — الصلاحيات والأمان عند إضافة القطاعات والتخصيص (`Permissions & Security`)

> **المبدأ الأمني المعتمد للدراسة:** **`Deny-by-default`** — أي صلاحية أو حقل أو وحدة جديدة تكون **ممنوعة افتراضياً** ما لم تُمنح صراحةً بدور أو سياسة مصرح بها، مع الحفاظ على **`Tenant Isolation`** فوق أي تخصيص.

## 1. معالجة مشكلة منح الصلاحيات تلقائياً عند إضافة قطاع جديد

في `custom-roles.service.ts:30-38`: يحصل `SCHOOL_ADMIN` و`VICE_PRINCIPAL` على `ALL_PERMISSION_KEYS` تلقائياً؛ أما بقية الأدوار المخصصة (`CustomRole`) فتعتمد على مصفوفة مخزنة في DB.
- **الدرس من `Odoo` و`Frappe` و`Directus`:**
  1. **`Permission Registry`:** كل قطاع يسجل صلاحياته في سجل موحد (`sector.resource.action`) مع تعريف `defaultGrants` الاختيارية.
  2. **الـ `Safe Rollout` للمدارس القائمة:** عند إضافة قطاع جديد، لا تُمنح صلاحياته تلقائياً للأدوار المخصصة للأقسام الأخرى (مثل المحاسب أو أمين المكتبة لا يأخذ صلاحية الرواتب)، بل تُربط بتفعيل `SchoolModule` وبإسناد صريح من مدير المدرسة.
  3. **فصل المستويات الأربعة:** `Module Enablement (SEC-01)` -> `Role/Permission (RBAC)` -> `Scope/Attribute (ABAC / AccessScope)` -> `Field-level Visibility`، مع إلزامية `AuditLog` على كل تغيير في الصلاحيات أو الإعدادات.
