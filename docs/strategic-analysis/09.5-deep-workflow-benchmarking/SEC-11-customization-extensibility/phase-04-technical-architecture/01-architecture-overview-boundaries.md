# 01 — النظرة العامة والحدود المعمارية (`Architecture Overview & Boundaries`)

## 1. الحدود المعمارية واتجاه الاعتماديات (`Dependency Direction`)

```mermaid
flowchart TB
    OS["Operational Sectors (SEC-04, SEC-05, SEC-07, SEC-08, Future...)"]
    SEC11["SEC-11: Customization & Extensibility Core"]
    SEC01["SEC-01: Platform & School Management"]
    SEC02["SEC-02: Identity, Auth, RBAC & Audit"]
    SEC03["SEC-03: Ministry Governance (Future / Unverified)"]
    INFRA["Shared Infrastructure (Prisma/MySQL, Cache, Event Bus, Storage)"]

    OS -->|يعلن Manifest ويستهلك عقود| SEC11
    OS -->|يستهلك Guards وAudit| SEC02
    OS -->|يرتبط بالمستأجر| SEC01
    SEC11 -->|يسجل الصلاحيات ويدقق| SEC02
    SEC11 -->|يتحقق من المدرسة والاشتراك| SEC01
    SEC11 -.->|استعداد هيكلي مستقبلي| SEC03
    OS --> INFRA
    SEC11 --> INFRA
    SEC01 --> INFRA
    SEC02 --> INFRA
```

**شرح المخطط:** تتدفق الاعتماديات من **القطاعات التشغيلية (`Operational Sectors`)** إلى الأسفل نحو **نواة التخصيص (`SEC-11`)** و**الأمن (`SEC-02`)** و**المنصة (`SEC-01`)**؛ ويُمنع اعتماد `SEC-11` أو `SEC-02` على أي قطاع تشغيلي لمنع **`Circular Dependencies`** (`FR-11-03`).

---

## 2. ملكية الخدمات والبيانات والفصل المفاهيمي

| المكون / الطبقة | المسؤولية والملكية | ما لا يملكه (حدود صارمة) |
| :--- | :--- | :--- |
| **`SEC-01` (`Platform & Schools`)** | بيانات `School`، الاشتراكات، حصص التخزين، تفعيل المستأجر | منطق الحقول الديناميكية أو حساب أولويات السياسات |
| **`SEC-02` (`Identity & Auth`)** | المصادقة، `Guards`، `CustomRole`، `AccessScopeService`، `AuditLog` | تعريفات إعدادات القطاعات أو نماذجها |
| **`SEC-03` (`Ministry Governance`)** | *مستقبلي (`UNK-41`)*: سياسات الوزارة/المكاتب | صلاحيات تشغيلية غير معتمدة حالياً |
| **`SEC-11` (`Customization Core`)** | **`Customization Services`:** سجل القطاعات، `Typed Config`، `PolicyVersion`، `CustomFields`، `FormBuilder`، `Workflow Templates` | **لا يملك كل خدمة مشتركة** (مثل الإشعارات أو رفع الملفات) ولا منطق القبول/المالية/التواصل |
| **`Operational Sectors`** | **`Domain & Application Services` + `Sector-specific Business Logic`** | الوصول المباشر لجداول قطاع آخر في Prisma (`BR-11-02`) |
| **`Shared Infrastructure`** | `PrismaService`، `Cache`، `EventBus/Outbox`، `Storage`، `Redaction` | قواعد عمل خاصة بالمدارس |
| **`Shared Contracts`** | حزمة `@school-saas/shared`: `SectorManifest`، `Sync Interfaces`، `Event Payloads`، `Condition AST` | منطق تنفيذي مرتبط بقاعدة البيانات |
