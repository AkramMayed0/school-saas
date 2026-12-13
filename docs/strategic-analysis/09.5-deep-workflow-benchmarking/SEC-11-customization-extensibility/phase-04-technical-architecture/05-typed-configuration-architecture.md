# 05 — معمارية الإعدادات المهيكلة (`Typed Configuration Architecture`)

## 1. العقود الأساسية (`@school-saas/shared`) *(توضيحية)*

```typescript
export type ConfigScope = 'PLATFORM' | 'SCHOOL' | 'SECTOR' | 'ENTITY' | 'GROUP' | 'USER';
export type OverrideMode = 'LOCKED' | 'DEFAULT' | 'BOUNDED' | 'LOCAL';
export type PolicyCategory = 'CORE_INTEGRITY' | 'SECURITY' | 'OPERATIONAL' | 'FEATURE' | 'USER_PREF';

export interface ConfigurationDefinition<T = unknown> {
  readonly originalId?: string;        // e.g. 'CFG-08-005', 'CFG-04-17'
  readonly key: string;                // e.g. 'sec08.dm.restrictStudentToStudent'
  readonly owningSector: string;
  readonly category: PolicyCategory;
  readonly dataType: 'boolean' | 'number' | 'string' | 'enum' | 'structured';
  readonly allowedScopes: readonly ConfigScope[];
  readonly overrideMode: OverrideMode;
  readonly defaultValue: T;
  readonly bounds?: { min?: number; max?: number; allowedValues?: readonly unknown[] };
  readonly requiresSnapshot: boolean;
  readonly deprecated?: boolean;
}
```

---

## 2. الفصل في التخزين وتطور المخطط (`Schema Evolution`)

| المفهوم | مكان التخزين المقترح | سبب الفصل |
| :--- | :--- | :--- |
| **`Code-defined Metadata`** | الكود (`Sector Manifest` / `Registry`) | يضمن `Type Safety` ولا يتغير عشوائياً بالقاعدة |
| **`Persisted Configuration Values`** | صفوف ذرية `(scopeType, scopeId, configKey, valueJson)` | يتيح الاستعلام والحساب والتجاوز على مستوى المفتاح الفردي (`Per-Setting`) |
| **`Published Policy Versions`** | سجل نسخ غير قابل للتعديل (`PolicyVersion`) | يتيح `Effective Date` و`Rollback` و`PolicySnapshot` |
| **`User Preferences`** | جدول/تخزين خفيف مرتبط بـ `userId` فقط | لا يحتاج `PolicyVersion` ولا موافقات مدرسية |
| **`Feature Enablement`** | `SchoolModule` / أعلام ميزات المدرسة | منفصل عن قيم السياسات التشغيلية |

- **مقارنة التخزين:** يُوصى بنموذج **الصفوف الذرية ذات القيمة الـ `Typed JSON`** (`Atomic Key-Value Rows`؛ وللكائنات المترابطة كفترات الدوام `Structured Objects` يُحفظ الكائن ذرياً في معاملة واحدة تحت مفتاح واحد مع تحقق `Schema`).
- **التعامل مع الحالات الشاذة:** المفاتيح المجهولة (`Unknown Keys`) تُرفض عند الكتابة وتُتجاهل مع تحذير عند القراءة؛ المفاتيح المهملة (`Deprecated`) تُقرأ مع تنبيه ترحيل؛ والقيم المفقودة تُرد إلى `defaultValue` في حال الإعدادات التشغيلية.
