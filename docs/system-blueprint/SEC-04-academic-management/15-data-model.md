# 15 — نموذج البيانات والعلاقات البرمجية (`Data Model: AS-IS & TO-BE`)

> **تنبيه معماري:** هذه دراسة مفاهيمية؛ **لا يُكتب Prisma Schema نهائي ولا يُنفذ أي Migration الآن**، ولا يُفترض إنشاء جدول مستقل لكل مفهوم إذا أمكن دمجه بمرونة.

---

## 1. تحليل نموذج Prisma الحالي (`AS-IS` في `schema.prisma`)

- **النماذج الحالية الستة:** `AcademicYear` (`#L228`), `Grade` (`#L243`), `Classroom` (`#L256`), `Subject` (`#L282`), `TeacherSubjectAssignment` (`#L295`), و`TimetableSlot` (`#L312`).
- **القيود والعلاقات الحرجة المثبتة:**
  - `GAP-047` & `GAP-048`: علاقات `onDelete: Cascade` على `Classroom` و`Subject` تمحو سجلات `AttendanceRecord`, `Homework`, `TimetableSlot`, و`TeacherSubjectAssignment` عند الحذف!
  - `GAP-040`: عدم التحقق من تبعية `gradeId` للمدرسة عند تعديل `Classroom`؛ وفي قاعدة البيانات لا توجد قيود مركبة تمنع ربط سجلين من مدرستين مختلفتين (`@@unique([id, schoolId])` مفقودة).
  - `GAP-049`: `TimetableSlot.teacherName` و`Classroom.homeroomTeacherName` تسمحان بالاعتماد على النصوص بدلاً من المعرفات (`teacherUserId`).
  - **حماية العلاقات بين المدارس (`Cross-School Protection`):** يُوصى بإضافة قيود مفاتيح أجنبية مركبة (`Composite FK: [classroomId, schoolId]`) بجانب فحص الخادم لضمان استحالة ربط شعبة من مدرسة بصف من مدرسة أخرى على مستوى قاعدة البيانات نفسها!

```mermaid
erDiagram
    School ||--o{ AcademicYear : "يملك"
    School ||--o{ Grade : "يملك"
    School ||--o{ Subject : "يملك"
    AcademicYear ||--o{ Classroom : "يضم"
    Grade ||--o{ Classroom : "يضم"
    Classroom ||--o{ TeacherSubjectAssignment : "Cascade"
    Subject ||--o{ TeacherSubjectAssignment : "Cascade"
    Classroom ||--o{ TimetableSlot : "Cascade"
    Subject ||--o{ TimetableSlot : "Cascade"
```

**شرح الرسم (`AS-IS`):** يوضح البنية الحالية الستة في `schema.prisma` وخطر `Cascade` على التكليفات والجدول والحضور.

---

## 2. دراسة الكيانات المفاهيمية المرشحة (`32` مفهوماً — تقييم الحاجة والبدائل)

| # | الكيان المفاهيمي | الغرض والمالك | القيود الفريدة والنطاق | حفظ التاريخ والأرشفة | البديل التصميمي والحاجة الفعلية |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `AcademicYear` | سنة دراسية (`SEC-04`) | `[schoolId, name]`, سنة `ACTIVE` واحدة | `PLANNED/ACTIVE/CLOSED` | **موجود (يُوسع بالتواريخ والحالة)** |
| 2 | `AcademicTerm` | فصل زمني (`SEC-04`) | `[academicYearId, type, order]` | مرتبط بالسنة | **أساسي للدرجات والتقويم** |
| 3 | `AcademicOperationLock` | أقفال العمليات 4 (`SEC-04`) | `[termId, operationType]` | سجل تغييرات + استثناء | **أساسي** (يمكن دمجه في جدول/حقل مرتبط بـ `Term`) |
| 4 | `AcademicCalendar` | تقويم المدرسة/الوزارة (`SEC-04/03`) | `[schoolId/ministry, yearId, stageId]` | `DRAFT/PUBLISHED` | **أساسي** |
| 5 | `CalendarEvent` | إجازة، تعليق، اختبار (`SEC-04`) | `[calendarId, date, type]` | لا يُحذف بعد النشر | **أساسي** |
| 6 | `EducationalStage` | مرحلة تعليمية (`SEC-04`) | `[schoolId, code/name]` | أرشفة | **اختياري** (تعطلها المدرسة الصغيرة) |
| 7 | `Grade` | الصف الدراسي (`SEC-04`) | `[schoolId, standardCode/name]` | أرشفة فقط | **موجود (يُربط بـ Stage والرمز الوزاري)** |
| 8 | `Classroom` | الشعبة الإدارية (`SEC-04`) | `[academicYearId, gradeId, name]` | أرشفة فقط (`GAP-047`) | **موجود (تضاف السعة والسمات)** |
| 9 | `EducationalProgram` | برنامج تعليمي (`SEC-04`) | `[schoolId, code]` | أرشفة | **دمج كسمة/تصنيف** ما لم تتعدد البرامج |
| 10 | `AcademicTrack` | مسار تعليمي (`SEC-04`) | `[schoolId, code]` | أرشفة | **دمج كسمة/تصنيف** على الصف والشعبة |
| 11 | `LearningGroup` | مجموعة مختبر/اختياري (`SEC-04`) | `[classroomId/termId, name]` | أرشفة | **اختياري** (للمختبرات والاختيارية) |
| 12 | `Room` | القاعة/المختبر المادي (`SEC-04`) | `[schoolId, code/name]` | أرشفة | **اختياري** (لمنع تداخل المختبرات) |
| 13 | `Shift` | فترة دوام صباحي/مسائي (`SEC-04`) | `[schoolId, code]` | أرشفة | **دمج كقيمة Enum/سمة** في `BellSchedule` و`Classroom` |
| 14 | `Subject` | المادة القياسية (`SEC-04`) | `[schoolId, code/name]` | أرشفة فقط (`GAP-048`) | **موجود (يُمنع حذفه مع السجلات)** |
| 15 | `Course` | مقرر المادة لصف/مسار (`SEC-04`) | `[subjectId, gradeId, track]` | أرشفة | **اختياري** (المدرسة البسيطة تربط `Subject` مباشرة) |
| 16 | `CurriculumVersion` | إصدار المنهج (`SEC-04`) | `[curriculumId, version]` | تاريخي لحماية الشهادات | **اختياري / مهم للمناهج المتغيرة** |
| 17 | `StudyPlan` | الخطة الدراسية (`SEC-04`) | `[academicYearId, gradeId, track]` | `DRAFT/APPROVED/PUBLISHED` | **أساسي للتخطيط والنصاب** |
| 18 | `StudyPlanItem` | بنود الخطة وحصصها (`SEC-04`) | `[studyPlanId, subject/courseId]` | يتبع الخطة | **أساسي مع `StudyPlan`** |
| 19 | `TeacherSubjectAssignment` | إسناد المعلم (`SEC-04`) | `[schoolId, teacherId, classroomId, subjectId, startDate]` | `startDate/endDate` | **موجود (يُوسع بالتاريخ والنصاب)** |
| 20 | `TeacherAvailability` | عدم توفر المعلم (`SEC-04`) | `[schoolId, teacherId, day, time]` | حسب الفصل/السنة | **اختياري (للجدولة والجزئي)** |
| 21 | `AdvisorAssignment` | تكليف رائد الفصل (`SEC-04`) | رائد أساسي نشط واحد للشعبة | `startDate/endDate` | **مهم (بدلاً من `homeroomTeacherName`)** |
| 22 | `BellSchedule` | قالب التوقيت (`SEC-04`) | `[schoolId, name, shift]` | إصدارات | **أساسي (يحسن `periodsJson`)** |
| 23 | `BellScheduleVersion` | نسخة قالب التوقيت (`SEC-04`) | `[bellScheduleId, version]` | `effectiveDate` | **أساسي مع `BellSchedule`** |
| 24 | `Period` | الحصة/الفسحة بالقالب (`SEC-04`) | `[versionId, dayOfWeek, order]` | يتبع النسخة | **أساسي مع `BellScheduleVersion`** |
| 25 | `TimetableVersion` | إصدار الجدول (`SEC-04`) | لا يتداخل منشوران لنفس النطاق | `DRAFT..ARCHIVED` + `effectiveDate` | **أساسي لإدارة النسخ والنشر** |
| 26 | `TimetableSlot` | خانة الحصة (`SEC-04`) | منع تعارض المعلم/الشعبة/القاعة | يتبع `TimetableVersion` | **موجود (يربط بـ `TimetableVersion`)** |
| 27 | `SchedulingConstraint` | قيود الجدولة (`SEC-04`) | `[schoolId, constraintCode]` | يتبع السياسة | **للجدولة المساعدة/الآلية** |
| 28 | `SchedulingJob` | مهمة التوليد الآلي (`SEC-04`) | `[schoolId, jobId]` | سجل نتائج وتشخيص | **مؤجل لحين اعتماد محرك آلي** |
| 29 | `DailyTimetableOverride` | التعديل اليومي والبدلاء (`SEC-04`) | `[schoolId, slotId, date]` | تاريخي لا يمس الأصل | **مهم للتشغيل اليومي** |
| 30 | `ActualLesson` | توثيق التنفيذ الفعلي (`SEC-04/06`) | `[slotId/overrideId, date]` | تاريخي | **اختياري (مرتبط بسجل الدروس)** |
| 31 | `RolloverJob` | مهمة الترحيل السنوي (`SEC-04/05`) | `idempotencyKey` | سجل دفعات وحالات | **أساسي للترحيل الكبير** |
| 32 | `PolicyVersion` | نسخ ولقطات السياسات (`SEC-11/04/05`) | `[schoolId/ministry, key, version]` | أرشيف دائم | **أساسي عبر كل القطاعات** |

---

## 3. مخططات ER المفاهيمية المقترحة (`TO-BE` مقسمة للوضوح)

- **التمييز بين `Curriculum` و`CurriculumVersion` و`Course` و`StudyPlan`:**
  - `Curriculum` (الإطار المنهجي العام مثل الوطني/الدولي) و`CurriculumVersion` (الإصدار السنوي المعتمد) يمكن دمجهما في كيان واحد بسيط عند البداية، بينما يظل `StudyPlan` (الخطة الأسبوعية للجدولة) أساسياً ومستقلاً. أما `Course` (المقرر المخصص لصف/مسار) فيحتاج تمثيلاً مستقلاً فقط في المدارس متعددة البرامج والمسارات أو الاختيارية، بينما يكفي ربط `Subject` مباشرة في المدارس البسيطة.

### أ. مخطط الهيكل الزمني والتعليمي والمناهج

```mermaid
erDiagram
    AcademicYear ||--o{ AcademicTerm : "يضم"
    AcademicTerm ||--o{ AcademicOperationLock : "أقفال"
    AcademicYear ||--o{ AcademicCalendar : "تقويم"
    AcademicCalendar ||--o{ CalendarEvent : "أحداث"
    EducationalStage |o--o{ Grade : "تضم اختيارياً"
    Grade ||--o{ Classroom : "شعب"
    Room |o--o{ Classroom : "قاعة أساسية اختيارياً"
    Grade ||--o{ StudyPlan : "خطة"
    StudyPlan ||--o{ StudyPlanItem : "مقررات"
    Subject ||--o{ StudyPlanItem : "مادة"
```

### ب. مخطط الإسناد والجدول والتشغيل اليومي والتكامل مع `SEC-05`

```mermaid
erDiagram
    BellSchedule ||--o{ BellScheduleVersion : "نسخ"
    BellScheduleVersion ||--o{ Period : "حصص"
    TimetableVersion ||--o{ TimetableSlot : "حصص أسبوعية"
    BellScheduleVersion ||--o{ TimetableVersion : "توقيت"
    TimetableSlot ||--o{ DailyTimetableOverride : "استثناء يومي"
    DailyTimetableOverride ||--o| ActualLesson : "تنفيذ فعلي"
    Classroom ||--o{ TeacherSubjectAssignment : "تكليفات"
    Classroom ||--o{ AdvisorAssignment : "رواد الفصل"
    Classroom ||--o{ ClassroomHistory_SEC05 : "تسكين SEC-05"
```

**شرح الرسمين:** يوضح المخطط (أ) الطبقة الزمنية والهيكلية والخطط، ويوضح المخطط (ب) طبقة التوقيت والجدول والتشغيل اليومي وربطها الآمن بـ `ClassroomHistory` في `SEC-05`.

---

## 4. استراتيجية الترحيل التدريجي الآمن (`Migration Strategy` — دون تنفيذ حالي)
1. **البيانات القديمة و`Backfill`:** إنشاء `AcademicTerm` افتراضي لكل `AcademicYear` حالية، وتحويل `Classroom.periodsJson` إلى `BellScheduleVersion` أولية، وتحويل `homeroomTeacherId` إلى `AdvisorAssignment` نشطة.
2. **فحص الجداول القديمة قبل النشر (عدم التحويل التلقائي إلى `PUBLISHED`):** لا تُحوَّل حصص `TimetableSlot` القديمة إلى `PUBLISHED` تلقائياً قبل فحص تعارضاتها؛ بل تُحمَّل في `TimetableVersion` بحالة `NEEDS_CONFLICT_REVIEW` (أو `DRAFT`) للمدارس التي تحتوي تعارضات، ولا تُنشر إلا بعد فحص السلامة والمراجعة الإدارية.
3. **السجلات التي لا يمكن مطابقتها:** السجلات النصية القديمة مثل `TimetableSlot.teacherName` التي لا تقابل `teacherUserId` تُعلَّم في تقرير مراجعة (`UnmatchedTeacherReview`) ليطابقها مدير المدرسة يدوياً دون حذفها.
4. **منع فقدان البيانات والتوافق الخلفي والتراجع الآمن (`Rollback`):** إزالة `onDelete: Cascade` من `Classroom` و`Subject` واستبدالها بـ `Restrict` + الأرشفة. **ملاحظة حاسمة:** استعادة `Database Snapshot` وحدها **ليست استراتيجية تراجع كافية** إذا أُنشئت معاملات جديدة بعد الترحيل؛ بل يجب اعتماد: (أ) احتفاظ مزدوج متوافق خلفياً (`Dual-Read/Feature Flag`)، و(ب) سكربتات تراجع تعويضية (`Compensating Rollback Scripts`) تحافظ على المعاملات الجديدة المنشأة بعد الترحيل.
