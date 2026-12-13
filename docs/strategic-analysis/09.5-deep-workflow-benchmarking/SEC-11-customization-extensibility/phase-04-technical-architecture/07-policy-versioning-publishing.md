# 07 — إصدار السياسات والنشر (`Policy Versioning & Publishing`)

## 1. دورة حياة النسخة والنشر الذري

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Validated: Schema & Dependency Check
    Validated --> Published: Atomic Publish (+ Optimistic Lock v)
    Published --> Effective: EffectiveDate Reached
    Effective --> Superseded: Newer Version Effective
    Published --> Superseded: Rollback (Creates New Version)
```

- **نسخ غير قابلة للتعديل (`Immutable Published Versions`):** بمجرد انتقال النسخة إلى `Published` لا يُسمح بتعديلها؛ وأي تعديل أو `Rollback` يُنشئ **نسخة جديدة** بترقيم متزايد (`versionNumber + 1`).
- **`Optimistic Concurrency Control`:** يحمل طلب النشر `expectedVersion`؛ وإذا سبقه مستخدم آخر للنشر يُرفض الطلب بـ `409 Conflict`.
- **`Atomic Publishing` & `Impact Preview`:** يتم التحقق (`Change Diff` + `Impact Preview` مثل عدد المعاملات أو الفواتير المتأثرة) قبل النشر. إذا كان النشر فورياً تُبدَّل الحالة (`Effective` + `Superseded` للنسخة السابقة) داخل معاملة واحدة؛ **أما عند النشر المجدول بتاريخ مستقبلي (`effectiveDate > now`) فتبقى النسخة الحالية `Effective` ولا تُلغى حتى يحين تاريخ سريان النسخة الجديدة**.

---

## 2. آلية `PolicySnapshot` المصغرة والمعاملات الجارية

> **قاعدة تصميمية:** **لا تُخزن جميع إعدادات المدرسة داخل كل معاملة**؛ بل يُخزن **`PolicySnapshot` مصغر** يحوي فقط المفاتيح المؤثرة في تلك المعاملة أو مرجع `policyVersionId` اللازم لإعادة تفسيرها تاريخياً.

| الفئة | آلية التطبيق | المعاملات الجارية عند التغيير |
| :--- | :--- | :--- |
| **1. `Security Policy`** | **تطبيق فوري + إبطال Cache** | يسري المنع فوراً حتى على الجلسات المفتوحة |
| **2. `Transactional Policy`** | حفظ `PolicySnapshot` مصغر عند إنشاء المعاملة | تستكمل المعاملة الجارية على لقطتها (`Snapshot`) دون أثر رجعي |
| **3. `Operational Config`** | سريان عبر `Effective Date` (أو مجدول) | المعاملات الجديدة تأخذ النسخة السارية |
| **4. `User Preferences`** | تحديث مباشر بلا دورة نشر | ينعكس فوراً للمستخدم |
| **5. `Core Integrity`** | قواعد ثابتة بالكود والقاعدة | غير قابلة للتجاوز |
