# 21 — خطة الانتقال والتوافق العكسي (`Migration & Compatibility`)

> **المبدأ الحاكم:** انتقال تدريجي عبر `Additive Migration`، `Backfill`، `Compatibility Adapters`، `Shadow Validation`، و`Controlled Cutover` — دون `Big Bang Rewrite`، ودون نقل صلاحيات قديمة غير آمنة، ودون منح الأدوار القديمة صلاحيات جديدة تلقائياً، ودون تفعيل إعدادات مخزنة غير مطبقة تلقائياً دون قرار واضح.

## مصفوفة الترحيل للعناصر الـ `11` الحالية

| العنصر الحالي | `1. Current Storage` | `2. Target Concept` | `3. Migration Strategy` | `4. Validation` | `5. Compatibility` | `6. Rollback` | `7. Security Impact` | `8. Ownership` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **1. `School JSON Configs`** | أعمدة JSON بجدول `School` | `ConfigurationValue` (`Atomic`) | `Additive + Backfill + Shadow Reads` | رفض المجهول/غير الصالح | محول قراءة انتقالي | `Feature Flag` للكود؛ `Forward Recovery` للبيانات الجديدة | **لا تُحوّل قيمة غير صالحة** | `SEC-11` |
| **2. `enrollmentConfig`** | `School.enrollmentConfig` | مفاتيح ذرية (`CFG-05`) | تفكيك `Backfill` + تفعيل `enableInitialPayment` فقط بقرار `SEC-05` (`GAP-038`) | مطابقة `Schema` | قراءة ثنائية حتى `Cutover` | لا يعيد تفعيل مهمل | عدم اختراع قيم ناقصة | `SEC-05` |
| **3. `studentPolicyConfig`** | `School.studentPolicyConfig` | `10` مفاتيح ذرية | `Backfill` كـ `Stored-Only` حتى تأكيد منطق `SEC-05` (`GAP-033`) | `Zod` لكل مفتاح | لا يفرض تطبيقاً غير مثبت | إيقاف العرض فقط | منع كشف غير المفعل | `SEC-05` |
| **4. `gradingConfig`** | `School.gradingConfig` | مفاتيح `SEC-06` | `Backfill` للموجود فقط | مطابقة `SEC-06` | توافق قراءة | إعادة مؤشر القراءة | عزل `schoolId` | `SEC-06` |
| **5. `SchoolFieldOverride`** | جدول `SchoolFieldOverride` | جزء من `EntityRegistry` | إبقاء + ربط بحالة الحقل | تحقق `Backend` | متوافق تماماً | بلا حذف بيانات | فحص `@RequirePermission` | `SEC-11` |
| **6. `CustomFieldDefinition`** | `CustomFieldDefinition` (`STUDENT`) | `entityType VARCHAR(64)` | `Additive` + توسيع `STAFF/PARENT` | فحص `Unique(school,entity,key)` | متوافق لـ `STUDENT` | إبقاء العمود القديم | إضافة `isSensitive` | `SEC-11` |
| **7. `Existing Custom Field Values`** | `Student.customFields` JSON | `Hybrid Core + JSON` | **بقاء في مكانه دون نقل قسري** | تحقق عند التعديل الجديد | قراءة تاريخية كاملة | لا حاجة لترحيل عكسي | إخفاء الحساس لغير المخول | `SEC-05` |
| **8. `SchoolModule`** | `SchoolModule (ModuleKey)` | `sectorId + Lifecycle` | `Additive` + `Backfill` + `Adapter` | فحص `DAG` الاعتماديات | قراءة `ModuleKey` انتقالياً | إبقاء `ModuleKey` احتياطياً | فرض `ModuleAccessGuard` | `SEC-11` |
| **9. `Custom Roles`** | `CustomRole` (`SEC-02`) | `RBAC + Deny-by-default` | **استبعاد الصلاحيات غير الآمنة (`GAP-004`)** وعدم منح الجديد تلقائياً | مراجعة أمنية قبل `Cutover` | الحفاظ على الصحيح فقط | إبطال فوري للجلسات | حرج (`Deny-by-default`) | `SEC-02` |
| **10. `Dashboard Layout`** | `dashboardLayout` | **فصل** `School Default` عن `UserPreference` | نقل تفضيلات الفرد لـ `UserPreference` والمدرسة لـ `SchoolLayout` | فصل النطاقين | عرض افتراضي عند الفقدان | فصل دون كسر | عدم كشف بيانات محجوبة | `SEC-11` |
| **11. `TeacherChatSettings`** | جدول `TeacherChatSettings` | `CFG-08-010A` + `UserPref` | محول قراءة + `Backfill` | مطابقة `CFG-08-010A/C` | قراءة ثنائية (`GAP-026`) | إعادة القراءة القديمة | تطبيق ساعات العمل في `API` | `SEC-08` |

> **تنبيه `Rollback` بعد `Cutover`:** إذا أُنشئت معاملات أو سياسات جديدة بعد `Cutover`، فلا يكفي استرجاع نسخة قديمة؛ بل يلزم **`Forward Recovery`** لحماية المعاملات المنشأة حديثاً.
