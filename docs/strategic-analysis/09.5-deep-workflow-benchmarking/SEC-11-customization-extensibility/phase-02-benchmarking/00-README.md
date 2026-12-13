# SEC-11 — المرحلة الثانية: التحليل المرجعي العميق لمعمارية التخصيص وقابلية التوسع (`Deep Architecture Benchmarking`)

> **الهدف الاستراتيجي:** دراسة كيفية تصميم الأنظمة العالمية لمعمارية التخصيص، إضافة الوحدات والكيانات والإعدادات والصلاحيات والتكاملات، لتحويل `school-saas` مستقبلاً إلى **`Extensible Educational ERP Platform`** دون السقوط في تعقيد `Overengineering`.
>
> **نطاق المرحلة:** دراسة مرجعية وتحليلية فقط — **لا تعديل للكود أو `Prisma Schema` أو `Migrations`، ولا تنفيذ `PoC` أو `Plugin Engine`، ولا اعتماد معمارية نهائية**.
> **تاريخ مراجعة المصادر:** `2026-12-13`

---

## خريطة الوثائق (17 وثيقة)

| # | الملف | المحور |
| :-: | :--- | :--- |
| 00 | [00-README.md](./00-README.md) | الفهرس، نطاق الدراسة، والروابط المرجعية |
| 01 | [01-benchmark-methodology-sources.md](./01-benchmark-methodology-sources.md) | منهجية التقييم، المصادر الرسمية المؤرخة، وفصل الموثق عن المستنتج |
| 02 | [02-odoo-architecture.md](./02-odoo-architecture.md) | تحليل معمارية `Odoo 18` (`__manifest__`, ORM, Inheritance, ACL) |
| 03 | [03-frappe-erpnext-architecture.md](./03-frappe-erpnext-architecture.md) | تحليل `Frappe v15 / ERPNext` (`DocType`, `hooks.py`, `Custom Field`, `Property Setter`) |
| 04 | [04-directus-metadata-architecture.md](./04-directus-metadata-architecture.md) | تحليل `Directus v11` (`Metadata Mirroring`, `Policies`, `Flows`, `Extensions`) |
| 05 | [05-enterprise-platforms-comparison.md](./05-enterprise-platforms-comparison.md) | مقارنة المنصات المؤسسية (`Salesforce`, `Dataverse`, `ServiceNow`) |
| 06 | [06-educational-platforms-comparison.md](./06-educational-platforms-comparison.md) | مقارنة المنصات التعليمية (`OpenEduCat`, `PowerSchool`, `OpenEMIS`) |
| 07 | [07-new-sector-development-case-study.md](./07-new-sector-development-case-study.md) | دراسة عملية لإضافة `Library Management` في `Odoo` و`Frappe` vs `school-saas` |
| 08 | [08-dynamic-fields-entities-forms.md](./08-dynamic-fields-entities-forms.md) | مقارنة الحقول والكيانات والنماذج وخيارات التخزين الخمسة |
| 09 | [09-policy-configuration-governance.md](./09-policy-configuration-governance.md) | حوكمة السياسات، الوراثة، `PolicyVersion/Snapshot`، والتصنيف الخماسي |
| 10 | [10-workflows-business-rules.md](./10-workflows-business-rules.md) | مقارنة مسارات العمل (`Fixed` vs `Templates` vs `Generic Engine`) |
| 11 | [11-permissions-security.md](./11-permissions-security.md) | الصلاحيات، `Deny-by-default`، عزل المدارس، وتسجيل قطاع جديد |
| 12 | [12-customization-ux.md](./12-customization-ux.md) | تجربة إدارة التخصيص (مدير المنصة vs مدير المدرسة vs المطور) |
| 13 | [13-cross-sector-configuration-inventory.md](./13-cross-sector-configuration-inventory.md) | سجل التخصيص المصحح والمستكمل (`SEC-04/05/08` والحالية) |
| 14 | [14-architecture-alternatives.md](./14-architecture-alternatives.md) | مقارنة البدائل المعمارية الأربعة (`A / B / C / D`) |
| 15 | [15-adoption-gap-analysis.md](./15-adoption-gap-analysis.md) | تحليل فجوات التبني وما يناسب `NestJS/Prisma` مقابل ما يُؤجّل |
| 16 | [16-executive-findings.md](./16-executive-findings.md) | الخلاصة التنفيذية، القرارات المعلقة، والجاهزية لـ `Phase 03` |

---

## المراجع السابقة

- [SEC-11 Phase 01: تحليل النظام الحالي](../phase-01-current-system/00-README.md)
- [SEC-04 Blueprint](../../../../system-blueprint/SEC-04-academic-management/00-README.md) | [SEC-05 Blueprint](../../../../system-blueprint/SEC-05-student-affairs/00-README.md) | [SEC-08 Blueprint](../../../../system-blueprint/SEC-08-communication-groups/00-README.md)
