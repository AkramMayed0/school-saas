# 06 — دورة حياة الوحدات والاعتماديات (`Module Lifecycle & Dependencies`)

## 1. الفصل الرباعي لدورة الحياة والاستقلالية المؤسسية
1. **`Platform Deployment Lifecycle`:** `Development → Registration → Validation → Deployment → Availability → Upgrade → Retirement`.
2. **`Institutional Entitlements`:** استحقاق المؤسسة (مدرسة أو جهة إشرافية مستقبلية) للقطاع أو لقدرات منتقاة منه؛ **فانسحاب الوزارة أو إلغاء قدرتها في قطاع لا يعطّل ذلك القطاع لدى المدارس**.
3. **`School Module Lifecycle`:** `Unavailable → Disabled → Enabled ↔ Suspended → Disabling → ArchivedAccess` *(حالات مرشحة للدراسة)*.
4. **`Feature Enablement`:** تفعيل ميزات فرعية أو تكاملات اختيارية (`Optional Integrations`) داخل قطاع مفعّل.

```mermaid
stateDiagram-v2
    [*] --> Unavailable
    Unavailable --> Disabled: القطاع متاح بالمنصة
    Disabled --> Enabled: تفعيل للمدرسة
    Enabled --> Suspended: تعليق مؤقت
    Suspended --> Enabled
    Enabled --> Disabling: فحص التبعيات والجاري
    Disabling --> ArchivedAccess: تعطيل آمن (حفظ البيانات)
    ArchivedAccess --> Enabled: إعادة تفعيل
```

---

## 2. قواعد الاعتماديات والتمييز الخماسي والأثر على القنوات
- **التمييز الخماسي لحالة الاعتمادية:** (1) مسجلة بالكود (`Registered in Code`)، (2) متاحة بالنشر (`Available in Deployment`)، (3) مفعلة للمؤسسة (`Enabled for Organization`)، (4) متاحة وقت التشغيل (`Available at Runtime`)، (5) متوافقة الإصدار (`Compatible Version` — تشمل الإلزامية والاختيارية).
- **الاعتماديات الإلزامية مقابل الاختيارية:**
  - يُمنع تعطيل الاعتمادية الإلزامية متى أدى ذلك لكسر قطاع مفعل.
  - تعطيل الاعتمادية الاختيارية يوقف الميزة المرتبطة بها فقط مع حفظ سلامة البيانات؛ وعند تعطل التكامل أثناء التشغيل تُرفض الميزة التابعة أو تُؤجّل برسالة واضحة، **ولا يُستخدم `Graceful Degradation` أبداً لتجاوز التحقق الأمني أو قواعد سلامة البيانات**.
- **التعطيل الآمن والحفاظ على البيانات:** **لا تُحذف بيانات المدرسة عند التعطيل**؛ ينتقل القطاع إلى `ArchivedAccess` لإتاحة القراءة التاريخية لصلاحية مخولة.
- **الأثر عبر القنوات الخمس:**
  - **`REST`:** يمنع `ModuleAccessGuard` الإنشاء والتعديل؛ ويسمح بقراءة الأرشيف للمخول فقط.
  - **`WebSocket`:** إغلاق غرف القطاع المعطل ورفض الأحداث الجديدة.
  - **`Background Jobs`:** إيقاف المهام المجدولة الجديدة ومعالجة الجارية وفق `CFG-11-06`.
  - **`Notifications` & `Exports`:** إيقاف الإشعارات الجديدة مع إبقاء التصدير التاريخي للمخولين.
- **الترقية (`Upgrade`) وإعادة التفعيل (`Re-enablement`):** تحافظ الترقية على بيانات المدارس القائمة ولا تفرض تفعيل القطاع على المدارس المعطلة.
