# الدليل المعماري والتشغيلي: قطاع التنظيم الأكاديمي (`SEC-04`)

> **حالة التوثيق:** **مكتمل بجميع ملفاته الثمانية عشر (`00` – `17`)** والمراجعة النهائية.  
> **تنبيه حوكمة حاسم:** اكتمال هذا التوثيق يعني اكتمال **التحليل والتصميم المفاهيمي فقط**؛ **ولا يعني اعتماد المتطلبات نهائياً أو بدء التنفيذ البرمجي** قبل مراجعة صاحب المشروع واعتماد القرارات المعلقة.  
> **المرجع التحليلي السابق:** [التحليل المرجعي العميق لقطاع `SEC-04`](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-04-academic-management/00-README.md) | **القطاع المترابط:** [دليل قطاع شؤون الطلاب `SEC-05`](../SEC-05-student-affairs/00-README.md)

---

## 1. الملخص التنفيذي والقرارات الرئيسية المطلوب اعتمادها

يمتلك نظامنا الحالي نواة عملية للسنوات والصفوف والشعب والمواد وإسناد المعلمين وجدول `Drag-and-Drop` ومعالج الترحيل السنوي، لكنه يواجه **أربعة تحديات جوهرية** تتطلب قرارات واضحة قبل التطوير:

1. **إصلاحات الأمان وسلامة البيانات قبل الإنتاج (`DEC-04-09`):** إزالة `Cascade Delete` من `Classroom` و`Subject` (`GAP-047`, `GAP-048`)، التحقق من تبعية `gradeId` (`GAP-040`)، إلغاء المطابقة النصية لأسماء المعلمين (`GAP-046`, `GAP-049`)، فرض تعارضات الجدول بالخادم (`GAP-015`)، سياسة واختبارات عرض الجدول (`GAP-039`)، وشمول `REPEATING` بالترحيل (`GAP-037`).
2. **القرارات المعمارية (`DEC-04-01`, `DEC-04-03`, `DEC-04-05`, `DEC-04-06`):** إضافة `AcademicTerm` مع 4 `Operation Locks`، و`EducationalStage` اختيارية، والانتقال الآمن من `periodsJson` إلى `BellSchedule` (`SSOT`)، وفصل `Planned` عن `DailyOverride` عن `ActualLesson`.
3. **قرارات المنتج والنطاق (`DEC-04-02`, `DEC-04-04`, `DEC-04-07`, `DEC-04-08`):** إضافة `AcademicCalendar`، حسم المواد الاختيارية (`UNK-06`)، المسار المرحلي للجدولة (`Manual + Assisted` ← استيراد `FET/aSc` ← `PoC` لـ `OR-Tools` دون اعتماد محرك الآن)، وحصص البدلاء (`UNK-32`).

---

## 2. المبادئ المعمارية وفهرس الملفات الـ 18 (`00` – `17`)

- **الطبقات الأربع:** (1) الهيكل الزمني، (2) الهيكل التعليمي، (3) المناهج والخطط، (4) التشغيل الأكاديمي.
- **مسار القراءة المقترح:** `01 (النظرة العامة)` ← `02–04 (الزمن والهيكلة)` ← `05–08 (المناهج والخطط والمعلمون)` ← `09–12 (التوقيت والجدول والترحيل)` ← `13–17 (التخصيص والصلاحيات والبيانات والمؤشرات والقرارات)`.

| الملف | العنوان | الحالة | الروابط المباشرة |
| :--- | :--- | :---: | :--- |
| [00-README.md](./00-README.md) | الفهرس والملخص التنفيذي ومسار القراءة | **مكتمل** | يربط جميع ملفات القطاع |
| [01-sector-overview.md](./01-sector-overview.md) | النظرة العامة للقطاع وشجرته الوظيفية وعلاقاته | **مكتمل** | يرتبط بـ `SEC-03, 05, 06, 07, 11` |
| [02-academic-years-terms.md](./02-academic-years-terms.md) | السنوات والفترات، `Operation Locks`، والاستثناء المحدود | **مكتمل** | يرتبط بـ `03`, `12` و`SEC-05, 06` |
| [03-academic-calendar.md](./03-academic-calendar.md) | التقويم الدراسي، الأحداث الجزئية، والأولويات | **مكتمل** | يرتبط بـ `02`, `09` و`SEC-07` |
| [04-academic-structure.md](./04-academic-structure.md) | المراحل، الصفوف، الشعب، المسارات، القاعات، والسعة | **مكتمل** | يرتبط بـ `SEC-05` (`ClassroomHistory`) |
| [05-curriculum-subjects.md](./05-curriculum-subjects.md) | `Subject/Course/CurriculumVersion` وأرشفة المواد | **مكتمل** | يرتبط بـ `04`, `06` و`SEC-06` |
| [06-study-plans.md](./06-study-plans.md) | الخطط الدراسية ومستويات التحقق الأربعة | **مكتمل** | يرتبط بـ `05`, `07`, `10` |
| [07-teacher-assignments-workload.md](./07-teacher-assignments-workload.md) | توزيع المعلمين، الأنصبة، ومنع الاحتساب المزدوج | **مكتمل** | يرتبط بـ `06`, `08`, `10` |
| [08-class-advisors-supervision.md](./08-class-advisors-supervision.md) | رواد الفصول والإشراف (`Role+Permission+Scope+Condition`) | **مكتمل** | يرتبط بـ `04`, `07` و`SEC-02, 03` |
| [09-bell-schedules-shifts.md](./09-bell-schedules-shifts.md) | قوالب التوقيت (`BellSchedule`)، `SSOT`، والفترات | **مكتمل** | يرتبط بـ `03`, `04`, `10` |
| [10-timetable-management.md](./10-timetable-management.md) | إدارة الجدول (`Planned/Override/Actual`) والنشر | **مكتمل** | يرتبط بـ `07`, `09`, `11` و`SEC-08` |
| [11-scheduling-rules-optimization.md](./11-scheduling-rules-optimization.md) | مستويات الجدولة الـ 5، القيود، ومقارنة البدائل و`PoC` | **مكتمل** | `OR-Tools`, `FET`, `Assisted` |
| [12-academic-rollover.md](./12-academic-rollover.md) | الترحيل السنوي (`Atomic/Batch`, `RolloverJob`, `Idempotency`) | **مكتمل** | يرتبط بـ `02`, `04` و`SEC-05, 06` |
| [13-customization-governance.md](./13-customization-governance.md) | التخصيص الشامل (17 مجالاً) و`PolicyVersion/Snapshot` | **مكتمل** | يرتبط بـ `SEC-05/10` و`SEC-11` |
| [14-roles-permissions-integrations.md](./14-roles-permissions-integrations.md) | مصفوفات الصلاحيات (`AS-IS/TO-BE`)، `RACI`، والتكامل | **مكتمل** | يرتبط بـ `SEC-01`–`SEC-11` |
| [15-data-model.md](./15-data-model.md) | نموذج البيانات (`AS-IS` و32 مفهوماً `TO-BE`) والترحيل | **مكتمل** | مرجع `schema.prisma` |
| [16-reports-indicators.md](./16-reports-indicators.md) | 16 مؤشراً أكاديمياً (`Planned/Scheduled/Delivered`) | **مكتمل** | يرتبط بـ `06, 07, 10, 12` |
| [17-gaps-decisions.md](./17-gaps-decisions.md) | سجل الفجوات والقرارات النهائي وإصلاحات ما قبل الإنتاج | **مكتمل** | يربط `GAP`, `UNK`, `DEC`, `FN` |

---

## 3. نتائج المراجعة النهائية لقطاع `SEC-04`
- **اكتمال الملفات والروابط:** جميع الملفات الـ 18 (`00`–`17`) مكتملة باستخدام روابط نسبية متوافقة مع Obsidian وGitHub، مع **صفر (`0`)** روابط `file:///` مطلقة.
- **الاتساق المعماري:** توافق تام مع نماذج `SEC-05` المقترحة (`StudentEnrollment`, `ClassroomHistory`, `AcademicOutcome`, `PolicyVersion`, `Rollover`)، وفصل صارم بين `SUPERVISOR` الداخلي والمشرف التربوي الخارجي.
- **الحكم المنهجي:** جميع القرارات مصنفة كـ `Proposed` أو `Needs Verification` أو `Deferred` (صفر قرارات `Accepted` قبل موافقة صاحب المشروع).
