# 05 — إدارة السياسات وقواعد العمل (`Policy Management & Business Rules`)

## حصر السياسات وقواعد العمل في القطاعات الحالية (`AS-IS`)

| القطاع | القاعدة / السياسة | النوع (`Hardcoded` vs `Configurable`) | هل هي مطبقة فعلياً في `Backend` أم مخزنة فقط؟ |
| :--- | :--- | :---: | :--- |
| **`SEC-02` الهوية** | `tokenVersion`, `mustChangePassword`, عزل `schoolId` | `Hardcoded` (`Core`) | مطبقة فعلياً في `JwtAuthGuard`, `RolesGuard`, `CommunicationGateway` |
| **`SEC-04` الأكاديمية** | `periodsJson` لكل شعبة، سنة نشطة، ترحيل `ACTIVE` فقط (`GAP-037`) | `Configurable` (جزئي) + `Hardcoded` | `rolloverAcademicYear` تحصر الترحيل في `ACTIVE` فقط (`GAP-037`) |
| **`SEC-05` القبول والطلاب** | `School.enrollmentConfig` (`defaultNewStudentStatus`, `enableReservationFee`) | `Configurable` | **مطبقة جزئياً:** حجز المقعد يعمل؛ أما **`enableInitialPayment` مخزنة ومهملة في `createStudent` (`GAP-038`)** |
| **`SEC-05` سياسة الطلاب** | `School.studentPolicyConfig` (10 إعدادات في `student-policy.ts`) | `Configurable` (في الـ API) | **الواجهة `StudentPolicySettingsPanel.tsx` غير معروضة (`GAP-033`)** |
| **`SEC-05` الانتقالات** | انتقالات `StudentStatus` في `updateStudentLifecycle` | `Hardcoded` (بلا حارس!) | **غير محمية:** تقبل أي انتقال عشوائي (`GAP-035`) ولا تعطل عضوية الخريج (`GAP-036`) |
| **`SEC-06` الدرجات** | `School.gradingConfig` (`passingScore`, مكونات، أوزان) | `Configurable` | مطبقة في الـ Shared والـ API لحساب الدرجات والشهادات |
| **`SEC-08` التواصل** | منع DM قاصر–قاصر، و`TeacherChatSettings` | `Hardcoded` + `Configurable` | منع القُصّر مطبق في `communication.service.ts:118-122`؛ إعدادات المعلم **بلا UI (`GAP-026`)** |
| **`SEC-09` المالية** | تعهدات السداد `ExitPledge` وتنبيه `pledgeAlertDaysBefore` | `Configurable` (مرتبط بـ `studentPolicy`) | مطبقة في `finance.service.ts` عند التشغيل اليدوي |
