# 18 — نموذج البيانات وعقود الواجهات (`Data Model & API Contracts`)

> **تنبيه والإحالة المرجعية:** الكيانات أدناه مفاهيمية/منطقية مرشحة وليست تعديلاً على `schema.prisma` ولا جداول إلزامية كلها حالياً، ولا تفرض بناء `Organization Model` شامل قبل التحقق من الحاجة. للتفاصيل المرجعية: [Phase 04 — Data Model](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-11-customization-extensibility/phase-04-technical-architecture/14-conceptual-logical-data-model.md) و[API Contracts](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-11-customization-extensibility/phase-04-technical-architecture/15-api-contracts.md).

## 1. تصنيف المفاهيم الـ `13` والملكية والتمييز بين `Code Registry` و`Persisted Data`

| التصنيف | المفاهيم | القطاع المالك | القيود، العزل، والإصدار |
| :--- | :--- | :--- | :--- |
| **`Code Registry`** *(لا تُخزن كجداول إلزامية)* | `Sector Registry`، `Capability Definition`، `Entity Registration` | `SEC-11` (`Manifest`) | فرادة `sectorId` و`entityKey` وقت البناء والإقلاع |
| **`Authorization Data`** | `Institutional Entitlement`، `Governance Authority` | `SEC-01 / SEC-02` | `Deny-by-default`؛ لا نظام صلاحيات موازٍ |
| **`Persisted Configuration`** | `Module Enablement`، `Configuration Value`، `Policy Version`، `Custom Field Definition`، `Form Definition/Version`، `Workflow Template/Version`، `User Preference` | `SEC-11` | `UQ` على `(schoolId/owningOrgId, key, version)`، عزل تام، دورة `Draft→Effective→Superseded` |
| **`Historical / Domain Data`** | `Policy Snapshot` *(مرجع مصغر بالمعاملة)*، وبيانات الكيانات | القطاع المالك للمعاملة | منع `Cascade Delete`؛ حفظ تاريخي للمعاملات |

---

## 2. عقود `REST APIs` وضوابط التحقق والتزامن
- **المسارات الرئيسية:** `/api/v1/extensibility/sectors`، `/api/v1/schools/:schoolId/modules/:sectorId`، `/api/v1/config/effective`، `/api/v1/config/drafts`، `/api/v1/config/versions/:id/(preview|publish|rollback)`، `/api/v1/custom-fields/*`، `/api/v1/forms/*`، و`/api/v1/me/preferences`.
- **الضوابط الإلزامية (`API Authorization & Concurrency`):**
  1. **التفويض والتحقق:** خط أنابيب التفويض في [15-authorization-security.md](./15-authorization-security.md) + `DTO Validation` (`whitelist: true`) ومنع `Mass Assignment` على مستوى الحقل.
  2. **التزامن والمعاملات:** `Optimistic Locking` (`expectedVersion` ← `409 CONFLICT`)، ومعاملات قاعدة بيانات ذرية (`Atomic Transactions`) عند النشر و`Rollback`.
  3. **أكواد الأخطاء الموحدة (`Error Contracts`):** `CFG_LOCKED_OVERRIDE_FORBIDDEN` (`403`)، `CFG_OUT_OF_BOUNDS` (`400`)، `CFG_VERSION_CONFLICT` (`409`)، `MODULE_DEPENDENCY_MISSING` (`409`)، `FORM_CONDITION_CYCLE` (`422`).
