# 19 — خطة الانتقال والتوافق العكسي (`Migration & Backward Compatibility`)

> **المبدأ الحاكم:** انتقال تدريجي (`Incremental Migration`) دون أي **`Big Bang Rewrite`**، مع حماية إعدادات المدارس الحالية وعدم اختراع قيم تاريخية غير موجودة.

## 1. خريطة الترحيل من المكونات الحالية إلى المستهدفة (`Legacy-to-Target Mapping`)

| المكون الحالي (`AS-IS`) | التصميم المستهدف (`TO-BE`) | استراتيجية الانتقال الآمن |
| :--- | :--- | :--- |
| **`SchoolModule` + `ModuleKey` enum** | `SchoolModule` موسع بـ `sectorId (VARCHAR)` وحالة دورة الحياة | `Additive Migration`: إضافة العمود الجديد + `Backfill` من `moduleKey` + `Compatibility Adapter` |
| **`CustomFieldEntity` enum + `CustomFieldDefinition`** | `entityType (VARCHAR 64)` + `EntityRegistry` + `isSensitive` | ترحيل القيم القائمة (`STUDENT`) مع إبقاء `SchoolFieldOverride` متوافقاً |
| **`School.enrollmentConfig` & `studentPolicyConfig` & `gradingConfig`** | مفاتيح ذرية في `ConfigurationValue` + `Typed Registry` | `Backfill` للمفاتيح الموجودة فعلاً دون اختراع مفاتيح ناقصة + `Shadow Reads` للتحقق |
| **`dashboardLayout` & `TeacherChatSettings`** | فصل `School Default Dashboard Layout` عن `UserPreference` (`LOCAL`) + `CFG-08-010A` | فصل التفضيلات الشخصية عن إعدادات المدرسة عبر محول قراءة انتقالي |
| **`Existing Permission Definitions`** | تسجيل في `SectorManifest` مع `Deny-by-default` للجديد فقط | عدم سحب الصلاحيات الصحيحة القائمة، **مع استبعاد الصلاحيات القديمة المثبت عدم أمانها أو خطئها (`GAP-004`) وإخضاعها للتصحيح** |

---

## 2. مراحل التنفيذ التدريجي (`Cutover & Rollback`)
1. **`Additive Migration & Compatibility Adapters`:** إضافة الجداول/الأعمدة الجديدة دون حذف الأعمدة القديمة، وبناء محولات تقرأ من الجديد وتكتب فيه مع تزامن آمن عبر `Feature Flags`.
2. **`Backfill & Shadow Reads`:** ترحيل بيانات المدارس القائمة ومقارنة القراءات (`Shadow Reads`) للتحقق من تطابق القيم دون اختلاف قبل `Cutover`.
3. **`Cutover & Legacy Retirement`:** تحويل القراءة إلى `Effective Configuration Resolver` وإيقاف الكتابة في أعمدة JSON القديمة بعد استقرار المراقبة.
4. **الفرق في التراجع (`Rollback`):** التراجع عن **الكود** يعيد تفعيل مسار القراءة القديم عبر `Feature Flag`، بينما **البيانات الجديدة** التي أُنشئت بعد التحويل تُحفظ أو تُرحّل للأمام (`Forward Recovery`) ولا تُمحى.
