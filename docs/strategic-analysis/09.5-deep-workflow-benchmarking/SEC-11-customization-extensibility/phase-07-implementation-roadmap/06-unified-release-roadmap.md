# 06 — خارطة الإصدارات الموحدة (`Unified Release Roadmap`)

| الإصدار | الهدف الاستراتيجي | أبرز المخرجات | نقطة التقاطع مع `SEC-08` | شرط الخروج (`Exit Gate`) |
| :--- | :--- | :--- | :--- | :--- |
| **`R0`** | الجاهزية الهندسية وسد الثغرات الحرجة | `CI`, `Standards`, `GAP-004/006/007/027/001`, `PoC-01/02/03` | تهيئة بيئة تطوير آمنة | اجتياز `CI` و`PoC-01..03` وحسم `DEC` |
| **`R1`** | النواة التأسيسية المشتركة (`Minimum Shared Foundation`) | `Manifest`, `Registry`, `Req/Opt Deps`, `RBAC`, `OrgContext`, `Typed Config`, `Resolver`, `Min Versioning`, `Audit`, `Min SchoolModule` | **تثبيت العقود التي يعتمد عليها `SEC-08`** | نجاح اختبارات `Contract & Isolation` |
| **`R2`** | تمكين تطوير `SEC-08` والإطلاق التجريبي | `SEC-08 Manifest`, `CFG-08 (R0)`, `Membership Integrity`, `Optional Academic Sync`, `UserPrefs`, `Foundation UX`, بوابات `R0` | **يبدأ فريق التواصل النواة فور انتهاء `R1` العقود** | إغلاق جميع بوابات الأمان `R0` قبل `Pilot A` |
| **`R3`** | التخصيص الأساسي للمدارس | `EntityRegistry`, `Dynamic Fields (STAFF/PARENT/CLASSROOM)`, `Basic Form Builder`, `Policy Mgmt`, `Studio` | مستقل عن `Pilot A` | نجاح `Usability` و`PoC-04` |
| **`R4`** | التخصيص المتقدم | `Declarative Conditions (AST)`, `Workflow Templates`, `Advanced Layouts`, `Templates & Reports` | مستقل | نجاح `PoC-05` و`Cycle Detection` |
| **`R5`** | توسع المطورين | `Developer SDK`, `pnpm generate:sector`, `Architecture Tests`, `New Sector Guide` | يسهل إضافة قطاعات مثل المكتبة | نجاح اختبار إضافة قطاع في `CI` |
| **`Future`** | الحوكمة المؤسسية والوزارية | `Selective Institutional Adoption`, `Ministry Governance`, `Authorized Sharing` | تفعيل القنوات الوزارية (`UNK-39/40/41`) | تحقق ميداني من الصلاحيات الوزارية |
