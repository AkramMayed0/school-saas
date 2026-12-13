# 02 — عقد بيان القطاع (`Sector Manifest Technical Design`)

## 1. عقد `TypeScript` المبدئي *(توضيحي للتصميم فقط)*

```typescript
// packages/shared/src/extensibility/sector-manifest.types.ts (Proposed)
export interface SectorManifest {
  // Mandatory Properties
  readonly sectorId: string;                 // e.g. 'SEC-08' or 'SEC-12-LIBRARY' (Unique Namespace)
  readonly version: string;                  // SemVer e.g. '1.0.0'
  readonly dependencies: readonly SectorDependency[];
  readonly capabilities: readonly CapabilityDef[];
  readonly permissions: readonly PermissionDef[]; // Registered Deny-by-default

  // Optional Properties
  readonly configurationDefinitions?: readonly ConfigurationDefinition[];
  readonly customizableEntities?: readonly EntityRegistrationContract[];
  readonly navigationContributions?: readonly NavigationContribution[];
  readonly eventContracts?: {
    readonly publishes?: readonly EventContractDef[];
    readonly subscribes?: readonly string[];
  };
  readonly requiredSharedServices?: readonly ('AUDIT' | 'NOTIFICATIONS' | 'FILES' | 'APPROVALS')[];
  readonly compatibilityRequirements?: {
    readonly minCoreVersion: string;
    readonly maxCoreVersion?: string;
  };
}
```

---

## 2. آليات التحقق ومقارنة طرق التسجيل الثلاث

- **قواعد التحقق (`Bootstrap & CI Validation`):**
  1. **`Namespacing & Stable IDs`:** تبدأ الصلاحيات والإعدادات والكيانات بـ `<sectorPrefix>.` (مثل `library.book.create`) لمنع التصادم.
  2. **`Duplicate Detection`:** رفض الإقلاع (`Bootstrap`) وفشل `CI` عند تكرار `sectorId` أو `permissionKey` أو `configKey`.
  3. **`Dependency Graph & Cycle Detection`:** بناء `DAG` وفحص الاعتماديات المفقودة والدائرية وتوافق `SemVer` قبل تهيئة التطبيق.

| الآلية | الوصف | المزايا | العيوب | الملاءمة لـ `NestJS + TS + Prisma` |
| :--- | :--- | :--- | :--- | :--- |
| **`A`: `Explicit Central Registration`** | مصفوفة `SECTOR_MANIFESTS` في ملف تجميعي واحد تستورد `manifest` كل قطاع | **أبسط آلية**، أمان أنواع عالٍ وقت الترجمة (`Compile-time Type Safety`)، صفر سحر وقت التشغيل، سريعة في `CI` | سطر استيراد واحد عند إضافة قطاع | **المرشح الأنسب (`Proposed`)** |
| **`B`: `Build-time Manifest Aggregation`** | سكربت توليد يمسح المجلدات قبل البناء | يلغي سطر الاستيراد المركزي | يعقد خط البناء وقد يربك `IDE/TS` | خيار مستقبلي عند توسع عدد القطاعات *(لا يُشترط حد عددي معين للتحول)* |
| **`C`: `Runtime Discovery`** | مسح الملفات أو قاعدة البيانات عند التشغيل | ديناميكي | يعقّد `DI` في `NestJS`؛ **ولا يمكن تحميل كود جديد من DB** | **غير مناسب** لـ `Compile-time Monolith` |
