# 05 — بيان القطاع والتسجيل (`Sector Manifest & Registration`)

## 1. عقد `SectorManifest` الموحد *(مثال TypeScript توضيحي)*

```typescript
export interface SectorManifest {
  readonly sectorId: string;                 // Stable Namespace e.g. 'SEC-12-LIBRARY'
  readonly version: string;                  // SemVer e.g. '1.0.0'
  readonly dependencies: {
    readonly required: readonly { sectorId: string; versionRange: string }[]; // Core hard dependencies (e.g. SEC-01, SEC-02)
    readonly optional?: readonly { sectorId: string; versionRange: string; capability: string; fallbackMode: string }[]; // Includes Version Compatibility
  };
  readonly capabilities: readonly { key: string; allowedOrganizations: readonly ('SCHOOL' | 'MINISTRY' | 'OFFICE')[] }[];
  readonly permissions: readonly { key: string; descriptionAr: string }[]; // Deny-by-default
  readonly configurationDefinitions?: readonly ConfigurationDefinition[];
  readonly customizableEntities?: readonly EntityRegistrationContract[];
  readonly navigationContributions?: readonly NavigationContribution[];
  readonly serviceContracts?: { provides?: readonly string[]; consumes?: readonly string[] };
  readonly eventContracts?: { publishes?: readonly string[]; subscribes?: readonly string[] };
  readonly compatibilityRequirements?: { minCoreVersion: string };
}
```

- **فصل `Required` عن `Optional Dependencies` (`FR-11-24`):** تُرفض المنظومة في `Bootstrap/CI` عند فقدان اعتمادية `required`؛ أما `optional` فتسمح بتشغيل القطاع (مثل `SEC-08`) عند غياب القطاع الاختياري مع تعطيل الميزة المعتمدة عليه فقط (`Graceful Degradation`) دون تعطيل النواة.

---

## 2. آلية التسجيل والتحقق (`Explicit Central Registration`)
- **التسجيل المركزي الصريح (`Explicit Central Registration`):** تُجمع جميع بيانات القطاعات في مصفوفة `SECTOR_MANIFESTS` واحدة داخل النواة؛ وهو الأبسط والأكثر توافقاً مع `NestJS + TypeScript`.
- **التحقق في `Bootstrap` و`CI Validation`:**
  1. فحص فرادة `sectorId` و`Namespacing` لمفاتيح الصلاحيات والإعدادات (منع التصادم).
  2. بناء رسم بياني للاعتماديات (`DAG`) ورفض الإقلاع أو البناء عند وجود اعتمادية مفقودة أو دائرية (`Circular Dependency`).
  3. فحص توافق `SemVer` مع إصدار النواة والقطاعات المعتمد عليها.
