# 12 — تجربة إدارة التخصيص (`Customization Administration UX`)

## التمييز بين واجهات الأطراف الثلاثة (دون تحويل النظام لمنصة برمجة معقدة)

| الواجهة / الميزة | مدير المنصة (`Super Admin`) | مدير المدرسة (`School Admin`) | المطور (`Developer`) |
| :--- | :--- | :--- | :--- |
| **`Module Management`** | تفعيل/تعطيل `SchoolModule` وحدود الاشتراك | تفعيل/إخفاء المزايا الفرعية المسموحة | تعريف `Module Manifest` |
| **`Unified Customization Center`** | قفل السياسات العليا (`Locked / Bounded`) | **تعديل سياسات المدرسة من مكان واحد** (القبول، الدرجات، التواصل، الحقول) + قوالب جاهزة | تسجيل `CFG` في السجل |
| **`Field Manager` & `Form Builder`** | — | إضافة حقول مخصصة (`CustomFieldDefinition`) + ترتيب الأقسام + شروط إظهار بسيطة (`Level 2`) | توسيع `CustomFieldEntity` |
| **`Policy Editor`, `Preview` & `Rollback`** | — | تعديل مع **معاينة أثر التغيير** + تاريخ النسخ والتراجع (`History & Rollback`) | `PolicyVersion` API |
| **`Role Editor` & `Dashboard Builder`** | — | شجرة الصلاحيات (`RolesTreePanel`) + تخصيص لوحة التحكم (`dashboardLayout`) | `Permission Registry` |
| **مؤجل لتجنب التعقيد (`Overengineering`)** | — | **`Workflow Designer` رسومي عام** + **`Report Builder` SQL معقد** | — |
