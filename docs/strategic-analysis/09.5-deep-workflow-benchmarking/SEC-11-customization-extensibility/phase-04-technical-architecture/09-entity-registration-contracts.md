# 09 — عقود تسجيل الكيانات (`Entity Registration Contracts`)

## 1. عقد تسجيل الكيان (`EntityRegistrationContract`) *(توضيحي)*

```typescript
export interface EntityRegistrationContract {
  readonly entityKey: string;         // e.g. 'STUDENT', 'STAFF', 'PARENT', 'CLASSROOM'
  readonly owningSector: string;      // e.g. 'SEC-05'
  readonly storageAdapter: 'HYBRID_JSON_COLUMN';
  readonly validationAdapter: string; // Bean/Service token for custom field validation
  readonly authorizationAdapter: string;
  readonly queryCapabilities: { filterable: boolean; sortable: boolean; searchableFieldsLimit: number };
  readonly importExportCapabilities: { supportsImport: boolean; supportsExport: boolean };
  readonly reportingCapabilities: { exposesToReports: boolean };
  readonly lifecycleHooks?: { beforeSave?: string; afterArchive?: string };
}
```

---

## 2. مقارنة بدائل تسجيل الكيانات الأربعة (تجنب تعديل `Enum` مركزي دائماً)

| البديل | الآلية | التوافق مع `Prisma` | التوسع لقطاعات جديدة | التقييم المبدئي |
| :--- | :--- | :---: | :---: | :--- |
| **1. `Existing Enum-based`** | `enum CustomFieldEntity` في `schema.prisma` | عالٍ | يتطلب `Migration` لكل كيان جديد | الحالي (`AS-IS`) |
| **2. `Typed String Keys`** | `VARCHAR(64)` في DB + `Union/Registry` في TS | عالٍ | ممتاز (بلا تعديل DB للكيان) | مرن لكن يعتمد على التطبيق |
| **3. `Persisted Entity Metadata`** | جدول `RegisteredEntity` بالقاعدة | متوسط | مرن لكنه يضاعف `Joins` | تعقيد زائد حالياً |
| **4. `Hybrid Registration`** | `VARCHAR(64)` في DB + **`EntityRegistry` في الكود** (يُملأ من `SectorManifest`) | **عالٍ جداً** | **لا يحتاج تعديل `Enum` مركزي** مع `Type Safety` في TS | **المرشح الأنسب (`Proposed`)** |
