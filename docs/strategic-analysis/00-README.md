# مشروع التحليل الشامل لمنظومة الإدارة التعليمية ERP

> **نطاق المستند:** فهرس التقارير المرجعي ومنهجية التتبع الموحدة (Unified Traceability System).  
> **الحالة الحالية:** تم إنجاز المراحل 1 و2 و3، وبدأنا **المرحلة 3.5 (التحليل المرجعي العميق للعمليات وقواعد العمل)** بإنجاز القطاع التجريبي الأول (`SEC-05` شؤون الطلاب والقبول)، وبانتظار مراجعتك واعتمادك قبل الانتقال إلى القطاع التالي.

---

## 1. نبذة عن المشروع وأهدافه

يهدف هذا المشروع إلى إجراء دراسة تحليلية شاملة لنظام إدارة المدارس الحالي (`school-saas`)، تمهيداً لتطويره من نظام لإدارة مدرسة واحدة أو عدة مدارس مستقلة إلى **منظومة تعليمية متكاملة** تعمل على ثلاثة مستويات:
1. **مستوى المدرسة (School Level):** العمليات اليومية الأكاديمية والإدارية والمالية والتواصل.
2. **مستوى الإدارة التعليمية / مكتب التربية (District / Directorate Level):** الإشراف الميداني على مجموعة مدارس جغرافياً أو إدارياً.
3. **مستوى وزارة التربية والتعليم (Ministry Level):** الحوكمة المركزية، السياسات الموحدة، الإحصاءات الوطنية، والرقابة.

---

## 2. منهجية التوثيق والتمييز المعرفي

تلتزم جميع تقارير هذا المجلد بالفصل الصارم بين أربعة أنواع من المعلومات:
- **[حقيقة مثبتة]:** معلومة مستخرجة مباشرة من الكود المصدري، أو مخطط قاعدة البيانات (`schema.prisma`)، أو ملفات الاختبار، أو الواجهات، مع ذكر مسار الملف الدقيق.
- **[استنتاج تحليلي]:** قراءة هندسية أو إدارية مبنية على ربط الحقائق المثبتة (مثل أثر غياب صلاحية معينة أو تكرار منطق برمجي).
- **[معلومة مجهولة]:** حقيقة إدارية أو تنظيمية أو تشريعية لا يمكن حسمها من الكود (مثل: من يعتمد نقل الطالب بين مدرستين؟ ما هي لائحة الدرجات الوزارية المعتمدة؟)، وتُرحّل إلى سجل المعلومات المجهولة وأدلة المقابلات.
- **[مقترح مبدئي]:** فكرة للتحسين (تُؤجّل التوصيات التفصيلية للمراحل اللاحقة بعد التحليل المرجعي وتحليل الفجوات).

---

## 3. نظام المعرفات الموحد (Unified ID System)

لضمان الترابط الكامل بين الخريطة الهرمية، الفجوات، المعلومات المجهولة، وأسئلة المقابلات، تُستخدم المعرفات التالية في جميع التقارير:

| نوع العنصر | صيغة المعرف | مثال | الوصف |
| :--- | :--- | :--- | :--- |
| **القطاع (Sector)** | `SEC-XX` | `SEC-05` | قطاع شؤون الطلاب وأولياء الأمور والقبول |
| **الوظيفة (Function)** | `FN-XX.YY` | `FN-05.01` | الوظيفة رقم `01` داخل القطاع `SEC-05` |
| **المشكلة / الملاحظة الأولية (Finding)** | `FND-XX` | `FND-01` | مشكلة تقنية أو تشغيلية مرصودة في المرحلة الأولى |
| **المعلومة المجهولة (Unknown)** | `UNK-XX` | `UNK-01` | نقطة تحتاج تحقّقاً من أصحاب المصلحة |
| **الفجوة (Gap)** *(المرحلة 3)* | `GAP-XX` | `GAP-01` | تُنشأ في المرحلة الثالثة وتربط بـ `FN` |
| **السؤال (Question)** *(المرحلة 5)* | `Q-XX` | `Q-01` | يُنشأ في المرحلة الخامسة ويربط بـ `GAP` و`UNK` |

### حالات الوظائف المعتمدة في المرحلة الأولى
- **مكتملة (`Implemented`):** موجودة في قاعدة البيانات والخادم الخلفي (`API`) ومربوطة بالكامل في الواجهة (`admin-web` و/أو `app`).
- **مكتملة جزئياً (`Partially Implemented`):** موجودة في الخادم الخلفي أو قاعدة البيانات، لكنها ناقصة في الواجهة، أو تفتقر إلى تحقق/صلاحية/حدث مرتبط.
- **نواة أولية (`Foundational`):** بنية أساسية موجودة لكنها لا تغطي المتطلبات المؤسسية الكاملة (مثل بوابة الوزارة الحالية).
- **غير مربوطة / معطلة (`Unwired / Dead`):** كود مكتوب في أحد الأطراف لكنه غير مستدعى أو غير معروض للمستخدم.

---

## 4. فهرس الملفات والمخرجات

### ملفات المرحلة الأولى (مكتملة)
1. [00-README.md](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/00-README.md) — فهرس المشروع ومنهجية المعرفات.
2. [02-current-system-analysis.md](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/02-current-system-analysis.md) — التحليل الشامل للنظام الحالي (AS-IS): المكونات، قاعدة البيانات، التطبيقات، الاختبارات، والوثائق السابقة.
3. [03-system-sector-map.md](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/03-system-sector-map.md) — الخريطة الهرمية الكاملة (`القطاع ← القسم ← الوحدة ← الوظيفة ← العملية`) مع مخططات Mermaid والأدلة البرمجية.
4. [04-operational-analysis.md](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/04-operational-analysis.md) — التحليل التشغيلي للعمليات اليومية في المدارس.
5. [05-administrative-analysis.md](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/05-administrative-analysis.md) — التحليل الإداري: الهيكلة، الصلاحيات، الترحيل السنوي، السياسات، والتدقيق.
6. [06-technical-analysis.md](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/06-technical-analysis.md) — التحليل التقني والبرمجي: البنية المعمارية، الأمان، WebSockets، الاختبارات، والمشكلات الأولية.
7. [07-ministry-readiness.md](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/07-ministry-readiness.md) — تقييم جاهزية النظام الحالي للعمل على مستوى الإدارات التعليمية ووزارة التربية والتعليم.

### ملفات المرحلة الثانية (مكتملة)
8. [08-competitor-benchmarking.md](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-competitor-benchmarking.md) — التقرير الرئيسي للتحليل المرجعي العالمي، ومصفوفة المقارنة، ومراجعة المرحلة الأولى.
9. مجلد التقارير الفردية للأنظمة المرجعية (`08-benchmarking/`):
   - [PowerSchool](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-benchmarking/01-powerschool.md) | [Fedena](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-benchmarking/02-fedena.md) | [Skyward](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-benchmarking/03-skyward.md) | [Veracross](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-benchmarking/04-veracross.md) | [OpenEduCat](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-benchmarking/05-openeducat.md) | [OpenEMIS](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-benchmarking/06-openemis.md) | [نظام نور السعودي](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-benchmarking/07-noor-saudi.md) | [Classera](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-benchmarking/08-classera.md) | [UNESCO EMIS](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/08-benchmarking/09-unesco-emis.md)

### ملفات المرحلة الثالثة (مكتملة)
10. مجلد تحليل الفجوات الشامل (`09-gap-analysis/`):
    - [الملخص التنفيذي المبسط](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/00-executive-summary.md)
    - [سجل الفجوات الموحد (`GAP-001` – `GAP-034`)](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/01-unified-gap-register.md)
    - [مصفوفة الأولويات والمخاطر](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/02-priority-and-risk-matrix.md)
    - [مصفوفة العلاقات بين القطاعات](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/03-cross-sector-dependencies.md)
    - [سجل المعلومات المجهولة المحدث (`UNK-01` – `UNK-28`)](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/04-updated-unknowns-register.md)
    - [بنك أسئلة المقابلات الأولي (`Q-001` – `Q-024`)](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/05-preliminary-interview-bank.md)
    - [قائمة الوثائق المطلوب جمعها](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/06-documents-to-collect.md)
    - تقارير القطاعات التفصيلية (`09-gap-analysis/sectors/`): [SEC-01](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-01-platform.md) | [SEC-02](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-02-identity-rbac.md) | [SEC-03](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-03-ministry.md) | [SEC-04](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-04-academic.md) | [SEC-05](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-05-students.md) | [SEC-06](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-06-academics-grading.md) | [SEC-07](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-07-attendance.md) | [SEC-08](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-08-communication.md) | [SEC-09](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-09-finance.md) | [SEC-10](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-10-transport.md) | [SEC-11](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09-gap-analysis/sectors/sec-11-customization.md)

### ملفات المرحلة 3.5 (قيد التنفيذ — القطاع التجريبي الأول مكتمل)
11. مجلد التحليل المرجعي العميق للعمليات وقواعد العمل (`09.5-deep-workflow-benchmarking/`):
    - [قطاع شؤون الطلاب والقبول والتسجيل (`SEC-05`)](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/docs/strategic-analysis/09.5-deep-workflow-benchmarking/sec-05-students-admissions.md)

### ملفات المراحل القادمة (مخططة — بانتظار اعتماد المرحلة 3.5)
- `01-executive-summary.md` — الملخص التنفيذي الشامل (يُستكمل بعد اكتمال المراحل).
- `10-stakeholder-analysis.md` — المرحلة الرابعة: تحليل أصحاب المصلحة.
- `10-stakeholder-analysis.md` — المرحلة الرابعة: تحليل أصحاب المصلحة.
- `11-unknowns-register.md` — المرحلة السادسة: سجل المعلومات المجهولة الموحد.
- `12-interview-guides/` — المرحلة الخامسة: أدلة المقابلات المستقلة لكل فئة.
- `13-interview-response-template.md` — المرحلة الخامسة: نموذج توثيق وتحويل إجابات المقابلات إلى متطلبات.
- `14-preliminary-recommendations.md` — التوصيات الأولية وخارطة الطريق المقترحة.
