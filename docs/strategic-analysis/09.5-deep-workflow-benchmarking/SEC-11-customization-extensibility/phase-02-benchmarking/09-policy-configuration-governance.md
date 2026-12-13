# 09 — حوكمة السياسات والإعدادات (`Policy & Configuration Governance`)

## 1. التصنيف الخماسي للسياسات حسب أثرها المعماري

| الفئة | أمثلة من نظامنا | آلية التطبيق والحفظ المطلوبة |
| :--- | :--- | :--- |
| **1. سياسات أمنية تُطبّق فوراً** | منع تواصل القُصّر، تقييد المعلم، سحب العضوية، إخفاء الهواتف | **تطبيق فوري (`Immediate Enforcement`)** + إبطال Cache؛ لا تتقيد بـ Snapshot قديم |
| **2. سياسات يُحفظ منها `Snapshot` مع المعاملة** | `enrollmentConfig` (رسوم الحجز/الدفعة الأولية)، `gradingConfig` وقت الامتحان، `Announcement` الملزم | حفظ **`PolicySnapshot`** داخل المعاملة حتى لا تتغير الفواتير أو الشهادات القديمة بأثر رجعي |
| **3. إعدادات عرض شخصية** | `dashboardLayout`, المظهر (`Light/Dark`), كتم الإشعارات، المجلدات | محلية للمستخدم (`User Preferences`) ولا تؤثر على بقية المدرسة |
| **4. قواعد سلامة بيانات غير قابلة للتخصيص (`Core/Locked`)** | عزل `schoolId`, منع `Cascade Delete` للمعاملات، `Idempotency` | مقفلة برمجياً (`Locked`) في النواة |
| **5. إعدادات تشغيلية خاصة بالقطاع** | `Slow Mode`، ساعات عمل المعلم، خطة الحصص، قوالب التوقيت | تدار عبر `Configuration Registry` بنطاق `School / Group` |

---

## 2. مكونات حوكمة الإعدادات المستخلصة من المراجع (`Typed Registry`)

- **`Typed Configuration Registry`:** بدلاً من 3 أعمدة JSON غير موحدة، يُسجل كل إعداد في سجل موحد (`key`, `sector`, `type`, `allowedScope`, `lockMode: Locked|Default|Bounded|Local`, `defaultValue`, `validationSchema`)، مع **فصل صريح بين إعدادات المدرسة (`School Configuration`) وتفضيلات المستخدم (`User Preferences`)**.
- **فصل النطاق (`Configuration Scope`) عن الأولوية (`Policy Precedence`):**
  - **نطاق الإعداد (`Scope`):** يحدد أين يُطبَّق الإعداد (`Platform`, `School`, `Sector`, `Entity`, `Group`, `User`).
  - **ترتيب الأولوية (`Precedence`):** يحدد أي طبقة تغلب عند الحساب على مستوى **المفتاح الفردي (`Per-Setting`)** (`Core Locked > Governance/Override > School > Group > User`) *(دون افتراض صلاحيات وزارية غير معتمدة بعد)*.
- **`Policy Versioning`, `Effective Dates`, `Preview`, `Rollback` & `Audit`:** كل تعديل ينشئ نسخة (`PolicyVersion`) بتاريخ سريان ومعاينة أثر قبل النشر، مع تسجيل في `AuditLog` وإبطال Cache فوري.
