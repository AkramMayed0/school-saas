# 02 — تحليل معمارية الوحدات والتوسع في `Odoo 18`

> **المصدر الموثق (`2026-12-13`):** [Odoo 18 Modules & Manifest](https://www.odoo.com/documentation/18.0/developer/reference/backend/module.html) (`Verified` من الوثائق الرسمية).

## 1. آلية عمل الوحدات (`Compile/Deploy-time Modules` + `Database Registry`)

| البعد المعماري | الآلية الموثقة في `Odoo 18` | الدلالة الهندسية |
| :--- | :--- | :--- |
| **1. `Manifest` & `Discovery`** | ملف `__manifest__.py` يعرف الاسم، الإصدار، الاعتماديات (`depends`)، ملفات البيانات والصلاحيات (`data`)، و`installable/auto_install` | يكتشف النظام الوحدات تلقائياً من مجلد `addons_path` دون تعديل ملف مركزي يدوي |
| **2. `Dependencies` & `Upgrades`** | تحل شجرة `depends` تلقائياً عند التثبيت أو الترقية (`-u module_name`)؛ وتُحفظ حالة الوحدة في جدول `ir.module.module` | فصل التثبيت البرمجي عن التفعيل في قاعدة البيانات |
| **3. `Entities` & `ORM Inheritance`** | النماذج (`models.Model`) تتوسع عبر **`_inherit`** لإضافة حقول أو تعديل دوال لكيان موجود في وحدة أخرى دون تعديل كوده الأصلي! | يسمح لقطاع المكتبة بإضافة حقول أو دوال على `res.partner` أو الطالب بدون تعديل نواة الطلاب |
| **4. `Permissions` & `Navigation`** | تُحمّل الصلاحيات عبر `security/ir.model.access.csv` و`ir.rule`، والقوائم عبر `<menuitem>` في XML داخل مجلد الوحدة نفسها | كل وحدة تسجل صلاحياتها وقوائمها ذاتياً (`Self-contained`) |
| **5. `Extension Hooks` & `Events`** | وراثة الدوال (`super()`) + `Automated Actions`؛ وتُبنى التقارير والواجهات من `ir.ui.view` (XML) القابلة للوراثة (`xpath`) | الواجهات والمنطق قابلان للتمديد دون لمس ملفات النواة |

---

## 2. ما يناسب `school-saas` وما لا يناسبه

- **المناسب لنقله كمبدأ:** فكرة **`Module Manifest` الذاتي** (كل وحدة تعرّف صلاحياتها وقوائمها وإعداداتها في مكانها بدل تعديل `permissions.ts` و`dashboard/page.tsx` يدوياً).
- **غير المناسب للنسخ الحرفي:** وراثة XML للواجهات وتوليد جداول SQL ديناميكياً في وقت التشغيل كما في Python ORM لا تتماشى مع `Prisma` و`TypeScript` الصارم الذي يعتمد `Compile-time Types`.
