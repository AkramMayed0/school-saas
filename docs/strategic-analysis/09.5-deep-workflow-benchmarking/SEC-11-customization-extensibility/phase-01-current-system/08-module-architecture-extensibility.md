# 08 — بنية الوحدات وقابلية إضافة قطاعات جديدة (`Module Architecture & Extensibility`)

> **تصنيف المعمارية الحالية:** النظام الحالي مبني بنمط **`Modular Monolith` بربط وقت الترجمة (`Compile-time Modules`)**؛ أي أنه لا يدعم `Runtime Plugins` أو `Microservices` ولا يوفر سجلاً ديناميكياً للوحدات (`Dynamic Module Registry`).

## 1. خريطة حدود وحدات `NestJS` والاعتماديات الحالية

```mermaid
flowchart TB
    subgraph Core["النواة المشتركة (apps/api/src/core)"]
        PR["PrismaModule"]
        AU["AuthModule & Guards"]
        AC["AccessScopeModule"]
        AL["AuditLogModule"]
        CF["CustomFieldsModule"]
        CR["CustomRolesModule"]
        SA["SchoolAdminModule"]
        TN["TenantsModule & MinistryModule"]
    end

    subgraph Modules["القطاعات المتخصصة (apps/api/src/modules)"]
        AT["AttendanceModule"]
        CM["CommunicationModule"]
        GR["GroupsModule"]
        HW["HomeworkModule"]
        TR["TransportModule"]
        FN["FinanceModule"]
    end

    Modules -->|استيراد مباشر + Prisma مباشر| Core
    AT -->|"EventEmitter: student.absent"| CM
    TR -. "EventEmitter: bus.trip_event (بلا مستمع)" .-> CM
```
**شرح المخطط:** تستورد الوحدات الست خدمات النواة وتصل مباشرةً إلى جداول `PrismaService` عبر قاعدة البيانات المشتركة (بما في ذلك جداول قطاعات أخرى)، بينما يقتصر التكامل بالأحداث على حدثين فقط (`student.absent` و`bus.trip_event`).

---

## 2. تشخيص قابلية التوسع (`Extensibility Audit`)

| البعد المعماري | الوضع الحالي (`AS-IS`) | التقييم عند إضافة قطاع جديد |
| :--- | :--- | :--- |
| **`Module Enablement` & `Lifecycle`** | `enum ModuleKey` (6 قيم فقط) + `ModuleDefinition` + `SchoolModule` | يتطلب تعديل Prisma Enum وMigration؛ لا توجد خطافات `onEnable / onDisable` للوحدة |
| **تسجيل القوائم (`Navigation`)** | تبويبات ثابتة في `dashboard/page.tsx` و`App.tsx` | يتطلب تعديل كود الويب والجوال يدوياً |
| **تسجيل الصلاحيات والكيانات والإعدادات** | ثابتة في `permissions.ts`, `custom-fields.service.ts`, وأعمدة JSON في `School` | تعديل موزع على `5–7` ملفات في 4 حزم (`prisma, api, shared, admin-web, app`) |
| **الوصول المباشر لـ DB (`Direct DB Access`)** | كل وحدة تقرأ وتكتب في جداول الوحدات الأخرى بحرية عبر `PrismaService` | يرفع خطر كسر العقود (`Tight Coupling`) عند تطور أي قطاع |
| **`Compile-time` vs `Runtime Plugins` vs `Microservices`** | `Compile-time Modular Monolith` | مناسب للمرحلة الحالية، لكنه يحتاج **توحيد عقود التسجيل (Registry Contracts)** قبل نمو المنصة لـ `15+` قطاعاً |
