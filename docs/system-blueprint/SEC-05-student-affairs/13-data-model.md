# 13 — نموذج البيانات والعلاقات البرمجية (`Data Model: AS-IS & TO-BE`)

> **الملفات المرتبطة:** [00-README.md](./00-README.md) | [03-student-lifecycle.md](./03-student-lifecycle.md) | [04-student-identity.md](./04-student-identity.md) | [12-sector-integrations.md](./12-sector-integrations.md)

---

## 1. نموذج البيانات الحالي `AS-IS` (موثق من `schema.prisma`)

```mermaid
erDiagram
    School ||--o{ StudentProfile : "يحتوي"
    School ||--o{ AcademicYear : "يدير"
    School ||--o{ ExitPledge : "يوثق"
    User ||--o| StudentProfile : "1-to-1"
    User ||--o{ ParentStudentLink : "يرتبط كولي"
    AcademicYear ||--o{ Classroom : "يضم"
    AcademicYear ||--o{ StudentEnrollment : "يوثق قيد"
    Classroom ||--o{ StudentProfile : "يسكن حالياً"
    Classroom ||--o{ StudentEnrollment : "يسكن سنوياً"
    StudentProfile ||--o{ StudentEnrollment : "له قيود"
    StudentProfile ||--o{ ParentStudentLink : "له أولياء"
    StudentProfile ||--o{ ExitPledge : "عليه تعهدات"
    StudentProfile ||--o{ FeeInvoice : "عليه فواتير"
```

**شرح الرسم (`AS-IS`):** في [schema.prisma](../../../apps/api/prisma/schema.prisma)، يرتبط `StudentProfile` بـ `User` بعلاقة `1-to-1` وبمدرسة واحدة (`schoolId`)، وتُخزن حالة الطالب في `StudentStatus` الموحد دون سجل تاريخي للانتقالات أو الفصول السابقة (`ClassroomHistory`) أو هوية عابرة للمدارس (`StudentIdentity`).

---

## 2. دراسة الكيانات المقترحة للنموذج المفاهيمي (`TO-BE`)

> **مبدأ مهم:** دراسة هذه الكيانات الـ 15 لا تعني إلزاماً ببنائها جميعاً دفعة واحدة؛ بل توضح الغرض من كل كيان، ونطاقه، وما إذا كان أساسياً أو اختيارياً.

| # | الكيان المقترح | الوظيفة والملكية | النطاق | الحاجة المبدئية |
| :-: | :--- | :--- | :---: | :--- |
| 1 | **`StudentIdentity`** | الهوية الموحدة الثابتة للشخص عبر الزمن والمدارس (بمعرف منظومة داخلي). | الوزارة / المنظومة | **أساسي للتوسع الوزاري** |
| 2 | **`StudentProfile`** | ملف الطالب داخل مدرسة محددة (`academicCode`، بيانات محلية، `customFields`). | المدرسة | **موجود فعلياً** |
| 3 | **`StudentEnrollment`** | القيد السنوي للطالب (`academicYearId`، `policySnapshot`، `entryDate`، `exitDate`). | المدرسة | **موجود (يُوسَّع)** |
| 4 | **`EnrollmentPeriod`** | فترات الدوام داخل نفس السنة في حال انسحاب الطالب وعودته. | المدرسة | اختياري / عند الحاجة |
| 5 | **`ClassroomHistory`** | سجل تشغيلي مستقل يحفظ `classroomId, startDate, endDate` لكل تسكين. | المدرسة | **مهم لدقة الحضور** |
| 6 | **`AdmissionApplication`** | طلب الالتحاق قبل أن يصبح الطالب مقيداً فعلياً (`Admission Status`). | المدرسة | اختياري (للمتعدد المراحل) |
| 7 | **`SeatReservation`** | حجز مقعد مرتبط بفاتورة ومهلة زمنية (`expiresAt`) وسعة الفصل. | المدرسة | اختياري (للمدارس الأهلية) |
| 8 | **`StudentTransferRequest`** | طلب نقل خارجي بين `fromSchoolId` و`toSchoolId` مع `effectiveDate` والاعتمادات. | الوزارة / المدارس | **أساسي للتوسع الوزاري** |
| 9 | **`AcademicOutcome`** | النتيجة الأكاديمية السنوية (`PROMOTED / REPEATING / SUPPLEMENTARY`) منفصلة عن القيد. | المدرسة / الوزارة | **مهم لسلامة الترحيل** |
| 10 | **`GuardianLink`** | تطوير `ParentStudentLink` بإضافة نوع الوصاية وصلاحيات الوصول الدقيقة. | المنظومة / المدرسة | **مهم** |
| 11 | **`GuardianDelegation`** | تفويض مؤقت (`startDate`, `endDate`, `isRevoked`) للاستلام أو المتابعة. | المدرسة | اختياري |
| 12 | **`StudentDocument`** | سجل وثائق الهوية والشهادات المرفقة وحالة توثيقها (`MISSING / VERIFIED`). | المنظومة / المدرسة | مهم للبيئة اليمنية |
| 13 | **`PolicyVersion`** | سجل نسخ السياسات (`enrollment`, `transfer`, `governance`) ولقطاتها. | الوزارة / المدرسة | **مهم للاستقرار المالي** |
| 14 | **`StudentStatusHistory`** | سجل تاريخي لكل تغيير حالة (`fromStatus`, `toStatus`, `reason`, `actorId`, `at`). | المدرسة | مهم (أخف من استعلام `AuditLog`) |
| 15 | **`ExitPledge`** | تعهد السداد عند الخروج (موجود فعلياً في `schema.prisma#L788`). | المدرسة (الأهلية) | **موجود فعلياً** |

---

## 3. مخطط الكيانات المقترح (`TO-BE ER Diagram`)

```mermaid
erDiagram
    StudentIdentity ||--o{ StudentProfile : "يمتلك ملفات عبر المدارس"
    StudentIdentity ||--o{ StudentDocument : "له وثائق"
    StudentIdentity ||--o{ GuardianLink : "له أولياء"
    GuardianLink ||--o{ GuardianDelegation : "يمنح تفويضاً مؤقتاً"
    StudentProfile ||--o{ StudentEnrollment : "له قيود سنوية"
    StudentEnrollment ||--o{ EnrollmentPeriod : "فترات دوام"
    StudentEnrollment ||--o{ ClassroomHistory : "تاريخ التسكين"
    StudentEnrollment ||--o| AcademicOutcome : "نتيجته السنوية"
    StudentEnrollment ||--o{ StudentStatusHistory : "سجل حالاته"
    PolicyVersion ||--o{ StudentEnrollment : "يحفظ لقطة السياسة"
    StudentIdentity ||--o{ StudentTransferRequest : "طلبات نقله"
    StudentProfile ||--o{ ExitPledge : "تعهداته المالية"
```

**شرح الرسم (`TO-BE`):** يفصل الهوية الثابتة (`StudentIdentity`) عن ملف المدرسة (`StudentProfile`) وعن القيد السنوي (`StudentEnrollment`)، ويضيف سجلات التاريخ (`ClassroomHistory`, `StudentStatusHistory`) والسياسات (`PolicyVersion`) والوصاية والتفويض دون حذف أي كيان قائم.

---

## 4. استراتيجية الترحيل من `AS-IS` إلى `TO-BE` ومخاطر البيانات

1. **الترحيل التدريجي الآمن (`Zero-Downtime Backfill` — دون تنفيذ حالي):**
   - إبقاء `StudentProfile` و`StudentEnrollment` و`ParentStudentLink` كأساس متوافق خلفياً.
   - إنشاء `StudentIdentity` لكل `StudentProfile` حالي تلقائياً مع ربط `identityId` على `StudentProfile` (مع إتاحة أداة دمج لاحقة إذا كان نفس الطالب مسجلاً بمدرستين).
   - نسخ `StudentProfile.status` الحالي إلى سجل أولي في `StudentStatusHistory` و`AcademicOutcome` دون حذف العمود القديم حتى تكتمل واجهات العرض الجديدة.
2. **مخاطر الترحيل وكيفية تلافيها:**
   - **خطر فقدان ارتباط `User` عند تعدد المدارس:** يجب الإبقاء على `User` واحداً للطالب مع السماح له بأكثر من `SchoolMembership` (مقيدة بمدرسة واحدة نشطة و`READ_ONLY_ARCHIVE` للسابقة).
   - **خطر كسر الاستعلامات والتقارير القائمة:** استمرار تعبئة الحقول القديمة (`StudentProfile.status`, `classroomId`) عبر طبقة الخدمة حتى تُحدَّث كافة الاستعلامات.
