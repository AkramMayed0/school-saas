# SEC-11 — المرحلة الرابعة: التصميم التقني والمعماري (`Technical Architecture & Extensibility Design`)

> **الهدف الاستراتيجي:** تصميم نواة تخصيص وتوسع معيارية (`Modular Monolith + Typed Registries`) لـ `school-saas` تتيح إضافة قطاعات ووحدات وكيانات جديدة مستقبلاً دون إعادة بناء النواة، مع الحفاظ على سلامة البيانات وعزل المدارس (`Tenant Isolation`).
>
> **نطاق المرحلة:** تصميم تقني ومعماري فقط — **ممنوع تعديل الكود أو `Prisma Schema` أو إنشاء `Migrations` أو تثبيت مكتبات أو تنفيذ `PoC` أو بناء `Plugin Engine` أو اعتماد قرارات `Accepted` نهائية**.

---

## خريطة الوثائق (25 وثيقة)

| # | الملف | المحور التقني |
| :-: | :--- | :--- |
| 00 | [00-README.md](./00-README.md) | الفهرس العام، النطاق، والروابط المرجعية |
| 01 | [01-architecture-overview-boundaries.md](./01-architecture-overview-boundaries.md) | الحدود المعمارية، ملكية الخدمات، اتجاه الاعتماديات |
| 02 | [02-sector-manifest-contract.md](./02-sector-manifest-contract.md) | عقد `Sector Manifest` بـ TypeScript، الفحص، ومقارنة آليات التسجيل |
| 03 | [03-module-registry-lifecycle.md](./03-module-registry-lifecycle.md) | سجل الوحدات، فصل دورة المنصة عن المدرسة، والانتقال من `ModuleKey` |
| 04 | [04-developer-sdk-scaffolding.md](./04-developer-sdk-scaffolding.md) | تجربة المطور (`SDK`)، وأداة التوليد المبدئية (`generate:sector`) |
| 05 | [05-typed-configuration-architecture.md](./05-typed-configuration-architecture.md) | معمارية الإعدادات `Typed` وتخزينها وتطور مخططها |
| 06 | [06-effective-configuration-resolver.md](./06-effective-configuration-resolver.md) | حاسبة الإعداد الفعال (`Resolver`)، `Fail-closed`، وأمثلة عملية |
| 07 | [07-policy-versioning-publishing.md](./07-policy-versioning-publishing.md) | إصدارات السياسات، النشر الذري، و`PolicySnapshot` المصغر |
| 08 | [08-dynamic-fields-architecture.md](./08-dynamic-fields-architecture.md) | تطوير `CustomFieldsService` ونموذج `Hybrid Core + JSON` |
| 09 | [09-entity-registration-contracts.md](./09-entity-registration-contracts.md) | عقد تسجيل الكيانات ومقارنة البدائل الأربعة عن `Enum` المركزي |
| 10 | [10-dynamic-forms-architecture.md](./10-dynamic-forms-architecture.md) | معمارية `FormDefinition` ودعم `Create/Edit/View` |
| 11 | [11-declarative-conditions-engine.md](./11-declarative-conditions-engine.md) | محرك الشروط التصريحية الآمن (`AST`، `DAG`، ومنع `eval`) |
| 12 | [12-workflow-components.md](./12-workflow-components.md) | قوالب مسارات العمل ومكونات `Guarded State Machine` |
| 13 | [13-authorization-tenant-isolation.md](./13-authorization-tenant-isolation.md) | التكامل الأمني مع `SEC-02`، `Deny-by-default`، ومنع التسرب |
| 14 | [14-conceptual-logical-data-model.md](./14-conceptual-logical-data-model.md) | نموذج البيانات المفاهيمي والمنطقي ومقارنة الجداول |
| 15 | [15-api-contracts.md](./15-api-contracts.md) | عقود `REST APIs`، `DTOs`، الأقفال التفاؤلية، والأخطاء |
| 16 | [16-cache-performance-reliability.md](./16-cache-performance-reliability.md) | استراتيجية `Cache`، تعدد الخوادم، وأحمال الاختبار الافتراضية |
| 17 | [17-web-mobile-integration.md](./17-web-mobile-integration.md) | التكامل التقني مع `Next.js Admin Web` وتطبيق `Expo Mobile` |
| 18 | [18-cross-sector-service-event-contracts.md](./18-cross-sector-service-event-contracts.md) | عقود الخدمات المتزامنة (`Sync`) والأحداث غير المتزامنة (`Async`) |
| 19 | [19-migration-backward-compatibility.md](./19-migration-backward-compatibility.md) | خطة الانتقال التدريجي من الجداول والـ JSON الحالية |
| 20 | [20-sec08-foundation-architecture.md](./20-sec08-foundation-architecture.md) | الحزمة التأسيسية المصغرة لبدء تطوير `SEC-08` |
| 21 | [21-testing-poc-plans.md](./21-testing-poc-plans.md) | خطة الاختبارات وخطط `PoC` الست المقترحة (دون تنفيذ) |
| 22 | [22-new-sector-development-guide.md](./22-new-sector-development-guide.md) | دليل المطور المبدئي لإضافة قطاع جديد (`Library` كمثال) |
| 23 | [23-architecture-decision-records.md](./23-architecture-decision-records.md) | سجلات القرارات المعمارية (`ADR-11-01` .. `ADR-11-10` — `Proposed`) |
| 24 | [24-executive-architecture-assessment.md](./24-executive-architecture-assessment.md) | التقييم التنفيذي والمخاطر والجاهزية لـ `Phase 05` |

---

## المراجع السابقة
- [Phase 01: تحليل النظام الحالي](../phase-01-current-system/00-README.md) | [Phase 02: التحليل المرجعي](../phase-02-benchmarking/00-README.md) | [Phase 03: متطلبات المنتج](../phase-03-product-requirements/00-README.md)
