# 15 — التفويض والأمن وعزل المؤسسات (`Authorization & Security`)

## 1. خط أنابيب التحقق (`7-Step Enforcement Pipeline`) بالتكامل مع `SEC-02`
*(لا تحتاج جميع العمليات الفحوص السبع نفسها؛ بل يُحدد مسار الفحص حسب نوع العملية — مثلاً التفضيلات الشخصية لا تحتاج `Module Enablement`)*:

```mermaid
flowchart LR
    S1["1. Authentication"] --> S2["2. Organization Context"]
    S2 --> S3["3. Institutional Entitlement"]
    S3 --> S4["4. Module & Feature Enablement"]
    S4 --> S5["5. Permission (Deny-by-default)"]
    S5 --> S6["6. Resource Ownership & Sharing Scope"]
    S6 --> S7["7. Conditions & Effective Security Policy"]
```

---

## 2. ضوابط الأمان عبر القنوات والتهديدات (`AC-11-34`, `AC-11-38`, `AC-11-40`)

| المجال / التهديد | الضابط المعماري الموحد |
| :--- | :--- |
| **`Cross-organization & Cross-tenant`** | فرض `Deny-by-default` بين المؤسسات؛ التحقق من `Resource Owning Org` و`Authorized Sharing Scope`؛ لا وصول شاملاً للوزارة |
| **`Field-level`, `Metadata`, `Search & Export`** | **تطبيق الصلاحيات قبل** `Query Execution`, `Search`, `Filtering`, `Sorting`, `Aggregation`, `Pagination Counts`, `Report Generation`, و`Export` (**إخفاء الحقول بعد جلب النتائج لا يكفي لمنع تسريب البيانات** `AC-11-38`) |
| **`Delegation` & `Governance Authority`** | لا يفوض المسؤول صلاحية لا يملكها؛ وسلطة الاطلاع لا تمنح سلطة تغيير السياسات |
| **`Capability Revocation` vs `School Disablement`** | إلغاء قدرة وزارة يسحب استحقاقها فقط دون تعطيل قطاع المدرسة (`AC-11-33`)؛ ويبقى `Historical Access` محصوراً بالمخولين |
| **`Mass Assignment`, `Audit Redaction`, `Stale Cache`** | منع `Mass Assignment` يتجاوز `DTO whitelist: true` إلى **رفض الحقول الصحيحة شكلياً التي لا يملك المستخدم صلاحية تعديلها** (مثل `overrideMode` أو حقول `Locked`) + حجب الأسرار في `AuditLog` + فحص `AuthorizationVersion` مقابل مصدر موثوق (`Fail-closed`) |
| **التطبيق على القنوات الخمس** | يطبق في `REST` (`Guards`)، `WebSocket` (إعادة تحقق عند الأحداث)، `Background Jobs` (فحص وقت التنفيذ)، `Notifications`، و`Exports` (`AC-11-40`) |
