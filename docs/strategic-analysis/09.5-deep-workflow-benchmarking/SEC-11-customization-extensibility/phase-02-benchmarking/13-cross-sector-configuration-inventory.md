# 13 — سجل التخصيص المصحح والمستكمل عبر القطاعات (`Cross-Sector Configuration Inventory`)

> **قواعد الدقة والتصنيف:**
> 1. **الحفاظ على المعرفات الأصلية** دون إعادة ترقيم أو اختراع معرفات غير موجودة في المصادر.
> 2. **فصل النوع:** `CFG` (إعداد تخصيص) | `RULE` (قاعدة عمل) | `CONSTRAINT` (قيد سلامة بيانات) | `FEATURE` (وظيفة/ميزة). **ليست كل `FEATURE` أو `RULE` أو `CONSTRAINT` إعداداً قابلاً للتخصيص**.
> 3. **تفكيك المفاتيح المجمعة:** الإعدادات المجمعة حالياً (مثل مفاتيح `enableInitialPayment*` الأربعة و`studentPolicyConfig` ذي المفاتيح العشرة) يجب تفكيكها إلى مفاتيح ذرية عند تسجيلها في السجل الموحد، مع فصل **إعدادات المدرسة** عن **تفضيلات المستخدم (`User Preferences`)**.
> 4. **فصل الحالة الفعلية:** `Stored+Enforced` (مخزن ومطبق) | `Stored-Only` (مخزن بلا تطبيق كامل) | `Code-Only` (بلا واجهة) | `Proposed` (مقترح بالوثائق).

## 1. قطاع الإدارة الأكاديمية (`SEC-04` — `17` معرفاً: `CFG-04-01` إلى `CFG-04-17`)
*المصدر: [SEC-04 13-customization-governance.md](../../../../system-blueprint/SEC-04-academic-management/13-customization-governance.md)*

| Original ID | الاسم المختصر | التصنيف | الحالة الفعلية | النطاق / الحاجة لمنصة `SEC-11` |
| :--- | :--- | :---: | :---: | :--- |
| `CFG-04-01` | السنوات الدراسية (`PLANNED/ACTIVE/CLOSED`) | `CFG + RULE` | جزئي (`AcademicYear` بلا حالات كاملة) | يخص `SEC-04` |
| `CFG-04-02` | الفصول الأكاديمية المرنة (`AcademicTerm`) | `CFG` | `Proposed` (نص حر حالياً) | يخص `SEC-04` |
| `CFG-04-03` | أقفال العمليات المستقلة (4 أقفال) | `RULE` | `Proposed` | يخص `SEC-04` (+ آلية `Lock` مشتركة) |
| `CFG-04-04` | التقويم الدراسي والأحداث المانعة/الإعلامية | `CFG` | `Proposed` | يخص `SEC-04` |
| `CFG-04-05` | المراحل والصفوف والشعب (`Stage`) | `CFG` | جزئي (`Grade/Classroom`) | يخص `SEC-04` |
| `CFG-04-06` | البرامج والمسارات (`Program/Track/Gender`) | `FEATURE` | جزئي (`genderTrack` فقط) | يخص `SEC-04/05` |
| `CFG-04-07` | السعة الاستيعابية للشعبة والقاعة | `CONSTRAINT` | `Proposed` | يخص `SEC-04` |
| `CFG-04-08` | المناهج والمواد (`CurriculumVersion`) | `CFG + RULE` | جزئي (`Subject`) | يخص `SEC-04` |
| `CFG-04-09` | الخطط الدراسية (`StudyPlan`) | `CFG` | `Proposed` | يخص `SEC-04` |
| `CFG-04-10` | الأنصبة التدريسية | `CFG + RULE` | `Proposed` | يخص `SEC-04` |
| `CFG-04-11` | رواد الفصول والإشراف الداخلي | `CFG` | جزئي (`homeroomTeacherId`) | مشترك مع `SEC-11` (`Assignment`) |
| `CFG-04-12` | قوالب التوقيت (`BellSchedule` & `Shifts`) | `CFG` | جزئي (`periodsJson`) | يخص `SEC-04` |
| `CFG-04-13` | قواعد الجدولة (`Hard Core` & `Soft`) | `CONSTRAINT + CFG` | جزئي (فحص نصي بالواجهة) | `Hard` داخل `SEC-04` |
| `CFG-04-14` | دورات نشر الجدول والموافقات | `CFG` | `Proposed` (نشر مباشر حالياً) | مشترك (`Approval Templates` في `SEC-11`) |
| `CFG-04-15` | التشغيل اليومي والبدلاء (`DailyOverride`) | `FEATURE` | `Proposed` | يخص `SEC-04` |
| `CFG-04-16` | الترحيل السنوي (`Rollover`) | `RULE + CFG` | جزئي (`ACTIVE` فقط `GAP-037`) | يخص `SEC-04/05` |
| `CFG-04-17` | الحقول المخصصة للشعب (`Classroom.customFields`) | `CFG` | **`Stored-Only`** (لا يستخدم `CustomFieldsService`) | **مشترك (`SEC-11` `CustomFields`)** |

---

## 2. قطاع شؤون الطلاب (`SEC-05` — الإعدادات الفعلية المستخرجة من الكود ومحاور `10-customization-policies.md`)

*(لا تُعامل المحاور الـ 12 كإعداد واحد؛ بل تُستخرج الإعدادات الفعلية الموجودة في `packages/shared/src/enrollment.ts` و`student-policy.ts` بأسمائها الأصلية، مع ربط المحاور المقترحة في `SEC-05`)*:

| Original Key / المحور | الاسم / الغرض | التصنيف | الحالة الفعلية |
| :--- | :--- | :---: | :--- |
| `enrollmentConfig.defaultNewStudentStatus` | الحالة الافتراضية للطالب الجديد | `CFG` | `Stored+Enforced` (`enrollment.ts:27`) |
| `enrollmentConfig.rolloverTargetStatus` | حالة الترحيل المستهدفة | `CFG` | `Stored+Enforced` (`enrollment.ts:28`) |
| `enrollmentConfig.enableReservationFee` & `reservationFeeAmount` | تفعيل ومبلغ رسوم حجز المقعد | `CFG` | `Stored+Enforced` (`enrollment.ts:29-30`) |
| `enrollmentConfig.enableInitialPayment` (+ `Type`, `Value`, `deductReservation`) | إعدادات الدفعة الأولية (4 مفاتيح) | `CFG` | **`Stored-Only`** (`GAP-038` مهملة في `createStudent`) |
| `studentPolicyConfig` (10 مفاتيح: `enableGenderTrack` .. `enableScholarships`) | سياسات مسار الجنس، المنازل، رقم القيد، التعهدات، المنح | `CFG` | **`Code-Only / UI Hidden`** (`GAP-033` لوحة غير معروضة) |
| محاور `SEC-05` الـ 12 (`Dynamic Fields/Forms/Validation`, `Configurable Workflows`, `Approval Policies`, `Document/Notification Templates`, `Policy Versioning`) | قدرات تخصيص مقترحة | قدرات `SEC-11` | `Proposed` في `SEC-05 10-customization-policies.md` |

---

## 3. قطاع التواصل والمجموعات (`SEC-08` — `34` إعداداً مستقلاً من `CFG-08-001` إلى `CFG-08-021`)
*المصدر: [SEC-08 12-customization-governance.md](../../../../system-blueprint/SEC-08-communication-groups/12-customization-governance.md)*

| CFG ID | الاسم | التصنيف | الحالة الفعلية | النطاق (`SEC-11` vs `SEC-08`) |
| :--- | :--- | :---: | :---: | :--- |
| `CFG-08-001` | أنواع المجموعات المفعلة | `CFG` | `Proposed` (4 ثابتة) | `SEC-08` |
| `CFG-08-002` | نموذج المواد والمواضيع (`A/B/C`) | `CFG` | `Proposed` | `SEC-08` |
| `CFG-08-003A` | الإنشاء التلقائي لمجموعات الشعب | `CFG` | `Proposed` | `SEC-08` |
| `CFG-08-003B` | الإنشاء التلقائي لمجموعات الحافلات | `CFG` | `Proposed` | `SEC-08` |
| `CFG-08-004` | المزامنة الآلية لمصادر العضوية | `RULE + CONSTRAINT` | `Proposed` (`GAP-050`) | `SEC-08` (`Core Locked`) |
| `CFG-08-005` | تقييد تواصل طالب–طالب بالخاص | `RULE` | `Code-Only` (`communication.service.ts:118`) | `SEC-08` (`Core` مقترح) |
| `CFG-08-006` | تقييد المعلم بطلاب صفوفه بالـ DM | `RULE + CFG` | `Proposed` (`GAP-061`) | `SEC-08` |
| `CFG-08-007A` | تفعيل المواضيع (`Topics`) | `FEATURE / CFG` | `Proposed` | `SEC-08` |
| `CFG-08-007B` | النقاشات المرتبطة بالقنوات | `CFG` | `Proposed` | `SEC-08` |
| `CFG-08-008A` | تفعيل القنوات الوزارية/المكتبية | `FEATURE / CFG` | `Proposed` (`UNK-39`) | `SEC-08 / SEC-03` |
| `CFG-08-008B` | الإقرار الرسمي للتعاميم | `FEATURE / CFG` | `Proposed` (`UNK-40`) | `SEC-08` |
| `CFG-08-009A` | عضوية ولي الأمر بمجموعة الفصل | `CFG` | جزئي (`parentsVisible`) | `SEC-08` |
| `CFG-08-009B` | صلاحية قراءة/كتابة ولي الأمر | `CFG` | جزئي (`allowComments`) | `SEC-08` |
| `CFG-08-010A` | ساعات عمل المعلم (`TeacherChatSettings`) | `CFG` | **`Code-Only`** (`GAP-026`) | `SEC-08` |
| `CFG-08-010B` | ساعات الهدوء للمستخدم (`Quiet Hours`) | `CFG` (شخصي) | `Proposed` | **مشترك (`SEC-11` User Prefs)** |
| `CFG-08-010C` | سياسة الرسائل خارج ساعات المعلم | `CFG + RULE` | جزئي (تنبيه فقط) | `SEC-08` |
| `CFG-08-011A` | أنواع المرفقات المسموحة | `CFG` | `Proposed` (`GAP-051`) | **مشترك (`SEC-11` File Mgmt)** |
| `CFG-08-011B` | حدود أحجام الملفات | `CFG + CONSTRAINT` | `Proposed` (`UNK-36`) | **مشترك (`SEC-11` File Mgmt)** |
| `CFG-08-011C` | حصص التخزين للمدرسة (`Quotas`) | `CFG + CONSTRAINT` | `Proposed` (`SEC-01`) | **مشترك (`SEC-01/11`)** |
| `CFG-08-012` | خصوصية شاشة القفل بالإشعارات | `CFG` | `Proposed` | **مشترك (`SEC-08/11`)** |
| `CFG-08-013A` | تفعيل الإبلاغ الطوعي | `FEATURE + RULE` | `Proposed` (`GAP-057A`) | `SEC-08` (`Core Locked`) |
| `CFG-08-013B` | تسجيل التدقيق (`Audit Logging`) | `CONSTRAINT` | `Proposed` (`GAP-006`) | **مشترك (`SEC-02/11`)** |
| `CFG-08-013C` | `Slow Mode` بالمجموعات | `CFG` | `Proposed` | `SEC-08` |
| `CFG-08-014A` | الأرشفة السنوية للمجموعات | `CFG + RULE` | `Proposed` (`GAP-057B`) | `SEC-08 / SEC-04` |
| `CFG-08-014B` | مدة الاحتفاظ (`Retention Duration`) | `CFG + RULE` | `Proposed` (`UNK-36`) | **مشترك (`SEC-11` Retention)** |
| `CFG-08-015` | رؤية العضو الجديد للتاريخ السابق | `CFG` | `Proposed` | `SEC-08` |
| `CFG-08-016A` | كتم إشعارات المحادثة (`User Mute`) | `CFG` (شخصي) | `Proposed` | `SEC-08` |
| `CFG-08-016B` | المجلدات (`Folders`) | `CFG` (شخصي) | `Proposed` | `SEC-08` |
| `CFG-08-016C` | المظهر (`Light/Dark/Font`) | `CFG` (شخصي) | `Stored+Enforced` | **مشترك (`SEC-11` UI Prefs)** |
| `CFG-08-017` | تفعيل التعليقات بالمجموعات | `CFG` | `Stored+Enforced` (`allowComments`) | `SEC-08` |
| `CFG-08-018` | تفعيل التفاعلات (`Reactions`) | `FEATURE / CFG` | `Proposed` | `SEC-08` |
| `CFG-08-019` | صلاحيات النشر الافتراضية بالمجموعات | `CFG` | جزئي (`canPost`) | `SEC-08` |
| `CFG-08-020` | صلاحية إدارة الأعضاء اليدويين | `RULE + CFG` | `Proposed` (`GAP-060`) | `SEC-08` |
| `CFG-08-021` | التواصل الخاص بين الفئات غير القاصرة | `RULE + CFG` | `Proposed` | `SEC-08` |
