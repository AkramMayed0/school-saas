# 22 — الاختبارات، خطط `PoC`، ومعايير القبول (`Testing, PoC & Acceptance`)

> **تنبيه:** لا يُنفذ أي `PoC` في هذه المرحلة؛ الخطط والمعايير أدناه تصميمية للمراحل التنفيذية اللاحقة.

## 1. استراتيجية الاختبارات العشرية
تغطي الاختبارات: `Unit`، `Integration`، `E2E`، `Security`، `Contract (Manifest & Cross-sector)`، `Migration (Shadow Reads)`، `Regression`، `Accessibility (WCAG/Keyboard/RTL)`، `Performance`، و`Usability`.
- **اختبار تصميمي لإضافة قطاع جديد (`Library Management` — دون تنفيذه):** التحقق من أن إضافة `library.manifest.ts` تجتاز فحص `DAG`، وتسجل صلاحياتها بوضع `Deny-by-default`، ولا تكسر اختبارات الانحدار للقطاعات `SEC-01..SEC-11`.

---

## 2. سجل خطط `PoC` الست (`Proposed — غير منفذة`)

| PoC | الفرضية والبيئة والعينة | خطوات التنفيذ والاعتماديات | المقاييس وحدود النجاح/الفشل | `ADR` والأدلة المطلوبة |
| :-: | :--- | :--- | :--- | :--- |
| **`PoC-01`** | **تسجيل `Sector Manifest`:** كشف `DAG` والتكرار في NestJS (`3` قطاعات + دورة متعمدة) | `Bootstrap` + اختبار `CI` (`F0`) | **نجاح:** `< 100ms`؛ **فشل:** تعقيد `DI` أو بطء الإقلاع | `ADR-11-01` (سجل `CI`) |
| **`PoC-02`** | **حاسبة `Config Resolver`:** دقة `false/0` وحدود `Bounded` عبر `Platform/School/User` | اختبارات وحدة لعينة `20` مفتاحاً (`F0`) | **نجاح:** `0` أخطاء نسب أو مصدر؛ **فشل:** لبس بأولوية الموارد | `ADR-11-04/05` |
| **`PoC-03`** | **اتساق السياسة الأمنية:** خادمان + محاكاة فقدان `Pub/Sub` مع `AuthorizationVersion` و`Fail-closed` | اختبار تكامل متعدد العقد (`F0/F2`) | **نجاح:** رفض/تحديث `< 1s`؛ **فشل:** بقاء صلاحية ملغاة نشطة | `ADR-11-08` |
| **`PoC-04`** | **تسجيل الكيانات (`Hybrid`):** دعم `STAFF` في `CustomFieldsService` لعينة `50` سجلاً دون تعديل `Enum` | اختبار تكامل مع `Prisma` | **نجاح:** تحقق وعزل وتصدير موحد؛ **فشل:** تعارض مع `Prisma` | `ADR-11-02/03` |
| **`PoC-05`** | **الشروط التصريحية (`AST`):** تقييم موحد بين `API` و`React` لعينة `10` تعبيرات مع `null` و`DAG` | اختبار مشترك في `@school-saas/shared` | **نجاح:** تطابق تام ومنع الدورات؛ **فشل:** اختلاف تقييم `null` | `ADR-11-06` |
| **`PoC-06`** | **ترحيل الإعدادات القديمة:** `Shadow Reads` لعينة `10` مدارس (`enrollmentConfig` + `studentPolicyConfig`) | سكربت مقارنة قراءات (`Migration`) | **نجاح:** `0` اختلافات في القراءة؛ **فشل:** فقدان قيمة | `ADR-11-04` |

---

## 3. تغطية معايير القبول الفردية (`AC-11-01` إلى `AC-11-40`) والاختبارات المؤسسية
- **`AC-11-01` إلى `AC-11-30`:** موثقة بصيغة `Given/When/Then` في [Phase 03 — Acceptance Criteria](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-11-customization-extensibility/phase-03-product-requirements/16-acceptance-criteria.md) وكل معيار مربوط بمتطلب واحد واختبار مستقل في المصفوفة (`24-master-traceability-matrix.md`).
- **`AC-11-31` إلى `AC-11-40` (اختبارات الاستقلال المؤسسي المقترحة):** موثقة في [14-workflow-templates-business-rules.md](./14-workflow-templates-business-rules.md) وتغطي: `Ministry Communication Only` (`AC-11-31`)، `Independent School ERP / Selective Adoption` (`AC-11-32`)، `Capability Revocation` (`AC-11-33`)، `Cross-organization Denial` (`AC-11-34`)، `Unauthorized Governance Policy` (`AC-11-35`)، `Communication Independence` (`AC-11-36`)، `Optional Dependency Failure` (`AC-11-37`)، `Cross-tenant Metadata Leakage` (`AC-11-38`)، `Historical Data Preservation` (`AC-11-39`)، و`Stale Authorization` عبر `REST/WS/Jobs` (`AC-11-40`).
