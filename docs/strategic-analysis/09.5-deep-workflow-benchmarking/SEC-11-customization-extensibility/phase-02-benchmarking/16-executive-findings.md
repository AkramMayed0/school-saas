# 16 — الخلاصة التنفيذية للتحليل المرجعي (`Executive Findings`)

## 1. الخلاصة الهندسية للمرحلة الثانية

أثبتت دراسة `Odoo 18` و`Frappe v15` و`Directus v11` والمنصات المؤسسية والتعليمية أن **قابلية التوسع في `school-saas` لا تتطلب بناء `Runtime Plugin Engine` ولا `Generic Workflow Engine` ولا استبدال `Hybrid Core + JSON Custom Fields`**؛ بل تتحقق عبر **البديل `B` (`Modular Monolith + Typed Registries + Shared Customization Services`)** الذي يستلهم:
1. **`Sector Manifest` ذاتي التسجيل** (يجمع الصلاحيات والإعدادات والقوائم والكيانات القابلة للتخصيص).
2. **`Typed Configuration Registry` + `PolicyVersion / PolicySnapshot`** بدلاً من أعمدة JSON المبعثرة.
3. **عقود أحداث ومنع الوصول المباشر بين جداول القطاعات (`Cross-Scope Isolation`)**.
4. **مبدأ `Deny-by-default`** عند تسجيل صلاحيات أي قطاع جديد للمدارس القائمة.

---

## 2. القرارات المطلوب مراجعتها قبل الانتقال إلى `Phase 03` (تصميم متطلبات `SEC-11`)

1. الموافقة المبدئية على التوجه نحو **البديل `B` (`Typed Registries` في `Compile-time Modular Monolith`)** وتأجيل `Runtime Plugins` و`Generic Workflow Engine`.
2. تحديد أولوية توسيع `CustomFieldsService` للكيانات الخمسة المتبقية (`STAFF, PARENT, CLASSROOM, BUS, INVOICE` — `UNK-28`).
3. حسم حدود الوراثة الهرمية (هل تشمل الوزارة/المكاتب لاحقاً أم تقتصر على المنصة والمدرسة حالياً — `UNK-41`).
