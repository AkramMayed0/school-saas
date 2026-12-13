# 14 — الأدوار والصلاحيات والتكامل بين القطاعات (`Roles, Permissions & Integrations`)

> **الملفات المرتبطة:** [00-README.md](./00-README.md) | [08-class-advisors-supervision.md](./08-class-advisors-supervision.md) | [13-customization-governance.md](./13-customization-governance.md) | [التكامل في `SEC-05`](../SEC-05-student-affairs/12-sector-integrations.md)

---

## 1. مراجعة الصلاحيات الفعلية الحالية (`AS-IS`)
- **Backend (`RolesGuard` & `SchoolAdminController`):**
  - مسارات `academic-years`, `grades`, `classrooms`, `subjects`, `timetable (POST/PATCH/DELETE/swap)`, و`periods` مقيدة بـ `@Roles(SCHOOL_ADMIN, VICE_PRINCIPAL)` فقط **بدون `@RequirePermission('academic.manage')`** (`GAP-004`).
  - `GET /school-admin/timetable` مفتوحة لجميع الأدوار الستة بدون `AccessScopeService` (`GAP-039`).
  - `teacher-assignments (POST/DELETE)` تسمح لـ `SUPERVISOR` ضمن `scopedRoomIds`.
- **Admin Web:** يخفي تبويب `academic` عن غير `canManageSchool`، بينما `timetable` و`my_students` متاحان لجميع الموظفين (`dashboard/page.tsx`).
- **Mobile (`apps/app`):** تبويب `academic` (الجدول) متاح للطلاب وأولياء الأمور فقط؛ ومخفي عن المعلمين والإدارة.

---

## 2. مصفوفتا الصلاحيات (`AS-IS` منفصلة عن `TO-BE`) ومسؤوليات `RACI`

### أ. مصفوفة الصلاحيات الفعلية (`AS-IS`)

| العملية | `SCHOOL_ADMIN` / `VP` | `SUPERVISOR` (داخلي) | `TEACHER` | `PARENT` / `STUDENT` | دور مخصص (`academic.manage`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| إدارة السنوات والصفوف والشعب | ✅ | ❌ | ❌ | ❌ | ⚠️ محجوب في الـ API (`GAP-004`) |
| إدارة المواد وتوقيت الحصص | ✅ | ❌ | ❌ | ❌ | ⚠️ محجوب في الـ API (`GAP-004`) |
| إسناد المعلمين | ✅ | ✅ (ضمن نطاقه) | عرض فقط | ❌ | ⚠️ جزئي |
| بناء/تعديل الجدول | ✅ | ❌ | ❌ | ❌ | ⚠️ محجوب في الـ API (`GAP-004`) |
| عرض الجدول (`GET /timetable`) | ✅ | ✅ (الكل!) | ✅ (الكل!) | ✅ (الكل!) | ✅ |

### ب. مصفوفة الصلاحيات المقترحة (`TO-BE`: `Role + Permission + Scope + Condition`)

| الصلاحية المقترحة | مدير/وكيل | المنسق الأكاديمي (مخصص) | المشرف الداخلي | المعلم / رائد الفصل | الطالب / ولي الأمر | المكتب / الوزارة |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `academic.structure.manage` | ✅ (مدرسته) | ✅ (إذا مُنح) | ❌ | ❌ | ❌ | `Locked` (معايير فقط) |
| `academic.calendar.manage` | ✅ (مدرسته) | ✅ (إذا مُنح) | ❌ | عرض | عرض | ✅ (تقويم وزاري) |
| `academic.study_plan.manage` | ✅ | ✅ (إذا مُنح) | عرض | عرض | ❌ | `Locked/Bounded` |
| `academic.assignments.manage` | ✅ | ✅ (نطاقه) | ✅ (نطاقه) | عرض جدوله | ❌ | عرض / ندب (`Unverified`) |
| `academic.timetable.edit` | ✅ | ✅ (مسودة) | ❌ | ❌ | ❌ | ❌ |
| `academic.timetable.publish` | ✅ (فصل المنفذ عن المعتمد اختياري) | ❌ | ❌ | ❌ | ❌ | ❌ |
| `academic.timetable.auto_solve` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `academic.timetable.daily_override` | ✅ | ✅ | ✅ (نطاقه) | عرض التغيير | عرض التغيير | ❌ |
| `academic.rollover.execute` | ✅ | ❌ | ❌ | ❌ | ❌ | إحصائي |
| `academic.exception.reopen` | ✅ (مع سبب) | ❌ | ❌ | ❌ | ❌ | ✅ (اعتماد استثنائي) |
| `academic.archive.view` (الاطلاع التاريخي) | ✅ | ✅ (نطاقه) | ✅ (نطاقه) | سجلاته السابقة | سجلاته السابقة | ✅ (مع `AuditLog`) |
| `academic.export` (تصدير البيانات) | ✅ | ✅ (إذا مُنح) | ❌ (أو مقيد) | ❌ | ❌ | ✅ (`canExportReports` + `AuditLog`) |

### ج. مصفوفة المسؤوليات (`RACI Matrix` — `TO-BE`)

| العملية الرئيسية | الوكيل / المنسق | مدير المدرسة | المشرف الداخلي | المعلم | الوزارة / المكتب |
| :--- | :---: | :---: | :---: | :---: | :---: |
| إعداد الخطة الدراسية وإسناد المعلمين | **R** | **A** | C | I | C (`Locked` عند التوحيد) |
| بناء مسودة الجدول ونشره | **R** | **A** | C | I | — |
| تعديل الجدول اليومي والبدلاء | **R** | **A** | **R** (ضمن النطاق) | **I** | — |
| الترحيل السنوي (`Rollover`) | **R** | **A** | I | — | I |

---

## 3. التكامل مع القطاعات العشرة الأخرى (`SEC-01` – `SEC-11`)

| القطاع | المالك والمصدر/المستهلك | المدخلات والمخرجات و`Trigger / Event` | الحالة الحالية | الفشل وإعادة المحاولة و`Idempotency` |
| :--- | :--- | :--- | :---: | :--- |
| **`SEC-01` المنصة** | `SEC-01` مالك المستأجر | عزل `schoolId`؛ إيقاف المدرسة يوقف عمليات `SEC-04`. | موجود (`RolesGuard`) | فشل فوري `403`. |
| **`SEC-02` الهوية** | `SEC-02` مالك `User/Role` | `teacherUserId`, `SupervisorScope`, `AuditLog` لتعديلات الجدول والترحيل. | جزئي (`GAP-004`, `GAP-006`) | داخل `$transaction` للتدقيق الحساس. |
| **`SEC-03` الوزارة** | `SEC-03` مالك المعايير | تصدير `StandardGrades/Subjects/Calendar`؛ استقبال إحصاءات `SEC-04`. | غير موجود (`GAP-011`) | مزامنة محكومة بـ `PolicyVersion`. |
| **`SEC-05` الطلاب** | `SEC-04` للفصل؛ `SEC-05` للقيد | تسكين `ClassroomHistory`، فحص السعة، و`Rollover`. | جزئي (`GAP-037`) | `idempotencyKey` في الترحيل. |
| **`SEC-06` الدرجات** | `SEC-06` مالك الدرجات | يقرأ `AcademicTerm`, `Course/Subject`؛ يزود `AcademicOutcome` للترحيل. | منقطع (`GAP-020`) | منع إغلاق الفصل قبل حسم الدرجات (أو تنبيه). |
| **`SEC-07` الحضور** | `SEC-07` مالك الحضور | يقرأ التقويم (`03`) والحصص (`TimetableSlot`)؛ يرفع حدث `calendar.updated`. | غير مربوط | إعادة احتساب غير متزامنة عند تعديل التقويم. |
| **`SEC-08` التواصل** | `SEC-08` مالك القنوات | حدث `timetable.published` / `timetable.daily_override` يرسل إشعاراً ويجدد مجموعات الفصول. | غير مربوط | `Outbox/Retry` لعدم تعطيل النشر. |
| **`SEC-09` المالية** | `SEC-09` مالك الرسوم | يقرأ `AcademicYear/Term` لجدولة الأقساط والمنح. | جزئي | تواريخ السنة تمنع فوترة سنة مغلقة. |
| **`SEC-10` النقل** | `SEC-10` مالك الحافلات | يقرأ `BellSchedule` و`Shift` لتوقيت رحلات الذهاب والعودة. | غير مربوط | إشعار عند تغيير وقت الدوام. |
| **`SEC-11` التخصيص** | `SEC-11` مالك الحقول | `Classroom.customFields` والسياسات عبر مركز التخصيص. | غير محمي على الفصل | توحيد عبر `CustomFieldsService`. |

```mermaid
sequenceDiagram
    actor VP as "وكيل المدرسة"
    participant S4 as "SEC-04 التنظيم الأكاديمي"
    participant S7 as "SEC-07 الحضور"
    participant S8 as "SEC-08 التواصل والإشعارات"

    VP->>S4: "نشر جدول جديد (timetable.published) أو تعديل يومي"
    S4->>S4: "فحص القيود الصلبة وحفظ TimetableVersion (effectiveDate)"
    S4-->>S8: "إصدار حدث timetable.published (بشكل غير متزامن)"
    S8-->>VP: "إرسال إشعارات للمعلمين والطلاب المتأثرين"
    VP->>S4: "تعديل حدث تقويم بأثر رجعي"
    S4-->>S7: "إصدار حدث calendar.retroactive_updated"
    S7->>S7: "وسم الحضور بـ EXEMPTED_BY_CALENDAR وإعادة حساب النسب"
```

**شرح الرسم:** يوضح تدفق الأحداث غير المتزامنة عند نشر الجدول أو تعديل التقويم دون كسر استجابة الواجهة.
