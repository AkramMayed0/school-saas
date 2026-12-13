# 05 — مقارنة المنصات المؤسسية (`Salesforce`, `Dataverse`, `ServiceNow`)

> **تنبيه منهجي:** الأنظمة الثلاثة مغلقة المصدر؛ يقتصر التحليل على الوثائق العامة المعلنة (**`Verified` من الوثائق العامة، مع عدم افتراض أي تفاصيل داخلية غير منشورة**).  
> **المصادر (`2026-12-13`):** [Salesforce Metadata API](https://developer.salesforce.com/docs/atlas.en-us.api_meta.meta/api_meta/meta_intro.htm) | [Microsoft Dataverse](https://learn.microsoft.com/en-us/power-apps/developer/dataverse/) | [ServiceNow Docs](https://docs.servicenow.com/)

| البعد المعماري | `Salesforce Platform` | `Microsoft Dataverse` | `ServiceNow Scoped Apps` | الدروس لـ `school-saas` |
| :--- | :--- | :--- | :--- | :--- |
| **تغليف الوحدة/التطبيق** | `Managed / Unlocked Packages` (`package.xml`) | `Managed / Unmanaged Solutions` | **`Scoped Applications`** بنطاق اسمي (`Namespace`) معزول | فصل `Managed` (قواعد نواة/وزارة مقفلة) عن `Unmanaged` (تخصيص المدرسة) |
| **عزل المكونات** | عزل بالـ `Org` ومساحة الاسم | طبقات حلول (`Solution Layers`) بأولوية وراثة | **منع التعديل المباشر على `Global Scope` إلا عبر تصاريح وصول صريحة (`Cross-Scope Access`)** | **مهم جداً لـ `GAP-063`:** منع وصول وحدة لجداول وحدة أخرى مباشرة (`Direct DB Access`) وفرض عقود صريحة |
| **الامتداد البرمجي** | `Triggers`, `Apex`, `Flow` | `.NET Plugins`, `Webhooks`, `Power Automate` | `Business Rules`, `ACLs`, `Flow Designer` | اعتماد عقود أحداث (`Event Hooks`) واضحة دون فتح المجال لكود عشوائي من المستخدمين |
