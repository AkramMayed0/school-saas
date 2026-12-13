# 03 — الحقول الديناميكية والكيانات (`Dynamic Fields & Entities`)

> **الأدلة الفعلية:** [custom-fields.controller.ts](../../../../../apps/api/src/core/custom-fields/custom-fields.controller.ts)، [custom-fields.service.ts](../../../../../apps/api/src/core/custom-fields/custom-fields.service.ts)، و[dynamic-fields.ts](../../../../../packages/shared/src/dynamic-fields.ts).

## 1. جرد قدرات `CustomFieldsService` الحالية (`AS-IS`)

| المحور | الوضع الفعلي في الكود | الأدلة والقيود |
| :--- | :--- | :--- |
| **`Entity Types`** | `6` قيم في Prisma (`STUDENT, STAFF, PARENT, CLASSROOM, BUS, INVOICE`)؛ **واحد فقط مفعل (`STUDENT`)** | `custom-fields.service.ts:53-55` (`SUPPORTED_PHASE1_ENTITIES`) |
| **`Field Types`** | `9` أنواع: `TEXT, TEXTAREA, NUMBER, DATE, SELECT, MULTI_SELECT, BOOLEAN, PHONE, EMAIL` | `schema.prisma:820-830` |
| **`Definitions` & `Values`** | التعريفات في `CustomFieldDefinition`؛ القيم تخزن في `Json?` (`StudentProfile.customFields`) | سقف `40` حقلاً للكيان و`50` خياراً (`L96-100`) |
| **`Validation` & `Required`** | قواعد `minLength/maxLength/min/max/integerOnly/minDate/maxDate/minSelect/maxSelect` + `isRequired` | يتحقق منها الخادم؛ حجز مفاتيح النظام (`RESERVED_KEYS`, `L80-94`) |
| **`Visibility` & `Overrides`** | `ADMIN_ONLY`, `STAFF`, `PARENT_AND_STUDENT` + `SchoolFieldOverride` لـ `5` حقول أساسية للطالب فقط | `CORE_OVERRIDABLE_FIELDS` (`L57-70`) |
| **`Default Values` & `Presets`** | لا يوجد حقل `defaultValue` عام في التعريف؛ توجد قوالب جاهزة (`ApplyPresetDto`) بالخدمة | `custom-fields.controller.ts:22` |
| **`Search / Filter / Import / Export`** | فلاتر `9` معاملات (`eq, contains, gt..isNotEmpty`) + `showInTable` + `showInExport` + حماية CSV من Formula Injection | مختبرة في `unit.spec.ts` (`7/7` ناجحة) |
| **`Field Lifecycle` & `Integrity`** | `isActive`, `reorder`, وحذف/تعطيل؛ **لكن تعديل نوع حقل مستخدم قديم لا يعيد ترحيل القيم السابقة** | — |

---

## 2. خطوات إضافة `Entity Type` جديد حالياً (المسار اليدوي)

1. إضافة القيمة في `enum CustomFieldEntity` في `schema.prisma` (إن لم تكن موجودة) وإضافة `customFields Json?` على النموذج المستهدف + تشغيل Migration.
2. تحديث `CustomFieldEntityType` في `packages/shared/src/dynamic-fields.ts`.
3. إضافة الكيان إلى `SUPPORTED_PHASE1_ENTITIES` و`CORE_OVERRIDABLE_FIELDS` في `custom-fields.service.ts`.
4. ربط دوال التحقق والتطهير (`validateCustomFields` / `sanitizeCustomFieldsByRole`) داخل خدمة الكيان الجديد (كما في `SchoolAdminService` للطلاب).
5. إضافة واجهة العرض والتحرير (`DynamicFieldsForm.tsx`) في `Admin Web` و`Mobile App`.
