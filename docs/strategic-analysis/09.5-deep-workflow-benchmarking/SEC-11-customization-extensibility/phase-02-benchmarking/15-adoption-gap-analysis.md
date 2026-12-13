# 15 — تحليل فجوات التبني وما يناسب `school-saas` (`Adoption Gap Analysis`)

| المفهوم المرجعي | المصدر | الملاءمة لـ `school-saas` | القرار التوجيهي (`Adopt / Adapt / Defer`) |
| :--- | :--- | :--- | :---: |
| **`Sector / Module Manifest` + `Typed Registries`** | `Odoo` / `Frappe` | تسجيل الصلاحيات والإعدادات والقوائم في عقد واحد عند الترجمة | **`Adapt` (أولوية عالية)** |
| **`Event Contracts` بدل `Direct DB Access`** | `Frappe hooks` / `ServiceNow` | منع قراءة/كتابة الجداول المباشرة بين القطاعات | **`Adopt` (أولوية عالية)** |
| **`Per-Setting Inheritance` + `PolicyVersion / Snapshot`** | `Salesforce` / `Dataverse` | وراثة بمستوى المفتاح + حفظ لقطة للمعاملات المالية/الامتحانية | **`Adopt` (أولوية عالية)** |
| **`Hybrid Core + JSON CustomFields` لكل الكيانات** | `Frappe Custom Field` / الحالي | توسيع `CustomFieldsService` لـ `STAFF, PARENT, CLASSROOM, BUS, INVOICE` | **`Adopt` (أولوية متوسطة–عالية)** |
| **`Conditional Visibility` البسيطة (`JSON Rules`)** | `Frappe depends_on` | شروط إظهار/إلزام آمنة بلا `Arbitrary JS` | **`Adapt` (في `Phase 2`)** |
| **`Configurable Workflow Templates`** | `Dataverse` / `SEC-05` | قوالب إجراءات محددة بدل محرك عام | **`Adopt` (تجنب المحرك العام)** |
| **`Runtime Plugins` / `Live ALTER TABLE` / `Generic Workflow Builder`** | `Odoo XML` / `Frappe DocType` | تعقيد `Overengineering` لا يناسب `Prisma + TypeScript` وفريقاً صغيراً | **`Defer / Reject`** |
