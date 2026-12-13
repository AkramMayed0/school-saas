# 07 — دراسة عملية لإضافة قطاع `Library Management` (`Odoo` & `Frappe` vs `school-saas`)

> **توضيح:** أمثلة الكود أدناه للشرح الهندسي فقط استناداً إلى الوثائق الرسمية المعلنة؛ **لا يتم تنفيذ الوحدة أو تثبيت الأنظمة**.

## 1. خطوات المطور لإضافة وحدة `Library Management` عبر المنصات الثلاث

| الخطوة | في `Odoo 18` | في `Frappe v15` | في `school-saas` الحالي (`AS-IS`) |
| :--- | :--- | :--- | :--- |
| **1. الهيكل والـ `Manifest`** | مجلد `school_library/` + `__manifest__.py` (`depends: ['openeducat_core', 'account']`) | `bench new-app library` + `hooks.py` | مجلد في `apps/api/src/modules/library/` + **تعديل `AppModule` و`enum ModuleKey` يدوياً** |
| **2. الكيانات والربط بالطلاب** | `library_book.py` + وراثة `op.student` بـ `_inherit` لإضافة `loan_ids` | `DocType` JSON (`Book`, `Loan` مع حقل `Link` إلى `Student`) | إضافة جداول في `schema.prisma` + `Migration` + تعديل `School` |
| **3. الحقول والنماذج** | XML views (`<list>`, `<form>`) داخل الوحدة نفسها | تُولد الواجهة تلقائياً من تعريف `DocType` JSON | كتابة DTOs + React Components + Mobile Screens يدوياً |
| **4. الصلاحيات** | `security/ir.model.access.csv` داخل الوحدة نفسها | `DocPerm` داخل `DocType` + `hooks.py` | **تعديل `packages/shared/src/permissions.ts` يدوياً + إعادة بناء الحزمة** |
| **5. القوائم والواجهات** | `<menuitem>` في XML داخل الوحدة | `Workspace` JSON داخل التطبيق | **تعديل `dashboard/page.tsx` و`App.tsx` يدوياً** |
| **6. السياسات والإعدادات** | `res.config.settings` عبر `_inherit` | `Library Settings` (`Single DocType`) | إضافة عمود JSON جديد في `School` أو مسار في `SchoolAdmin` |
| **7. ربط المالية والإشعارات** | استدعاء `account.move` أو `mail.thread` عبر الاعتماديات | `doc_events` في `hooks.py` | وصول مباشر لجداول `FeeInvoice` في Prisma + `EventEmitter2` |
| **8. التفعيل والترحيل** | `Install/Upgrade` للوحدة عبر قاعدة البيانات | `bench install-app` + `bench migrate` | `SchoolModule` في DB بعد نشر الكود (`Compile-time`) |
| **9. الاختبارات (`Testing`)** | اختبارات Python `TransactionCase` داخل مجلد `tests/` للوحدة | اختبارات `FrappeTestCase` داخل التطبيق | اختبارات `Jest / E2E` مجمعة أو داخل `apps/api/test/` |
| **10. الترقية (`Upgrade`)** | تشغيل `-u school_library` لتحديث المخطط والبيانات الوصفية | `bench migrate` لتشغيل `patches.txt` ومزامنة `DocType` | نشر إصدار جديد + `prisma migrate deploy` على مستوى المنصة |
| **11. التعطيل وحفظ البيانات** | `Uninstall` يحذف بيانات/نماذج الوحدة ما لم تُؤرشف مسبقاً | إزالة من `Workspace` أو تعطيل الدور مع بقاء الجداول | تعطيل `SchoolModule` يمنع الوصول عبر `ModuleAccessGuard` مع **بقاء البيانات في DB** |
| **12. التوافق (`Compatibility`)** | يعتمد على `version` وسلسلة `depends` في `__manifest__.py` | `required_apps` وإصدار `Frappe` في `hooks.py` | لا يوجد فحص توافق آلي بين القطاعات حالياً (`GAP-063`) |

---

## 2. مثال توضيحي من وثائق `Odoo 18` و`Frappe v15` (للشرح فقط)

```python
# Odoo 18: __manifest__.py (Self-contained registration)
{
    'name': 'School Library',
    'depends': ['base', 'school_core'],
    'data': ['security/ir.model.access.csv', 'views/library_views.xml'],
}
```
```python
# Frappe v15: hooks.py (Decoupled event & permission hooks)
doc_events = {
    "Student": {"on_trash": "library.events.prevent_delete_with_active_loans"}
}
```

## 3. ما يناسب `NestJS + Prisma + Next.js + Expo` وما لا يناسبها
- **يناسبنا نقله (`Inferred / Proposed`):**
  1. فكرة **`Sector Manifest` برمجي** داخل `NestJS` و`@school-saas/shared` بحيث تعرّف الوحدة الجديدة صلاحياتها وقوائمها وإعداداتها وكياناتها القابلة للتخصيص في ملف سجل واحد (`Registry`) بدل تعديل `5–7` ملفات متفرقة.
  2. **التمييز الصريح في التكامل بين القطاعات:**
     - **`Synchronous Service Contracts`:** للتحققات الفورية أو القراءة المتسقة عبر واجهات برمجية مكتوبة (`Typed Interfaces` مثل التحقق من أهلية الطالب أو حالته قبل الإعارة).
     - **`Asynchronous Events`:** لإشعار القطاعات الأخرى بالوقائع المكتملة دون اقتران مباشر (`Event Contracts` مثل `student.withdrawn` أو `invoice.paid`)، بدلاً من الوصول المباشر لجداول القطاعات الأخرى في Prisma.
- **لا يناسبنا نقله:** توليد الجداول في وقت التشغيل أو حقن XML للواجهات؛ لأن قوة `TypeScript + Prisma + React/Expo` تكمن في **أمان الأنواع (`Type Safety`)** وواجهات المستخدم المصممة بعناية (`UX-C`).
