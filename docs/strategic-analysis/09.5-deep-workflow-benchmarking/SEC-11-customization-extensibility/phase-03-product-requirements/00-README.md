# SEC-11 — المرحلة الثالثة: متطلبات المنتج وحوكمة التخصيص (`Product Requirements & Customization Governance`)

> **الهدف:** تحديد متطلبات المنتج وقواعد العمل وحدود التخصيص لقطاع `SEC-11`، لتحويل `school-saas` إلى منصة **`Extensible Educational ERP Platform`** قابلة للتوسع وإضافة قطاعات جديدة مستقبلاً دون إعادة بناء النواة.
>
> **نطاق المرحلة:** تحليل وتصميم متطلبات فقط — **لا تعديل للكود أو `Prisma Schema` أو `Migrations`، ولا تنفيذ `PoC` أو محركات تخصيص عامة، ولا اعتماد معمارية نهائية أو تسجيل قرارات `Accepted` دون موافقة صريحة**.

---

## خريطة الوثائق (20 وثيقة)

| # | الملف | الموضوع |
| :-: | :--- | :--- |
| 00 | [00-README.md](./00-README.md) | الفهرس، نطاق المرحلة، والربط بالوثائق السابقة |
| 01 | [01-product-vision-scope.md](./01-product-vision-scope.md) | رؤية المنتج، الأهداف، التوجهات المبدئية، وما هو خارج النطاق |
| 02 | [02-functional-sector-structure.md](./02-functional-sector-structure.md) | الهيكل الوظيفي للقطاع (`9` قدرات) وحدود الملكية مع `SEC-01` و`SEC-02` |
| 03 | [03-customization-levels-boundaries.md](./03-customization-levels-boundaries.md) | مستويات التخصيص الثلاثة (`Configuration`, `Bounded Low-code`, `Developer`) |
| 04 | [04-sector-extensibility-requirements.md](./04-sector-extensibility-requirements.md) | متطلبات إضافة قطاع جديد و`Sector Manifest` وعقود التكامل |
| 05 | [05-module-lifecycle-dependencies.md](./05-module-lifecycle-dependencies.md) | دورة حياة القطاع (`9` مراحل) وقواعد الاعتماديات والترقية والتعطيل |
| 06 | [06-dynamic-entities-fields.md](./06-dynamic-entities-fields.md) | تسجيل الكيانات القابلة للتخصيص، الحقول الـ 5، ودورة حياة الحقل |
| 07 | [07-dynamic-forms-layouts.md](./07-dynamic-forms-layouts.md) | منشئ النماذج (`Form Builder`)، الشروط، التخطيط (`RTL/LTR`)، والتحقق |
| 08 | [08-configuration-policy-model.md](./08-configuration-policy-model.md) | نموذج الإعدادات `Typed` والتمييز بين القيود والسياسات والتفضيلات |
| 09 | [09-inheritance-override-rules.md](./09-inheritance-override-rules.md) | قواعد الوراثة، النطاقات، الأولوية، والتجاوزات (`Locked/Default/Bounded/Local`) |
| 10 | [10-workflows-business-rules.md](./10-workflows-business-rules.md) | قوالب إجراءات العمل (`Workflow Templates`) والمكونات المشتركة المحمية |
| 11 | [11-versioning-publishing-governance.md](./11-versioning-publishing-governance.md) | دورة النشر (`Draft → Publish → Rollback`)، `PolicySnapshot`، والأثر الفوري |
| 12 | [12-roles-permissions-matrix.md](./12-roles-permissions-matrix.md) | مصفوفة صلاحيات التخصيص (`RBAC + Scope + Condition`) والتكامل مع `SEC-02` |
| 13 | [13-customization-center-requirements.md](./13-customization-center-requirements.md) | المتطلبات الوظيفية لمركز التخصيص الموحد (`10` أقسام) |
| 14 | [14-cross-sector-responsibility-matrix.md](./14-cross-sector-responsibility-matrix.md) | مصفوفة المسؤوليات العابرة للقطاعات (`SEC-04`, `SEC-05`, `SEC-08`) |
| 15 | [15-functional-nonfunctional-requirements.md](./15-functional-nonfunctional-requirements.md) | السجل الموحد للمتطلبات (`22 FR-11` + `8 NFR-11` + `12 BR-11` + `8 CFG-11`) |
| 16 | [16-acceptance-criteria.md](./16-acceptance-criteria.md) | معايير القبول التفصيلية (`30 AC-11` بصيغة `Given / When / Then`) |
| 17 | [17-priorities-foundation-scope.md](./17-priorities-foundation-scope.md) | الأولويات المقترحة والحد الأدنى اللازم لبدء تطوير `SEC-08` |
| 18 | [18-gaps-unknowns-decisions.md](./18-gaps-unknowns-decisions.md) | سجل الفجوات (`GAP`) والمعلومات المجهولة (`UNK`) والقرارات (`DEC-11`) |
| 19 | [19-executive-findings.md](./19-executive-findings.md) | الخلاصة التنفيذية وتقييم الجاهزية للمرحلة الرابعة (`Phase 04`) |

---

## المراجع المعتمدة في هذه المرحلة
- [SEC-11 Phase 01: تحليل النظام الحالي](../phase-01-current-system/00-README.md)
- [SEC-11 Phase 02: التحليل المرجعي العميق](../phase-02-benchmarking/00-README.md)
- [SEC-04 Blueprint](../../../../system-blueprint/SEC-04-academic-management/00-README.md) | [SEC-05 Blueprint](../../../../system-blueprint/SEC-05-student-affairs/00-README.md) | [SEC-08 Blueprint](../../../../system-blueprint/SEC-08-communication-groups/00-README.md)
