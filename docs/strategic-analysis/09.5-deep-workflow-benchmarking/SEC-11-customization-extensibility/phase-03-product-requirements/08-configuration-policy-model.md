# 08 — نموذج الإعدادات والسياسات (`Configuration & Policy Model`)

## 1. تعريف الإعداد بصورة `Typed` (`FR-11-09`)
لمعالجة تبعثر الإعدادات الحالية (`GAP-062`)، يجب أن يُعرّف كل إعداد في سجل موحد (`Typed Configuration Registry`) بالسمات التالية:
- **`originalId`** (للحفاظ على معرفات `CFG-04-*` / `CFG-08-*` / `CFG-11-*`) و**`configKey`** (مفتاح برمجي ذري).
- **`owningSector`**، **`dataType`** (`boolean | number | string | enum | timeRange | structuredObject`)، **`allowedScope`**.
- **`defaultValue`**، **`validationSchema`**، **`overrideMode`** (`Locked | Default | Bounded | Local`).
- **`enforcementPoint`** (نقطة التنفيذ: `Guard / Service / UI`)، **`versioningRequirement`**، **`snapshotRequirement`**، **`securityImpact`**، **`dependencies`**.

---

## 2. التمييز المعماري بين أنواع القواعد والإعدادات الستة (`BR-11-07`)

> **قاعدة أساسية:** لا يُستخدم نموذج وراثة واحد لجميع أنواع الإعدادات؛ بل يحدد تصنيف الإعداد سلوك الوراثة والتطبيق.

| الفئة | الوصف | قابلية التخصيص | آلية التطبيق |
| :--- | :--- | :---: | :--- |
| **1. `Core Integrity Constraints`** | قيود سلامة البيانات (عزل `schoolId`، منع `Cascade Delete` للمعاملات والبيانات التاريخية/التشغيلية مقابل الحذف الآمن للمسودات العابرة فقط) | **مقفلة (`Locked`)** | دائمة في الكود والقاعدة |
| **2. `Security Policies`** | سياسات الأمان والخصوصية (قصر تواصل القُصّر، إخفاء الهواتف) | مقفلة أو مقيدة بحد أقصى آمن | **تطبيق فوري + إبطال Cache** |
| **3. `Operational Policies`** | سياسات التشغيل (نسبة الحجز، ساعات المعلم، أقفال العمليات) | قابلة للتخصيص (`Bounded / Default`) | `PolicyVersion` (+ `PolicySnapshot` فقط للمعاملات التي تتطلب إعادة تفسير تاريخية) |
| **4. `Business Rules`** | قواعد العمل الخاصة بالقطاع (شروط الترحيل، منع التعارض) | تملكها القطاعات؛ بعضها ذو معاملات `CFG` | منطق القطاع المالك |
| **5. `Feature Enablement`** | تفعيل/تعطيل ميزة أو وحدة للمدرسة | تُدار عبر `SchoolModule` أو `Feature Flag` | `ModuleAccessGuard` |
| **6. `User Preferences`** | تفضيلات المستخدم الشخصية (المظهر، كتم إشعار، ترتيب لوحة) | محلية للمستخدم (`Local`) | **مفصولة عن إعدادات المدرسة** ولا تحتاج دورة نشر |
