# 08 — مقارنة الحقول والكيانات والنماذج وخيارات التخزين

## 1. مقارنة آليات الحقول والنماذج في المراجع مقابل نظامنا

| الميزة | `Odoo 18` | `Frappe v15` | `Directus v11` | `school-saas (AS-IS)` |
| :--- | :--- | :--- | :--- | :--- |
| **`Metadata Model` & `Custom Fields`** | `ir.model.fields` | `Custom Field` + `Property Setter` | `directus_fields` | `CustomFieldDefinition` (`STUDENT` فقط `GAP-032`) + `SchoolFieldOverride` |
| **`Conditional Visibility / Required`** | تعبيرات Python/Domain في XML (`invisible="..."`) | `depends_on` في `DocType` | شروط على مستوى الواجهة/الحقل | **غير موجود (`GAP-064`)** |
| **`Computed Fields` & `Relationships`** | `@api.depends` + `Many2one/One2many` | Server Scripts / `Link` | علاقات SQL + حقول محسوبة | غير موجود للحقول المخصصة |
| **`Drag & Drop Form Builder` & `Layouts`** | Studio (Enterprise) | Form Builder | Data Studio | `section` + `sortOrder` (`reorder`) فقط |
| **`Field-level Permissions` & `Versioning`** | `groups="..."` على الحقل؛ ترحيل بترقية الوحدة | `permlevel` (0–9) على الحقل | **صلاحيات دقيقة على كل حقل** | `visibility` (`ADMIN_ONLY / STAFF / PARENT_AND_STUDENT`) |

---

## 2. مقارنة خيارات تخزين الحقول المخصصة الخمسة

| خيار التخزين | الأداء والفهرسة (`MySQL 8`) | التقارير وسلامة البيانات | عزل المدارس | الملاءمة لـ `school-saas` |
| :--- | :--- | :--- | :--- | :--- |
| **1. `Typed Relational Columns`** | **عالية الأداء** مع فهرسة SQL قياسية | عالية (أنواع صارمة ومفاتيح أجنبية) | عبر `schoolId` | مثالي للكيانات الأساسية الثابتة (`Core`) |
| **2. `JSON Fields`** *(المستخدم حالياً في `customFields`)* | مناسبة للعرض؛ **محدودة في الفرز/الفلترة** المعقدة بدون فهارس مولّدة (`Generated Columns`) | تتطلب تحققاً صارماً في `Application Layer` (موجود في `CustomFieldsService`) | معزول في صف الكيان | مناسب لحقول المدرسة المحلية ذات العدد المعتدل |
| **3. `EAV` (`Entity-Attribute-Value`)** | **بطيء جداً** في الاستعلامات والتجميع (`Multi-Join Hell`) | صعب التحقق من الأنواع | عبر `schoolId` | **غير موصى به** لبطئه وتعقيده |
| **4. `Metadata-driven Tables` (`ALTER TABLE` حي)** | أداء قراءة عالٍ، **لكن أقفال DDL خطيرة في MySQL متعدد المستأجرين** | خطر تضخم الأعمدة بين المدارس | ضعيف في قاعدة مشتركة | **غير مناسب** لـ SaaS متعدد المدارس |
| **5. `Hybrid Core + JSON Dynamic Fields`** *(الحالي)* | يجمع أداء النواة مع مرونة JSON | متوازن عند تقييد الـ JSON بـ `CustomFieldsService` | عزل على مستوى الصف عبر `schoolId` (مشروط بتوحيد Guards) | **يُوصى بالحفاظ عليه وتوسيعه** بدل استبداله |
