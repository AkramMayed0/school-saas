# 03 — تحليل معمارية الوحدات والتخصيص في `Frappe v15 / ERPNext`

> **المصدر الموثق (`2026-12-13`):** [Frappe v15 Documentation](https://frappeframework.com/docs/v15/user/en/basics/apps) (`Verified`).

## 1. آلية عمل التطبيقات و`DocType` و`hooks.py`

| البعد المعماري | الآلية الموثقة في `Frappe v15` | الدلالة الهندسية |
| :--- | :--- | :--- |
| **1. `DocType` (الكيان الموحد)** | كل كيان هو `DocType` مخزن كـ JSON في الكود + سجل في DB؛ يحدد الحقول، الصلاحيات (`DocPerm`)، وقواعد التحقق والواجهة معاً | توحيد تعريف الجدول والـ API والـ Form في عقد واحد |
| **2. `hooks.py` (سجل الربط والامتداد)** | ملف مركزي لكل تطبيق يسجل: `doc_events` (أحداث قبل/بعد الحفظ)، `scheduler_events`، `fixtures`، `permission_query_conditions`، و`has_permission` | يسمح لتطبيق جديد بالاستماع لأحداث تطبيق آخر دون تعديل كوده! |
| **3. `Custom Field` & `Property Setter`** | تعديل الكيانات القياسية دون لمس الكود الأصلي: `Custom Field` يضيف حقلاً، و`Property Setter` يعدل خصائص حقل موجود (`reqd`, `hidden`, `label`) | يطابق فكرة `CustomFieldDefinition` + `SchoolFieldOverride` في نظامنا مع تفوقه في دعم التصدير عبر `Fixtures` |
| **4. `Permissions` & `Migrations`** | `Role Permission Manager` (مخزن في `Custom DocPerm`) + شروط استعلام SQL بالخادم؛ وترحيل تلقائي عبر `bench migrate` | ينفصل `Custom DocPerm` عن `Fixtures` في v15 لتجنب مسح صلاحيات الإنتاج |

---

## 2. ما يناسب `school-saas` وما لا يناسبه

- **المناسب لنقله كمبدأ:** (1) نمط **`hooks` / `Event Contracts`** لتفاعل القطاعات دون استيراد مباشر لجداولها، (2) توسيع `SchoolFieldOverride` ليشبه `Property Setter` على جميع الكيانات، (3) فصل `Custom DocPerm` عن ملفات التثبيت البرمجية.
- **غير المناسب للنسخ الحرفي:** تعديل هيكل جداول MySQL (`ALTER TABLE`) تلقائياً من واجهة المستخدم كما يفعل `Frappe DocType`؛ إذ يظل `Prisma` أنسب للتحكم الصارم بالـ Migrations والبيانات التعليمية.
