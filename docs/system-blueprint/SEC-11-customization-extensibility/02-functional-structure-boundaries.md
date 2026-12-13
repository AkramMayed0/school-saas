# 02 — الهيكل الوظيفي وحدود الملكية (`Functional Structure & Boundaries`)

## 1. القدرات التسع لقطاع `SEC-11`

```mermaid
flowchart TD
    S11["SEC-11: Customization, Policy Management & Extensibility"]
    S11 --> C1["1. Module & Sector Management"]
    S11 --> C2["2. Entity & Field Customization"]
    S11 --> C3["3. Dynamic Forms & Layouts"]
    S11 --> C4["4. Policy & Configuration Management"]
    S11 --> C5["5. Business Rules & Workflow Templates"]
    S11 --> C6["6. Customization Governance & Versioning"]
    S11 --> C7["7. UI & Dashboard Customization"]
    S11 --> C8["8. Templates & Reporting Customization"]
    S11 --> C9["9. Developer Extensibility"]
```

| القدرة | الوظائف والعمليات الرئيسية | المدخلات | المخرجات |
| :--- | :--- | :--- | :--- |
| **1. `Module & Sector Management`** | تسجيل `Manifest`، فحص `DAG`، تفعيل/تعطيل المدرسة | تعريفات القطاعات، طلب تفعيل | حالة الوحدة (`SchoolModule`)، تنقل مصفّى |
| **2. `Entity & Field Customization`** | تسجيل الكيانات، إدارة الحقول وأرشفتها | `EntityContract`، تعريف حقل | `CustomFieldDefinition`، تحقق وتصدير |
| **3. `Dynamic Forms & Layouts`** | تصميم `Create/Edit/View`، الشروط، المعاينة | تخطيط النموذج، `Condition AST` | `FormVersion` منشور ومُحقق بالخادم |
| **4. `Policy & Configuration`** | سجل `Typed`، حساب `Effective Config` | تعريف الإعداد، قيم النطاقات | قيمة فعالة + مصدرها (`Locked/Inherited/Local`) |
| **5. `Workflow Templates`** | قوالب الموافقات فوق `State Machine` محمي | قالب القطاع، خطوات الاعتماد | `WorkflowVersion` + `TransitionHistory` |
| **6. `Governance & Versioning`** | المسودات، المعاينة، النشر، `Rollback` | مسودة تعديل، رقم نسخة | `PolicyVersion`، `PolicySnapshot`، `AuditLog` |
| **7. `UI & Dashboard`** | ودجات المدرسة، التفضيلات الشخصية، القوائم | مساهمات القوائم، تخطيط | تخطيط دور المدرسة / تفضيل المستخدم |
| **8. `Templates & Reports`** | قوالب المستندات، أعمدة وفلاتر التقارير | حقول مصرح بها، قالب | مستند/تقرير مهيكل *(بلا Report Engine عام)* |
| **9. `Developer Extensibility`** | `SDK`، عقود `Sync/Async`، اختبارات `CI` | كود قطاع جديد | قطاع مسجل بأمان دون تعديل النواة عشوائياً |

---

## 2. حدود المسؤوليات والفصل المؤسسي (`Institutional Capability Management`)
- **فصل الاهتمامات الثماني:** تفصل المنصة بين (1) `Platform Sector Availability`، (2) `Institutional Entitlements` (استحقاق كل مؤسسة: مدرسة/وزارة)، (3) `School Module Enablement`، (4) `Feature Enablement`، (5) `Data Access Scope`، (6) `Governance Scope`، (7) `User Permissions`، و(8) `Deployment Boundaries`.
- **نموذج إدارة قدرات المؤسسة (فوق `SEC-02` دون نظام صلاحيات موازٍ):**
  - `Institutional Capability Definitions` & `Capability Entitlements` مرتبطة بـ `Organization Context` (`School / Ministry / Office`) و`Capability Dependencies`.
  - `Authorized Data Sharing` & `Cross-organization Access`: تخضع لنطاق مشاركة معتمد (`Deny-by-default`)، مع `Governance Authority` مستقلة عن صلاحية الاطلاع، ودعم `Revocation` و`Historical Access` و`Audit Requirements`.
- **توزيع الحدود بين القطاعات:**
  - **`SEC-01`:** كيان المؤسسة/المدرسة، الاشتراكات، والحدود المادية *(التفاصيل التنظيمية تُرحّل لسجل الاعتماديات المستقبلية)*.
  - **`SEC-02`:** المصادقة، `Organization-aware Authorization`، `CustomRole`، `AccessScopeService`، و`AuditLog` *(دون إعادة تحليل `SEC-02` هنا)*.
  - **`SEC-03`:** الحوكمة الوزارية المستقبلية (`UNK-41` — بحالة `Needs Verification`).
  - **`SEC-08`:** محرك التواصل والمجموعات (`Institutional` و`Internal School`)؛ يعمل مستقلاً عبر العقود الدنيا.
  - **`SEC-11`:** سجل القدرات/القطاعات، الإعدادات، الحقول، النماذج، وقوالب المسارات؛ **ولا يملك منطق القطاعات ولا كل خدمة مشتركة**.
