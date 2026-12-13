# 02 — تحليل الأنظمة المرجعية الثمانية للتنظيم الأكاديمي والجدول

> **تاريخ الاطلاع على المصادر:** 2026-12-12  
> **منهجية التحقق:** الاعتماد على الوثائق الرسمية، ومراكز المساعدة، والمستودعات مفتوحة المصدر، والتمييز الصارم بين الحقائق المثبتة والمعلومات غير المتاحة علناً.

---

## 1. جدول المصادر المباشرة المعتمدة

| النظام | التصنيف | الروابط الرسمية المباشرة |
| :--- | :--- | :--- |
| **1. PowerSchool (PowerScheduler)** | تجاري مغلق المصدر | [جدولة المعلمين والقيود](https://ps.powerschool-docs.com/pssis-admin/latest/teacher-scheduling-information) \| [PowerSchool Docs](https://ps.powerschool-docs.com/pssis-admin/latest/powerschool-sis-23-5-0-0) |
| **2. Fedena** | مفتوح المصدر (`RoR`) + تجاري | [دليل إنشاء الجدول في Fedena](https://support.fedena.com/support/solutions/articles/217263-how-can-i-create-a-timetable-) \| [مستودع GitHub](https://github.com/projectfedena/fedena) |
| **3. OpenEduCat** | مفتوح المصدر (`Odoo`) | [توثيق جلسات الجدول (عربي)](https://doc.openeducat.org/18.0/ar/applications/timetable/timetable-sessions.html) \| [توثيق قيود الجدول](https://doc.openeducat.org/19.0/fr/applications/timetable/constraint.html) \| [مستودع GitHub](https://github.com/openeducat/openeducat_erp) |
| **4. Skyward Qmlativ** | تجاري مغلق المصدر | [وثائق Skyward Scheduling الرسمية](https://www.skyward.com/products/student-information-system/office-and-administration/scheduling) |
| **5. aSc Timetables** | برنامج جدولة متخصص مغلق المصدر | [الدليل الرسمي PDF](http://help.asctimetables.com/pdf/asc_timetables_en_P2.pdf) \| [مركز مساعدة EduPage](https://help.edupage.org/?lang_id=1&p=u1/u3/u58/t113) |
| **6. FET Timetabling** | محرك جدولة مفتوح المصدر (`GPL`) | [توثيق FET الرسمي](https://lalescu.ro/liviu/fet/doc/) \| [دليل FET للمبتدئين PDF](https://fetviewer.com/sites/default/files/fetsoftware/FET_Beginner_User_Guide_by_fetviewer_com_v2.pdf) |
| **7. نظام نور السعودي** | حكومي مركزي مغلق المصدر | [دليل خدمة الجدول المدرسي — وزارة التعليم](https://www.moe.gov.sa/ar/services/unified-services-guide/preparingschoolschedule) |
| **8. OpenEMIS** | مفتوح المصدر للوزارات (`CakePHP`) | [الفترات الأكاديمية](https://support.openemis.org/core/en/academic-periods/) \| [البنية التعليمية](https://support.openemis.org/core/en/education-structure/) |

---

## 2. خلاصة الآليات الفعلية في الأنظمة الثمانية

### أ. الأنظمة الشاملة (`PowerSchool`, `Skyward`, `OpenEduCat`, `Fedena`, `OpenEMIS`, `نور`)
1. **الهيكل الهرمي للبنية التعليمية (`OpenEMIS`, `نور`):**
   - `OpenEMIS` يفصل بين `Academic Periods` (السنوات والفصول الدراسية بتواريخ بداية ونهاية) وبين `Education Structure` (النظام التعليمي ← المرحلة ← الصف ← المواد المرتبطة بالصف `Grade Subjects`) مع إمكانية تدوير البنية بين الأعوام.
   - `نظام نور` يربط **الخطة الدراسية (`Study Plan`)** بالمرحلة والصف والمسار، وتُحدد فيها المواد وعدد الحصص الأسبوعية مركزياً، ثم يُنشئ الجدول ويوزع **حصص الانتظار/الاحتياط** على المعلمين.
2. **إدارة المواد والجدول الرئيسي (`PowerSchool`, `Skyward`):**
   - تُدار المقررات في كتالوج (`Course Master`) مع حدود المقاعد والفترات (`Terms: Semesters/Quarters`).
   - يربط `PowerScheduler` كل معلم بقيوده (أقصى حصص متتالية، القاعات المفضلة، أقصى حمل يومي) قبل بناء الجدول.
3. **إدارة الفصول والأنصبة (`Fedena`, `OpenEduCat`):**
   - `OpenEduCat` يستخدم نماذج `op.course`, `op.batch`, `op.subject`, `op.timetable` (التي تمثل جلسة حصة مرتبطة بتاريخ/يوم، أستاذ، قاعة، ومادة).
   - `Fedena` يربط توقيتات الحصص (`Class Timings`) بـ `Batch-Subject-Employee Allocation`، ويمنع تعارض المعلم والقاعة عند التسكين.
   - **[معلومات غير متاحة علناً]:** التفاصيل البرمجية الداخلية لخوارزميات التحسين في `PowerScheduler` و`Skyward Qmlativ` و`نظام نور` و`aSc`.

### ب. محركات الجدولة المتخصصة (`aSc Timetables` و`FET`)
تُعد `aSc` و`FET` المرجع العالمي الأهم لفهم منطق الجدول المدرسي:
1. **القيود الصلبة (`Hard Constraints` — وزن `100%` في `FET`):** قواعد لا يجوز كسرها إطلاقاً؛ وإلا يُعد الجدول باطلاً:
   - لا يدرّس المعلم فصلين في نفس الحصة.
   - لا يستضيف الفصل أو القاعة/المختبر نشاطين في نفس الوقت.
   - عدم تجاوز سعة القاعة.
   - حظر الحصص في أوقات عدم توفر المعلم.
2. **القيود المرنة (`Soft Constraints` — وزن أقل من `100%` في `FET` / `Constraints Relaxation` في `aSc`):** تفضيلات تحسّن جودة الجدول دون إبطاله:
   - تقليل حصص الفراغ (`Gaps/Windows`) للمعلمين.
   - توزيع حصص المادة الواحدة بعدالة على أيام الأسبوع (عدم تكديس الرياضيات في يومين).
   - أقصى حصص متتالية للمعلم (مثلاً 4–5 حصص) لتجنب الإرهاق.
   - مراعاة زمن الانتقال بين مبنيين متباعدين.
3. **منهجية البناء الموصى بها في الوثائق الرسمية:** البدء بالهيكل الأساسي (معلمون، فصول، مواد، أنصبة) بدون قيود إضافية للتأكد من إمكانية الحل رياضياً، ثم إضافة القيود المرنة تدريجياً، واستخدام أداة تشخيص التعارضات عند الفشل.
