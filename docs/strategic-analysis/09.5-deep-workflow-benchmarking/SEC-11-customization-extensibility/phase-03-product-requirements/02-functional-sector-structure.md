# 02 — الهيكل الوظيفي للقطاع وحدود الملكية (`Functional Sector Structure`)

## 1. القدرات التسع لقطاع `SEC-11`

```mermaid
flowchart TD
    SEC11["SEC-11: التخصيص وإدارة السياسات وقابلية التوسع"]
    SEC11 --> D1["1. Module & Sector Management"]
    SEC11 --> D2["2. Entity & Field Customization"]
    SEC11 --> D3["3. Dynamic Forms & Layouts"]
    SEC11 --> D4["4. Policy & Configuration Management"]
    SEC11 --> D5["5. Business Rules & Workflow Templates"]
    SEC11 --> D6["6. Customization Governance & Versioning"]
    SEC11 --> D7["7. UI & Dashboard Customization"]
    SEC11 --> D8["8. Templates & Reporting Customization"]
    SEC11 --> D9["9. Developer Extensibility"]
```

| # | القدرة (`Capability`) | المسؤولية الأساسية |
| :-: | :--- | :--- |
| **1** | **`Module & Sector Management`** | تسجيل القطاعات والوحدات، فحص الاعتماديات، وتفعيل/تعطيل الوحدات لكل مدرسة |
| **2** | **`Entity & Field Customization`** | تسجيل الكيانات القابلة للتخصيص، إدارة `CustomFieldDefinition` و`SchoolFieldOverride` |
| **3** | **`Dynamic Forms & Layouts`** | تجميع الحقول في أقسام، الترتيب، التخطيط (`RTL/LTR`)، والشروط التفاعلية الآمنة |
| **4** | **`Policy & Configuration Management`** | تعريف الإعدادات بصورة `Typed`، حساب القيمة الفعالة، وإدارة التجاوزات المسموحة |
| **5** | **`Business Rules & Workflow Templates`** | توفير قوالب مسارات عمل ومكونات `State Machine` مشتركة قابلة للتخصيص المحدود |
| **6** | **`Customization Governance & Versioning`** | المسودات، المعاينة، تحليل الأثر، النشر، `PolicyVersion/Snapshot`، والتراجع |
| **7** | **`UI & Dashboard Customization`** | تخصيص القوائم المسجلة، ودجات لوحة التحكم، والتفضيلات البصرية (`User Preferences`) |
| **8** | **`Templates & Reporting Customization`** | قوالب الشهادات والإشعارات والرسائل الرسمية وتخصيص حقول التقارير |
| **9** | **`Developer Extensibility`** | عقود `Sector Manifest`، واجهات `Synchronous Contracts`، و`Event Contracts` |

---

## 2. حدود الملكية مع `SEC-01` و`SEC-02` وبقية القطاعات

| القطاع | ما يملكه القطاع نفسه | ما يوفره `SEC-11` كخدمة مشتركة |
| :--- | :--- | :--- |
| **`SEC-01` (الحوكمة والمنصة والمدارس)** | إدارة المستأجرين (`School`)، الاشتراكات، حصص التخزين، وبيانات المنصة | واجهات تفعيل الوحدات للمدرسة وحساب الإعدادات الموروثة |
| **`SEC-02` (الهوية والصلاحيات والأمن)** | المصادقة (`Auth`)، `Guards`، `CustomRole`، `AccessScopeService`، `AuditLog` | تسجيل مفاتيح الصلاحيات الجديدة عبر `Manifest` + فرض `Deny-by-default` + تدقيق تغييرات السياسات |
| **`SEC-04 / SEC-05 / SEC-08` وبقية القطاعات** | **منطق العمل المتخصص** (مثل حساب التعارضات، ترحيل الطلاب، إرسال الرسائل، الفوترة) | تعريف وتخزين الإعدادات، الحقول الديناميكية، النماذج، وقوالب الموافقات |

> **قاعدة حدود صارمة (`BR-11-01`):** لا ينقل `SEC-11` ملكية منطق العمل المتخصص من القطاعات التشغيلية إليه؛ بل يوفر **البنية التحتية المشتركة للتخصيص** بينما يظل كل قطاع مالكاً لقواعده وتنفيذه.
