# 12 — الوراثة وحاسبة الإعداد الفعال (`Inheritance & Effective Configuration Resolver`)

## 1. النطاقات وعقد الملكية المؤسسي (`Organization-aware Resource Ownership`)
- **عقد الملكية الموحد:** لا يعتمد التصميم حصراً على `schoolId` لجميع الموارد المستقبلية؛ بل يميز بين: `Actor Organization`، `Active Organization Context`، `Resource Owning Organization`، `Resource Scope`، `Authorized Sharing Scope`، و`Governance Authority` *(مع الحفاظ على عزل المدارس الحالي، ودون إعادة هيكلة `Organization Model` الآن، وترحيل التفاصيل غير المحسومة إلى `SEC-01/02/03`)*.
- **نطاقات تنظيمية (`Organizational`):** `Platform`، *(مستقبلاً `Needs Verification UNK-41`: `Ministry` / `Education Office` ضمن نطاق السلطة المعتمد فقط)*، و`School`.
- **نطاقات موارد (`Resource Scopes`):** `Sector`، `Entity`، `Group` *(مع التحقق من ملكية المورد للمؤسسة المالكة `resource.owningOrgId`)*، ونطاق `User` للتفضيلات الشخصية.

---

## 2. آلية الحل (`Effective Configuration Resolver`) — لا سلسلة خطية واحدة

| نمط التجاوز (`Override Mode`) | القاعدة | أمثلة من `SEC-04 / SEC-05 / SEC-08` |
| :--- | :--- | :--- |
| **`Locked`** | غير قابل للتجاوز؛ تتحقق `Governance Authority` من الجهة المالكة | `CFG-08-005` (منع طالب–طالب)، `CFG-04-13` (قيود الجدول الصلبة) |
| **`Default`** | يرث الافتراضي مع قابلية التعديل وإظهار المصدر (`Inherited/Local`) | `enrollmentConfig.defaultNewStudentStatus` (`SEC-05`) |
| **`Bounded`** | يتجاوز ضمن حدود (`min/max`) مفروضة | `CFG-08-011B` (حجم المرفقات)، مدة الحجز المؤقت |
| **`Local`** | محلي لنطاقه (`School` أو `User`) ولا يُفرض مركزياً | `CFG-08-010B` (`Quiet Hours`)، تفضيلات المظهر |

- **ضوابط الدقة والأمان:**
  1. فحص `!== undefined` حتى لا تُسقط قيم **`false` و`0`** أو يُنسب مصدرها خطأً.
  2. التحقق من `allowedScopes` وصلاحية الجهة الناشرة قبل قبول أي قيمة.
  3. **سلوك `Fail-closed`:** عند غياب إعداد أمني أو فشل تحميله، يُرفض الإجراء أو يُطبق القيد الأشد ولا يُتراجع لقيمة أضعف.
  4. **الاستقلال المؤسسي:** يُرفض فرض أي سياسة إشرافية خارج نطاق القطاع والسلطة المعتمدين لتلك المؤسسة (`AC-11-35`).
