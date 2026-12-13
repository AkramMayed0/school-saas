# 01 — نظرة عامة على القطاع (`Sector Overview`)

## 1. الهدف الاستراتيجي للقطاع
تحويل `school-saas` من نظام إدارة مدرسية ذي قطاعات ثابتة إلى **منصة ERP تعليمية قابلة للتوسع (`Extensible Educational ERP Platform`)** تمكّن المدارس من تخصيص بياناتها وسياساتها ضمن حدود آمنة، وتمكّن فريق التطوير من إضافة قطاعات وكيانات جديدة بصورة معيارية دون إعادة بناء النواة.

---

## 2. ملخص الوضع الحالي (`AS-IS`) مقابل التصميم المستهدف (`TO-BE — Proposed`)

| المحور | الوضع الحالي (`AS-IS` — مثبت بالكود) | التصميم المستهدف (`TO-BE — Proposed`) |
| :--- | :--- | :--- |
| **تسجيل القطاعات** | `enum ModuleKey` (`6` قيم) + تعديل `5–7` ملفات متفرقة (`GAP-063`) | `Modular Monolith` + `Typed Sector Manifest` + تسجيل مركزي صريح |
| **الحقول الديناميكية** | `CustomFieldDefinition` محصور في `STUDENT` فقط (`GAP-032`) | `Hybrid Core + JSON` + `EntityRegistry` قابل للتوسع (`STAFF, PARENT, CLASSROOM...`) |
| **الإعدادات والسياسات** | `3` أعمدة JSON بجدول `School` (`enrollmentConfig`, `studentPolicyConfig`, `gradingConfig`) بلا إصدارات (`GAP-062`) | `Typed Configuration Registry` + `Effective Resolver` + `PolicyVersion / Snapshot` |
| **النماذج والشروط** | ترتيب ثابت (`section`, `sortOrder`) بلا شروط تفاعلية (`GAP-064`) | `Drag & Drop Form Builder` + محرك شروط تصريحية آمن (`Typed AST`) |
| **الأمن والتدقيق** | غياب `@RequirePermission` عن بعض مسارات التخصيص (`GAP-004`) وقصور `AuditLog` (`GAP-006`) | `Deny-by-default` + `@RequirePermission` + `AuditLog` مع `Redaction` |

---

## 3. الجهات المستفيدة (`Stakeholders`)
- **مدير المنصة (`Platform Admin`):** تفعيل الوحدات للمدارس وضبط القيم المقفلة والحدود.
- **مدير المدرسة والموظف المخول (`School Admin / Staff`):** تخصيص الحقول، النماذج، السياسات المحلية، وقوالب الإجراءات.
- **مسؤول الأدوار (`Custom Role Admin`):** إدارة أدوار المدرسة وفق صلاحيات الوحدات المفعلة.
- **فريق التطوير (`Developers`):** إضافة قطاعات وكيانات جديدة عبر `Developer SDK` وعقود واضحة.
- **المستخدم النهائي (`End User`):** تخصيص تفضيلاته الشخصية (`User Preferences`).
## 4. الاستقلال المؤسسي والتبني الانتقائي للقطاعات (`DEC-11-09 — Proposed`)
يجب أن تدعم المنصة مستقبلاً **استقلال نطاق استخدام الوزارة (أو أي مؤسسة إشرافية) عن نطاق استخدام المدارس** (`FR-11-23`):
- لا يُفترض أن الوزارة ستستخدم جميع قطاعات النظام، ولا أن اهتمامها يقتصر دائماً على التواصل فقط.
- **السيناريوهات التصميمية المدعومة (`Proposed — ليست قرارات تجارية أو قانونية معتمدة`):**
  1. `Ministry Communication Only` (الوزارة للتواصل فقط، والمدارس لبقية الـ ERP).
  2. `Ministry Communication + Selected Sectors` (الوزارة للتواصل + قطاعات منتقاة).
  3. `Full Institutional Integration` (تكامل مؤسسي شامل ضمن نطاقات معتمدة).
  4. `Independent School ERP` / `School Communication Only` / `Schools Using External ERP Systems`.
  5. `Ministry Withdrawal from a Selected Sector` (انسحاب الوزارة دون تعطيل القطاع للمدارس).
  6. `Future Independent Sector Deployment` (نشر قطاع مستقل مستقبلاً).
- **مبدأ الأمان (`Deny-by-default` بين المؤسسات):** لا يعني تفعيل قطاع للمدرسة منح الوزارة وصولاً إليه، ولا تملك الوزارة وصولاً شاملاً للمحادثات الخاصة أو البيانات المالية أو الموظفين أو الطلاب أو إعدادات المدارس الداخلية؛ وتبقى الصلاحيات التنظيمية الفعلية بحالة **`Needs Verification` (`UNK-41`)**.
