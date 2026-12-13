# SEC-11 — المرحلة الخامسة: استوديو التخصيص وتجربة المستخدم (`Customization Studio & UX Design`)

> **الهدف الاستراتيجي:** تصميم تجربة مستخدم احترافية وسهلة لاستوديو التخصيص (`Customization Studio`)، تتيح لمديري المدارس والمنصة إدارة التخصيصات المعتمدة دون الحاجة لخبرة برمجية، مع مراعاة الخصوصية والأمان و`RTL/LTR` وإمكانية الوصول (`Accessibility`).
>
> **نطاق المرحلة:** تصميم UX ومواصفات تجربة المستخدم فقط — **ممنوع تعديل الكود أو `Prisma Schema` أو إنشاء `Migrations` أو تثبيت مكتبات أو تنفيذ `PoC` أو بناء واجهات إنتاج/HTML prototypes أو اعتماد قرارات `Accepted` أو بدء `Phase 06`**.

---

## خريطة الوثائق (21 وثيقة)

| # | الملف | المحور |
| :-: | :--- | :--- |
| 00 | [00-README.md](./00-README.md) | الفهرس العام، النطاق، والروابط المرجعية |
| 01 | [01-ux-research-benchmarking.md](./01-ux-research-benchmarking.md) | دراسة تجارب المنافسين (`Odoo Studio`, `Frappe`, `Directus`, `Power Apps`, `Salesforce`, `ServiceNow`) |
| 02 | [02-personas-user-needs.md](./02-personas-user-needs.md) | الشخصيات السبع (`Personas`) واحتياجاتها المستنتجة |
| 03 | [03-information-architecture.md](./03-information-architecture.md) | مقارنة بدائل هيكل المعلومات (`IA-A / IA-B / IA-C`) والأقسام العشرة |
| 04 | [04-customization-studio-overview.md](./04-customization-studio-overview.md) | تجربة الصفحة الرئيسية للاستوديو (`Overview`) والبحث الموحد |
| 05 | [05-module-management-experience.md](./05-module-management-experience.md) | تجربة إدارة القطاعات، التفعيل، وأثر التعطيل |
| 06 | [06-entity-field-management.md](./06-entity-field-management.md) | إدارة الكيانات والحقول (`STUDENT` مثالاً)، الأرشفة، واكتمال البيانات |
| 07 | [07-drag-drop-form-builder.md](./07-drag-drop-form-builder.md) | مصمم النماذج السحبي (`Drag & Drop Form Builder`) ودراسة حالة تسجيل الطالب |
| 08 | [08-policy-configuration-editor.md](./08-policy-configuration-editor.md) | محرر السياسات والإعدادات دون إظهار `JSON` أو تعقيد تقني |
| 09 | [09-declarative-condition-builder.md](./09-declarative-condition-builder.md) | منشئ الشروط التصريحية المرئي (`Visual Condition Builder`) |
| 10 | [10-workflow-template-experience.md](./10-workflow-template-experience.md) | تخصيص قوالب إجراءات العمل والموافقات (`Workflow Templates`) |
| 11 | [11-roles-permissions-experience.md](./11-roles-permissions-experience.md) | تجربة إدارة الأدوار والصلاحيات بالتكامل مع `SEC-02` |
| 12 | [12-dashboard-navigation-customization.md](./12-dashboard-navigation-customization.md) | تخصيص لوحة التحكم والقوائم وفصل المدرسة عن تفضيل المستخدم |
| 13 | [13-templates-reports-experience.md](./13-templates-reports-experience.md) | قوالب المستندات والأعمدة والفلاتر في التقارير |
| 14 | [14-publishing-version-history.md](./14-publishing-version-history.md) | تجربة النشر، المعاينة، الإصدارات، و`Rollback` |
| 15 | [15-visual-design-alternatives.md](./15-visual-design-alternatives.md) | مقارنة الاتجاهات التصميمية الثلاثة (`UX-A / UX-B / UX-C`) |
| 16 | [16-user-journeys-wireframes.md](./16-user-journeys-wireframes.md) | مسارات المستخدم والـ `Wireframes` لـ `14` سيناريو تشغيلياً |
| 17 | [17-accessibility-responsive-rtl.md](./17-accessibility-responsive-rtl.md) | متطلبات `RTL/LTR`، `Accessibility`، والتجاوب (`Responsive`) |
| 18 | [18-sec08-foundation-ux.md](./18-sec08-foundation-ux.md) | الحد الأدنى من واجهات التخصيص اللازمة لقطاع التواصل (`SEC-08`) |
| 19 | [19-usability-testing-plan.md](./19-usability-testing-plan.md) | خطة اختبارات قابلية الاستخدام ومقاييس النجاح المبدئية |
| 20 | [20-ux-decisions-executive-findings.md](./20-ux-decisions-executive-findings.md) | القرارات المعلقة (`UX-DEC`) وتقييم الجاهزية للمرحلة السادسة (`Phase 06`) |

---

## المراجع السابقة
- [Phase 01](../phase-01-current-system/00-README.md) | [Phase 02](../phase-02-benchmarking/00-README.md) | [Phase 03](../phase-03-product-requirements/00-README.md) | [Phase 04](../phase-04-technical-architecture/00-README.md)
