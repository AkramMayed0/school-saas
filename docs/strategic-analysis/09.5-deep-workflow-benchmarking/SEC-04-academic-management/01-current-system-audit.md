# 01 — تدقيق الوضع الحالي لقطاع الإدارة والتنظيم الأكاديمي (`AS-IS Audit`)

> **تاريخ الفحص المباشر للكود:** 2026-12-12  
> **نطاق الفحص:** `schema.prisma`, `school-admin.controller.ts`, `school-admin.service.ts`, `school-admin.dto.ts`, `roles.guard.ts`, `access-scope.service.ts`, `AcademicStructurePanel.tsx`, `ClassroomDetailDrawer.tsx`, `TimetablePanel.tsx`, `TimetableModals.tsx`, `MyStudentsPanel.tsx`, `AcademicScreen.tsx`, و`apps/api/test/`.

---

## 1. جرد المكونات والوظائف في الطبقات كافة

| المفهوم / الوظيفة | الحالة | الأدلة ومسارات الملفات | ما هو موجود وما ينقصه |
| :--- | :---: | :--- | :--- |
| **السنوات الدراسية (`AcademicYear`)** | **موجود** | [schema.prisma](../../../../apps/api/prisma/schema.prisma#L228-L241), [school-admin.service.ts](../../../../apps/api/src/core/school-admin/school-admin.service.ts#L592-L627) | إنشاء وتفعيل سنة حالية (`isCurrent`). **النقص:** حقلا `startDate/endDate` موجودان في المخطط لكنهما غائبان عن `CreateAcademicYearDto`، ولا يوجد قيد يمنع تكرار الاسم أو إغلاق السنة نهائياً. |
| **الفصول الدراسية (`Academic Terms`)** | **غير موجود** | غير موجود في `schema.prisma` | الفصول/الفترات غير ممثلة ككيان أكاديمي مستقل (يوجد فقط نص حر `term` في `ExamGrade` وإعدادات JSON في `gradingConfig` ضمن `SEC-06`). |
| **التقويم والإجازات (`Academic Calendar`)** | **غير موجود** | غير موجود في `schema.prisma` | لا توجد أيام إجازات أو فعاليات أو أيام استثنائية مرتبطة بالتحضير أو الجدول. |
| **المراحل التعليمية (`Educational Stages`)** | **غير موجود** | غير موجود في `schema.prisma` | يوجد `Grade` مباشرة دون تجميع في مراحل (ابتدائي/متوسط/ثانوي). |
| **الصفوف (`Grades`)** | **موجود جزئياً** | [schema.prisma#L243-L254](../../../../apps/api/prisma/schema.prisma#L243-L254), `createGrade` (`#L896`) | إنشاء وعرض مرتب بـ `order`. **النقص:** لا توجد نقاط نهاية لتعديل أو حذف الصف (`PATCH/DELETE`)، ولا رموز معيارية للوزارة. |
| **الفصول/الشعب (`Classrooms`)** | **موجود** | [schema.prisma#L256-L280](../../../../apps/api/prisma/schema.prisma#L256-L280), [ClassroomDetailDrawer.tsx](../../../../apps/admin-web/src/components/features/academic/ClassroomDetailDrawer.tsx) | إنشاء/تعديل/حذف وتسكين طلاب. **النقص:** لا توجد سعة قصوى (`capacity`)، و`updateClassroom` (`#L929`) لا يتحقق من تبعية `gradeId` الجديد لنفس `schoolId`. |
| **المواد (`Subjects`)** | **موجود جزئياً** | [schema.prisma#L282-L293](../../../../apps/api/prisma/schema.prisma#L282-L293), `list/create/delete` (`#L2479-L2501`) | إنشاء/عرض/حذف. **النقص:** لا يوجد قيد يمنع تكرار اسم المادة بالمدرسة، ولا تعديل، ولا ربط بالصفوف أو عدد الحصص الأسبوعية. |
| **المناهج والخطط (`Curriculum / Study Plans`)** | **غير موجود** | غير موجود في `schema.prisma` | لا يوجد ربط بين الصف والمواد المقررة عليه، ولا خطة حصص أسبوعية أو مواد إجبارية/اختيارية. |
| **إسناد المعلمين (`TeacherSubjectAssignment`)** | **موجود** | [schema.prisma#L295-L310](../../../../apps/api/prisma/schema.prisma#L295-L310), [MyStudentsPanel.tsx](../../../../apps/admin-web/src/components/features/modules/MyStudentsPanel.tsx) | ربط المعلم بفصل ومادة (`unique` مركب)، يتحقق من عضوية المعلم ونطاق المشرف الداخلي. **النقص:** لا يحسب نصاب المعلم الأسبوعي أو الحد الأقصى للحصص. |
| **رواد الفصول والمشرفون (`Homeroom / Supervisors`)** | **موجود** | `Classroom.homeroomTeacherId/Name`, `SupervisorScope` | تعيين رائد فصل في `Classroom`، وتحديد نطاق `SUPERVISOR` الداخلي. **النقص:** التطابق في `AcademicStructurePanel` يتم أحياناً عبر `fullName`، و`SupervisorScope` لا يغطي المشرف التربوي الخارجي. |
| **الترحيل الأكاديمي (`Academic Rollover`)** | **موجود جزئياً** | `rolloverAcademicYear` (`#L653-L894`), [AcademicStructurePanel.tsx](../../../../apps/admin-web/src/components/features/academic/AcademicStructurePanel.tsx#L760-L1018) | ينسخ الفصول ويرحّل الطلاب `ACTIVE` فقط. **النقص:** لا ينسخ `Classroom.customFields` أو `TimetableSlot` أو `TeacherSubjectAssignment`، ويسقط طلاب `REPEATING` (`GAP-037`). |
| **الاختبارات الآلية (`Tests`)** | **غير موجود** | `apps/api/test/*.spec.ts` | **صفر اختبارات** لأي من وظائف `SEC-04` (سنوات، صفوف، فصول، جدول، إسناد، ترحيل). |

---

## 2. التشريح العميق لوحدة الجدول الدراسي (`Timetable Audit`)

### أ. التخزين وبنية البيانات
- **مواعيد الحصص (`Periods`):** مخزنة كنص JSON خام في `Classroom.periodsJson` (`PATCH /school-admin/classrooms/:id/periods`) دون تحقق هيكل JSON في الخادم، وتُحلل في الواجهة (`TimetablePanel.tsx#L120-L132`) مع افتراضي 7 حصص + استراحة. **الأثر:** إذا اختلف توقيت الحصص بين فصلين، لا تمنع قاعدة البيانات ذلك، لكنها تعقّد فحص تداخل المعلمين!
- **الحصص (`TimetableSlot`):** تخزن `classroomId`, `subjectId`, `teacherUserId?`, `teacherName?`, `dayOfWeek` (`0..6` في DTO مقابل تعليق `0=Sat..4=Wed` في المخطط)، `startTime`, `endTime`, `room?`.

### ب. واجهة السحب والإفلات (`Drag and Drop`) والأداء
- في [TimetablePanel.tsx](../../../../apps/admin-web/src/components/features/timetable/TimetablePanel.tsx#L293-L347)، تُستخدم واجهة HTML5 Native Drag-and-Drop لنقل مادة (`subject`) أو حصة (`slot`):
  - إفلات حصة على خلية مشغولة ← يستدعي `POST /school-admin/timetable/swap`.
  - إفلات حصة على خلية فارغة ← يستدعي `PATCH /school-admin/timetable/:id`.
  - إفلات مادة على خلية ← `POST` أو `PATCH`.
- **الأداء (`Performance`):** تجلب الواجهة **كل حصص المدرسة دفعة واحدة** (`GET /school-admin/timetable` بدون `classroomId`) في `allSlots`، وتنفذ `allSlots.find(...)` داخل حلقة رسم الخلايا (`L554-L560`)، وهو نمط بطيء في المدارس الكبيرة ذات عشرات الفصول.

### ج. ثغرات التعارضات والصلاحيات في الجدول (`Critical Findings`)
1. **انعدام فحص التعارضات في الخادم:** `createTimetableSlot` (`#L2535`), `updateTimetableSlot` (`#L2571`), و`swapTimetableSlots` (`#L2609`) **لا تفحص**:
   - تداخل أوقات نفس المعلم في فصلين مختلفين.
   - تداخل حصتين لنفس الفصل أو نفس القاعة (`room`).
   - كون `startTime < endTime`، أو كون `teacherUserId` عضواً نشطاً بالمدرسة.
   - `UpdateTimetableSlotDto` لا يحتوي أصلاً على `teacherUserId` (`#L613-L639`).
   - `swapTimetableSlots` لا يتحقق أن الحصتين تتبعان نفس الفصل أو أن التبديل لا يخلق تعارضاً.
2. **قصور فحص التعارض في الواجهة:** دالة `findTeacherConflict` (`L139-L172`) تفحص تطابق **الاسم النصي `teacherName` فقط** (وليس `teacherUserId`)، وتُظهر تحذيراً أحمر فقط **دون منع الحفظ**، كما أن السحب والإفلات يتجاوز التحذير مباشرة!
3. **سياسة الوصول وعزل البيانات في `GET /school-admin/timetable`:** نقطة النهاية (`L532-L546`) متاحة لجميع الأدوار الستة داخل نفس المدرسة (معزولة بـ `schoolId` عبر `RolesGuard`) دون تقييد `AccessScopeService`؛ لذا يجب التحقق من سياسة الوصول المطلوبة للجدول (هل يرى الطالب/المعلم فصوله فقط أم جميع فصول مدرسته؟) قبل تصنيف الاطلاع الداخلي كثغرة، مع الحفاظ الصارم على عزل المدارس.
4. **غياب `@RequirePermission`:** جميع مسارات السنوات والصفوف والفصول والمواد والجدول تتحقق من `@Roles(SCHOOL_ADMIN, VICE_PRINCIPAL)` فقط دون `@RequirePermission('academic.manage')` (`GAP-004`).
