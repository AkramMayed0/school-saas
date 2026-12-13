# 04 — معمارية توسع المنصة (`Platform Extensibility Architecture`)

## 1. المكونات التسعة للنواة المقترحة (`Proposed — غير معتمد نهائياً`)

```mermaid
flowchart TB
    OS["Operational Sectors (SEC-04, SEC-05, SEC-08, Future...)"]
    REG["Explicit Central Registration (SECTOR_MANIFESTS)"]
    SR["Sector Registry & DAG Validator"]
    ER["Entity Registry"]
    SCS["Shared Customization Services (Config, Fields, Forms, Workflows)"]
    SDK["Developer SDK & Scaffolding (packages/shared + core/extensibility)"]
    SEC01["SEC-01 (School/Tenant)"]
    SEC02["SEC-02 (RBAC/Audit)"]

    OS -->|يعلن Manifest| REG
    REG --> SR
    REG --> ER
    OS -->|يستهلك عقود| SDK
    OS -->|يستهلك خدمات| SCS
    SR -->|يسجل صلاحيات| SEC02
    SCS -->|يتحقق من العزل| SEC01
```

**توضيح جوهري:** **`Sector Registry` و`Entity Registry` ليسا محرك `Plugins` ديناميكياً** يحمّل شيفرة برمجية من قاعدة البيانات وقت التشغيل؛ بل هما آليتا تسجيل وتنظيم وقت الترجمة والإقلاع (`Compile-time Modular Monolith`) للحفاظ على أمان الأنواع والاستقرار.

---

## 2. قواعد الاعتماديات والملكية
- **اتجاه الاعتماديات:** تتجه من `Operational Sectors` إلى `SEC-11` و`SEC-02` و`SEC-01`؛ ويُمنع اعتماد النواة على أي قطاع تشغيلي (**منع الاعتماديات الدائرية**).
- **`Shared Contracts`:** تعيش في `@school-saas/shared` وتشمل `SectorManifest`، عقود الخدمات المتزامنة، وعقود الأحداث.
## 3. استقلال التواصل (`SEC-08`) وحدود الفصل المستقبلي (`Future Deployment Separation`)
- **استقلال `SEC-08`:** يميز التصميم بين `Institutional Communication` و`Internal School Communication` و`Shared Communication Engine`. يمكن تشغيل التواصل الأساسي بالحد الأدنى من بيانات الهوية والمؤسسات والعضويات **دون تفعيل المالية (`SEC-07`) أو بقية قطاعات ERP**؛ بينما تعتمد الميزات الإضافية (مثل الإنشاء التلقائي لمجموعات الفصول) على `Optional Integrations` مع `SEC-04/05` أو عقود بديلة.
- **الحفاظ على `Modular Monolith` مع خفض تكلفة الفصل المستقبلي:**
  تُصمم الحدود عبر `Clear Data Ownership`، `Explicit Service Contracts`، `Versioned Event Contracts`، `Independent Domain Logic`، `Controlled Cross-sector Dependencies`، `Migration & Data Portability`، و`Organization-aware Authorization` — **دون بدء `Microservices` أو فصل قواعد البيانات حالياً، ودون الادعاء بأن فصل النشر مستقبلاً لن يحتاج تعديلات هندسية**.
