# 03 — دورة حياة الطالب وآلة الحالات (`Student Lifecycle & State Machine`)

> **الأولوية:** مرجع مركزي لحالات الطالب، موثق مباشرة من `StudentStatus` في [schema.prisma](../../../apps/api/prisma/schema.prisma#L32-L45)، و[enrollment.ts](../../../packages/shared/src/enrollment.ts)، و`updateStudentLifecycle` و`rolloverAcademicYear` في [school-admin.service.ts](../../../apps/api/src/core/school-admin/school-admin.service.ts#L653-L800).  
> **الملفات المرتبطة:** [00-README.md](./00-README.md) | [01-sector-overview.md](./01-sector-overview.md) | [02-admission-registration.md](./02-admission-registration.md) | [05-enrollment-management.md](./05-enrollment-management.md) | [07-withdrawal-graduation.md](./07-withdrawal-graduation.md)

---

## 1. دراسة فصل المفاهيم الستة مقابل نموذج `StudentStatus` الموحد

في الكود الحالي (`AS-IS`)، يجمع `enum StudentStatus` **12 قيمة** تخلط بين القبول والقيد والنتيجة الأكاديمية والأرشفة. يدرس هذا القسم فصلها إلى **ستة مفاهيم مستقلة** مقارنةً بالنموذج الحالي:

| المفهوم المستقل المقترح | القيم المقترحة | أين يوجد حالياً في الكود؟ | المزايا والعيوب مقارنة بالنموذج الحالي |
| :--- | :--- | :--- | :--- |
| **1. `Admission Status`** (حالة القبول) | `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `PROVISIONAL`, `ACCEPTED`, `REJECTED`, `CANCELLED` | مدمج في `StudentStatus` (`PROVISIONAL`, `UNCONFIRMED`) | **الميزة:** يمنع دخول المتقدم غير المقبول لجداول الطلاب.<br>**العيب:** يضيف جدولاً أو حقلاً إضافياً للتسجيل المباشر البسيط. |
| **2. `Enrollment Status`** (حالة القيد الدراسي) | `CONFIRMED`, `ACTIVE`, `INACTIVE`, `ON_HOLD`, `TRANSFERRED`, `WITHDRAWN`, `GRADUATED` | مدمج في `StudentStatus` و`StudentEnrollment.status` | **الميزة:** يصف وضع المقعد الفعلي في السنة الدراسية بوضوح تام. |
| **3. `Academic Outcome`** (النتيجة الأكاديمية) | `PENDING`, `PROMOTED`, `REPEATING`, `SUPPLEMENTARY`, `GRADUATED_PASS` | مدمج في `StudentStatus` (`REPEATING`, `SUPPLEMENTARY`) | **الميزة:** يحل عطل `GAP-037`؛ لأن الطالب قد يكون "مكملاً" أكاديمياً و"نشطاً" إدارياً في نفس الوقت! |
| **4. `Enrollment Type`** (نوع القيد) | `NEW`, `TRANSFERRED`, `REPEATING` | موجود كحقل مستقل `StudentProfile.enrollmentType` | موجود فعلياً؛ يحتاج نقله أيضاً إلى `StudentEnrollment` السنوي. |
| **5. `Account Access Status`** (حالة الوصول للحساب) | `FULL_ACCESS`, `READ_ONLY_ARCHIVE`, `SUSPENDED` | غائب؛ يوجد فقط `User.isActive` و`SchoolMembership.isActive` | **الميزة:** يتيح للخريج/المنقول الاطلاع على شهاداته وسجلاته (`READ_ONLY_ARCHIVE`) دون السماح له برفع واجبات أو مراسلة نشطة (`GAP-036`). |
| **6. `Archival Metadata`** (بيانات الأرشفة) | `isArchived`, `archivedAt`, `graduatedYear`, `exitReason`, `exitDate`, `certificateCollected` | موزعة بين `StudentProfile` و`StudentEnrollment` و`StudentStatus.ARCHIVED` | **الميزة:** الأرشفة تصبح سمة تاريخية (`isArchived`) بدلاً من أن تمحو الحالة النهائية (هل المؤرشف متخرج أم منسحب؟). |

> **خلاصة المقارنة (قرار تحليل غير معتمد بعد):** الفصل المفاهيمي يحل تناقضات حقيقية (مثل الجمع بين "مكمل" و"نشط"، أو معرفة سبب أرشفة السجل، أو منح الخريج وصولاً للقراءة فقط)، لكنه لا يُعتمد كتعديل قاعدة بيانات قبل مراجعة الفريق.

---

## 2. الجرد الكامل للحالات الفعلية في الكود (`12` حالة + قوائم مساعدة)

| # | المعرف البرمجي | التسمية العربية | التصنيف الفعلي في الكود | كيف يدخلها النظام حالياً (`AS-IS`)؟ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `PROVISIONAL` | تسجيل مؤقت | قبول / حجز مقعد | الحالة الافتراضية في `createStudent` (`DEFAULT_ENROLLMENT_CONFIG`). |
| 2 | `UNCONFIRMED` | ملغي / غير مؤكد | إلغاء قبل الانتظام | تحديث يدوي عبر `updateStudentLifecycle` (مثلاً مع `NO_SHOW`). |
| 3 | `CONFIRMED` | مؤكد التسجيل | تأكيد القبول / الترحيل | `createStudent` أو `rolloverAcademicYear`؛ يسجل `confirmedAt`. |
| 4 | `ACTIVE` | نشط ومنتظم | قيد نشط | `createStudent` أو `updateStudentLifecycle`؛ يسجل `activatedAt` **(الوحيدة المشمولة بالترحيل السنوي)**. |
| 5 | `INACTIVE` | غير نشط / منقطع | انقطاع عن الدوام | تحديث يدوي عبر `updateStudentLifecycle`. |
| 6 | `TRANSFERRED` | منقول | انتقال لمدرسة أخرى | تحديث يدوي عبر `updateStudentLifecycle`. |
| 7 | `GRADUATED` | متخرج | تخرج من الصف النهائي | تلقائياً في `rolloverAcademicYear` لآخر صف أو يدوياً مع `graduatedYear`. |
| 8 | `ARCHIVED` | مؤرشف | أرشفة تاريخية | تلقائياً لـ `StudentEnrollment` السابقة في `Rollover` أو يدوياً (`archivedAt`). |
| 9 | `WITHDRAWN` | منسحب / مختفي | انسحاب رسمي أو اختفاء | `withdrawnStudentIds` في `Rollover` (يفك `classroomId`) أو يدوياً. |
| 10 | `ON_HOLD` | متوقف / معلق | تجميد قيد مؤقت | `holdStudentIds` في `Rollover` (يفك `classroomId`) أو يدوياً. |
| 11 | `REPEATING` | باقي للإعادة | نتيجة أكاديمية (راسب) | `repeatStudentIds` في `Rollover` (نفس الصف + `enrollmentType = 'REPEATING'`). |
| 12 | `SUPPLEMENTARY` | راسب / ملحق | نتيجة أكاديمية (دور ثانٍ) | `supplementaryStudentIds` في `Rollover` أو يدوياً. |

- **القوائم المساعدة في `enrollment.ts`:** `StudentExitReason` (`TRANSFERRED`, `WITHDRAWN`, `NO_SHOW`, `UNKNOWN`) و`FollowUpResponsiveness` (`PENDING`, `RESPONSIVE`, `UNRESPONSIVE`) وحقل `certificateCollected`.

---

## 3. مخططات الحالات المستقلة للمفاهيم المقترحة (`Independent State Machines`)

### أ. مخطط حالة طلب الالتحاق (`Admission Status`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: "بدء طلب التحاق"
    DRAFT --> SUBMITTED: "تقديم الطلب والوثائق"
    SUBMITTED --> UNDER_REVIEW: "استلام ومراجعة الموظف"
    UNDER_REVIEW --> PROVISIONAL: "موافقة مبدئية / حجز مقعد"
    UNDER_REVIEW --> REJECTED: "رفض مسبب"
    PROVISIONAL --> ACCEPTED: "سداد الحجز واستيفاء الشروط"
    PROVISIONAL --> CANCELLED: "انتهاء المهلة أو إلغاء"
```

**شرح الرسم:** يضبط رحلة المتقدم قبل تفعيل مقعده الفعلي. **مثال تشغيلي:** طالب تقدم إلكترونياً يُنشئ طلباً بحالة `SUBMITTED`؛ فإذا انتهت مهلة حجز المقعد ينتقل إلى `CANCELLED` دون أن يظهر في كشوف الفصول أو الغياب.

### ب. مخطط حالة القيد الدراسي (`Enrollment Status`)

```mermaid
stateDiagram-v2
    [*] --> CONFIRMED: "تأكيد القبول أو الترحيل"
    CONFIRMED --> ACTIVE: "التسكين ومباشرة الدوام"
    CONFIRMED --> UNCONFIRMED: "إلغاء قبل المباشرة NO_SHOW"
    ACTIVE --> INACTIVE: "انقطاع متصل عن الدوام"
    INACTIVE --> ACTIVE: "عودة الطالب للدوام"
    ACTIVE --> ON_HOLD: "تجميد قيد مؤقت"
    ON_HOLD --> ACTIVE: "فك التجميد"
    ACTIVE --> TRANSFERRED: "اعتماد نقل لمدرسة أخرى"
    ACTIVE --> WITHDRAWN: "انسحاب رسمي"
    INACTIVE --> WITHDRAWN: "إغلاق قيد المنقطع"
    ON_HOLD --> WITHDRAWN: "انسحاب بعد التجميد"
    ACTIVE --> GRADUATED: "إتمام الصف النهائي"
```

**شرح الرسم:** يضبط وضع الطالب الإداري داخل المدرسة خلال العام الدراسي. **مثال تشغيلي:** طالب تغيب أسبوعين متواصلين يتحول إلى `INACTIVE` لمتابعته عبر `FollowUpResponsiveness`؛ فإذا عاد يعود إلى `ACTIVE`، وإذا ثبت تركه للدراسة يُغلق قيده إلى `WITHDRAWN`.

### ج. مخطط النتيجة الأكاديمية (`Academic Outcome`) وحالة الوصول (`Account Access Status`)

```mermaid
stateDiagram-v2
    [*] --> PENDING: "أثناء العام الدراسي"
    PENDING --> PROMOTED: "ناجح ومنقول للصف التالي"
    PENDING --> SUPPLEMENTARY: "دور ثان / مكمل"
    PENDING --> REPEATING: "باقي للإعادة"
    SUPPLEMENTARY --> PROMOTED: "اجتياز الدور الثاني"
    SUPPLEMENTARY --> REPEATING: "عدم اجتياز الدور الثاني"
    PENDING --> GRADUATED_PASS: "ناجح في الصف النهائي"
```

```mermaid
stateDiagram-v2
    [*] --> FULL_ACCESS: "طالب نشط / مؤكد"
    FULL_ACCESS --> READ_ONLY_ARCHIVE: "تخرج أو نقل أو انسحاب"
    FULL_ACCESS --> SUSPENDED: "إيقاف إداري / أمني"
    READ_ONLY_ARCHIVE --> FULL_ACCESS: "إعادة تسجيل أو تراجع عن خطأ"
    SUSPENDED --> FULL_ACCESS: "رفع الإيقاف"
```

**شرح الرسمين:**
- **النتيجة الأكاديمية:** تفصل قرار النجاح والرسوب عن القيد؛ فطالب `SUPPLEMENTARY` يظل قيده محفوظاً حتى يؤدي امتحان الدور الثاني.
- **حالة الوصول للحساب (`Account Access Status`):** بدلاً من إغلاق حساب الخريج أو المنقول تماماً، ينتقل إلى **`READ_ONLY_ARCHIVE`** (وصول محدود للقراءة فقط: عرض الشهادات والدرجات التاريخية والفواتير المسددة، مع حظر تسليم الواجبات أو التحضير أو بدء محادثات جديدة).

---

## 4. جدول الانتقالات الموحّد ومسارات التراجع وتصحيح الأخطاء الإدارية

تمت مراجعة المخططات السابقة مع هذا الجدول لضمان عدم وجود أي تناقض:

| المسار (من ← إلى) | الشرط المسبق (`Guard`) | الصلاحية | الإجراءات الجانبية | التراجع وتصحيح الأخطاء الإدارية (`Reversal`) |
| :--- | :--- | :--- | :--- | :--- |
| `PROVISIONAL` ← `CONFIRMED` | استيفاء الوثائق / سداد الحجز | `students.edit` | تسجيل `confirmedAt`، تحديث `StudentEnrollment`. | نعم: إرجاع لـ `PROVISIONAL` قبل التسكين إذا سُجل خطأً. |
| `CONFIRMED` ← `ACTIVE` | وجود فصل مسكن | `students.edit` | تسجيل `activatedAt`، تفعيل `FULL_ACCESS`. | نعم: إرجاع لـ `CONFIRMED` أو `UNCONFIRMED` إذا لم يباشر (`NO_SHOW`). |
| `ACTIVE` ← `INACTIVE` / `ON_HOLD` | توثيق السبب | `students.edit` | تفعيل متابعة `FollowUpResponsiveness`. | نعم: إعادة إلى `ACTIVE` مباشرة عند عودة الطالب. |
| `ACTIVE` ← `TRANSFERRED` | طلب نقل معتمد / إخلاء (`ExitPledge`) | `students.edit` | حفظ `exitDate`، تحويل الوصول لـ `READ_ONLY_ARCHIVE`. | **تصحيح خطأ إداري فقط:** بصلاحية مدير المدرسة + سبب موثق في `AuditLog` خلال مهلة محددة (إذا لم يُقبل في المدرسة الثانية بعد). |
| `ACTIVE` / `INACTIVE` ← `WITHDRAWN` | سبب خروج + معالجة `ExitPledge` | `students.edit` | فك `classroomId`، تحويل الوصول لـ `READ_ONLY_ARCHIVE`. | **إعادة قيد (`Re-enrollment`) أو تصحيح خطأ:** بصلاحية المدير مع توثيق السبب في `AuditLog`. |
| `ACTIVE` ← `GRADUATED` | إتمام الصف الأخير في الترحيل | `academic.manage` | تسجيل `graduatedYear`، تحويل الوصول لـ `READ_ONLY_ARCHIVE`. | **تصحيح خطأ إداري فقط:** (مثلاً تخرج طالب بالخطأ ولديه مادة دور ثانٍ) بصلاحية مدير المدرسة + `AuditLog`. |
| أي حالة خروج ← `ARCHIVED` | إغلاق العام / انتهاء المعاملات | `Rollover` / `students.edit` | تسجيل `archivedAt` (حفظ تاريخي). | لا يتراجع في نفس السنة؛ يُنشأ قيد سنة جديدة إذا عاد الطالب للدراسة. |

---

## 5. الاكتشافات البرمجية المسجلة في هذا الملف (`AS-IS Findings`)

| المعرف | الوصف والدليل البرمجي | التصنيف في سجل الفجوات |
| :--- | :--- | :--- |
| `GAP-035` | `updateStudentLifecycle` لا تتحقق من صحة الانتقال بين الحالات الـ 12 (`school-admin.service.ts#L1711`). | مشكلة برمجية مثبتة |
| `GAP-036` | بقاء `SchoolMembership.isActive = true` بعد الخروج دون تقييد وصول `READ_ONLY_ARCHIVE` (`#L1740`). | وظيفة غير مكتملة |
| `GAP-037` | `rolloverAcademicYear` يشترط `status: ACTIVE` فقط، مما يسقط طلاب `REPEATING` من ترحيل العام التالي (`#L733`). | مشكلة برمجية مثبتة |
