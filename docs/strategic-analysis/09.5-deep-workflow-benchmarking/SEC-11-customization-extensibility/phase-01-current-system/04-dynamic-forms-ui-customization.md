# 04 — تخصيص النماذج والواجهات (`Dynamic Forms & UI Customization`)

> **فصل جوهري:** يجب التمييز بين **تخصيص البيانات (`Data Customization`)** الموجود في الحقول الديناميكية، وبين **تخصيص طريقة العرض والتخطيط (`UI Customization`)** المحدود جداً في النظام الحالي.

| القدرة | الوضع الفعلي (`AS-IS`) | الأدلة والتفاصيل |
| :--- | :---: | :--- |
| **`Form Sections` & `Field Ordering`** | **موجود جزئياً** | حقلا `section` (الافتراضي `"بيانات إضافية"`) و`sortOrder` في `CustomFieldDefinition` (`schema.prisma:854-855`) + `PATCH /custom-fields/reorder` |
| **`Conditional Visibility / Requirements`** | **غير موجود** | لا توجد قواعد شرطية (مثل: إظهار حقل "اسم الكفيل" فقط إذا كان `enrollmentType === 'TRANSFERRED'`) |
| **`Layout Customization` & `Dashboard Widgets`** | **موجود للوحة الإدارة فقط** | `SchoolMembership.dashboardLayout Json?` + `GET/PUT/DELETE /school-admin/dashboard-layout` (`school-admin.controller.ts:82-119`) |
| **`Navigation Customization`** | **غير موجود** | التبويبات والقوائم مكتوبة بشكل ثابت (`Hardcoded`) في `dashboard/page.tsx` و`App.tsx:54` |
| **`User Preferences`** | **جزئي جداً** | الثيم `Light/Dark` في الويب والجوال + `TeacherChatSettings` (بلا واجهة `GAP-026`) |
| **`School-specific Interfaces`** | **محدود** | اسم المدرسة وشعارها (`School.name`, `logoUrl`) وإخفاء التبويبات حسب `SchoolModule` |
| **`RTL` and `LTR`** | **موجود** | `IBM Plex Sans Arabic` ودعم العربية والإنجليزية (`locale` في `Admin Web`) |
