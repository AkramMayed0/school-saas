# 12 — الجرد الموحد لإعدادات التخصيص عبر القطاعات (`Cross-Sector Customization Inventory`)

> **منهجية الجرد:** يحافظ هذا السجل على **المعرفات الأصلية دون إعادة ترقيم**؛ ويجمع الإعدادات **المنفذة فعلياً في الكود (`Current`)** والإعدادات **المقترحة (`Proposed`)** في وثائق `SEC-04` و`SEC-05` و`SEC-08`.

## 1. الإعدادات الموجودة فعلياً في الكود (`AS-IS`: `28+` إعداداً عبر `School` و`CustomFields`)

| Original ID / Key | Sector | Configuration Name | Status | Type / Scope | Owner / Enforcement | Default / Validation | Security Impact & Source |
| :--- | :---: | :--- | :---: | :--- | :--- | :--- | :--- |
| `School.gradingConfig` | `SEC-06` | سياسة الدرجات (`passingScore`, `periods`, `scale`, `monthlyComponents`) | `Current` | `Json?` / مدرسة | المدير / `SchoolAdmin & Homework` | `passingScore=60` / `grading.ts` | يؤثر على النجاح والشهادات؛ `schema.prisma:54` |
| `School.enrollmentConfig` (8 مفاتيح) | `SEC-05` | `defaultNewStudentStatus`, `rolloverTargetStatus`, `enableReservationFee`, `reservationFeeAmount`, `enableInitialPayment`, `initialPaymentType`, `initialPaymentValue`, `deductReservationFromInitial` | `Current` *(جزئي التنفيذ `GAP-038`)* | `Json?` / مدرسة | المدير / `school-admin.service.ts` | `PROVISIONAL`, `CONFIRMED`, `500` / `enrollment.ts` | **تنبيه:** مفاتيح `initialPayment` الأربعة غير مفعلة في `createStudent` (`GAP-038`)؛ `schema.prisma:55` |
| `School.studentPolicyConfig` (10 مفاتيح) | `SEC-05` | `enableGenderTrack`, `enableHomeschoolMode`, `enableEnrollmentNumber`, `enableEnrollmentType`, `requireBookingPayment`, `defaultRegistrationFee`, `enableCustomInstallments`, `enableExitPledges`, `pledgeAlertDaysBefore`, `enableScholarships` | `Current` *(مخفي بالواجهة `GAP-033`)* | `Json?` / مدرسة | المدير / `SchoolAdmin & Finance` | `true/false/500/7` / `student-policy.ts` | شاشة `StudentPolicySettingsPanel.tsx` غير معروضة في `dashboard/page.tsx` (`GAP-033`)؛ `schema.prisma:56` |
| `CustomFieldDefinition` | `SEC-11` | تعريفات الحقول الديناميكية (`STUDENT` فقط حالياً `GAP-032`) | `Current` | `Table` / مدرسة-كيان | المدير / `CustomFieldsService` | سقف `40` حقلاً / `validationRules` | تطهير حسب الدور (`ADMIN_ONLY/STAFF/PARENT`)؛ `schema.prisma:838` |
| `SchoolFieldOverride` | `SEC-11` | تجاوز 5 حقول أساسية للطالب (`birthDate..studentPhone`) | `Current` | `Table` / مدرسة-حقل | المدير / `CustomFieldsService` | `isVisible=true, isRequired=false` | `schema.prisma:866` |
| `SchoolModule` (6 وحدات) | `SEC-01/11` | تفعيل وحدات `GROUPS, COMMUNICATION, ATTENDANCE, HOMEWORK, TRANSPORT, FINANCE` | `Current` | `Table` / مدرسة | المنصة / `ModuleAccessGuard` | `isActive=true` / `expiresAt` | عزل الوحدات بالمدرسة؛ `schema.prisma:94` |
| `SchoolMembership.dashboardLayout` | `SEC-11` | تخصيص تخطيط لوحة التحكم | `Current` | `Json?` / مستخدم-مدرسة | المستخدم / `SchoolAdminService` | `null` | معزول بالمستخدم والمدرسة؛ `schema.prisma:148` |
| `TeacherChatSettings` | `SEC-08` | `workDaysJson`, `workStartTime`, `workEndTime`, `outsideWorkHoursReply` | `Current` *(بلا UI `GAP-026`)* | `Table` / معلم-مدرسة | المعلم / `CommunicationService` | تنبيه فقط | بلا واجهة في الويب والجوال (`GAP-026`)؛ `schema.prisma:502` |

---

## 2. الإعدادات المقترحة المستخرجة من وثائق القطاعات (`SEC-04`: `17`، `SEC-05`: `12 مستوى`، `SEC-08`: `34`)

### أ) قطاع الإدارة الأكاديمية (`SEC-04` — `17` معرفاً: `CFG-04-01` إلى `CFG-04-17`)
*المصدر: [SEC-04 13-customization-governance.md](../../../../system-blueprint/SEC-04-academic-management/13-customization-governance.md)*

| Original ID | Configuration Name | Status | Scope & Owner | Enforcement / Security & Source |
| :--- | :--- | :---: | :--- | :--- |
| `CFG-04-01` | السنوات الدراسية (`PLANNED/ACTIVE/CLOSED`) | `Proposed` | مدرسة-وزارة / المدير-الوزارة | سنة `ACTIVE` واحدة؛ منع تعديل المغلقة |
| `CFG-04-02` | الفصول الأكاديمية المرنة (`AcademicTerm`) | `Proposed` | مدرسة-وزارة / الوزارة-المدير | `Governance / School Config` |
| `CFG-04-03` | أقفال العمليات المستقلة (4 أقفال) | `Proposed` | الفصل / المدير-الوكيل | منع التسجيل/الدرجات/الحضور بعد الإغلاق |
| `CFG-04-04` | التقويم الدراسي والأحداث المانعة/الإعلامية | `Proposed` | وزارة-مدرسة / الوزارة-المدير | الوزاري `Locked` يسبق المحلي |
| `CFG-04-05` | المراحل والصفوف والشعب (`Stage`) | `Proposed` | وزارة-مدرسة / الوزارة-المدير | منع حذف صف ذي تاريخ |
| `CFG-04-06` | البرامج والمسارات (`Program, Track, Gender`) | `Proposed` | الصف-الشعبة / المدير-الوزارة | `Optional Feature` |
| `CFG-04-07` | السعة الاستيعابية للشعبة والقاعة | `Proposed` | الشعبة-القاعة / المدير | لا تتجاوز القاعة المادية |
| `CFG-04-08` | المناهج والمواد (`CurriculumVersion`) | `Proposed` | وزارة-مدرسة / الوزارة-المدير | الأساسية `Locked`؛ الإضافية `Local` |
| `CFG-04-09` | الخطط الدراسية (`StudyPlan`) | `Proposed` | الصف-المسار / الوزارة-الوكيل | ضمن الوقت المتاح |
| `CFG-04-10` | الأنصبة التدريسية | `Proposed` | مدرسة-معلم / الوزارة-المدير | حفظ لقطة النصاب بالتكليف |
| `CFG-04-11` | رواد الفصول والإشراف الداخلي | `Proposed` | الشعبة-الصف / المدير | صلاحية مشتقة مؤقتة + `AuditLog` |
| `CFG-04-12` | قوالب التوقيت (`BellSchedule` & `Shifts`) | `Proposed` | مدرسة-مرحلة / المدير-الوكيل | بديل منظم لـ `periodsJson` |
| `CFG-04-13` | قواعد الجدولة (`Hard Core` & `Soft`) | `Proposed` | مدرسة / الهندسة-الوكيل | `Hard` لا يُعطل (`Locked`) |
| `CFG-04-14` | دورات نشر الجدول والموافقات | `Proposed` | مدرسة / المدير | منع تداخل منشورين |
| `CFG-04-15` | التشغيل اليومي والبدلاء (`DailyOverride`) | `Proposed` | اليوم-الحصة / الوكيل | يحفظ الجدول الأصلي |
| `CFG-04-16` | الترحيل السنوي (`Rollover` والمعاينة) | `Proposed` | السنة / المدير-الوكيل | يعالج `GAP-037` |
| `CFG-04-17` | التقارير والحقول المخصصة للشعب (`Classroom.customFields`) | `Proposed` | مدرسة-وزارة / المدير-الوزارة | توحيد عبر `CustomFieldsService` |

### ب) قطاع شؤون الطلاب (`SEC-05` — `12` محور تخصيص في `10-customization-policies.md`)
*المصدر: [SEC-05 10-customization-policies.md](../../../../system-blueprint/SEC-05-student-affairs/10-customization-policies.md)* — تشمل: `Dynamic Fields`, `Dynamic Forms`, `Field Validation`, `Enrollment Policies` (موجودة جزئياً في `School.enrollmentConfig`), `Configurable Workflows` (قوالب إجراءات), `Approval Policies`, `Custom Roles`, `Module Config`, `Document Templates`, `Custom Reports`, `Notification Rules`, و`Policy Versioning`. *(تغطي أيضاً حقول `studentPolicyConfig` العشرة المنفذة في `packages/shared/src/student-policy.ts`)*.

### ج) قطاع التواصل والمجموعات (`SEC-08` — `34` معرفاً موثقاً: `CFG-08-001` إلى `CFG-08-021`)
*المصدر: [SEC-08 12-customization-governance.md](../../../../system-blueprint/SEC-08-communication-groups/12-customization-governance.md)* — تم التحقق من العدد الفعلي في السجل: **`34` إعداداً مستقلاً** (`CFG-08-001, 002, 003A, 003B, 004, 005, 006, 007A, 007B, 008A, 008B, 009A, 009B, 010A, 010B, 010C, 011A, 011B, 011C, 012, 013A, 013B, 013C, 014A, 014B, 015, 016A, 016B, 016C, 017, 018, 019, 020, 021`)، وتشمل: أنواع المجموعات، نموذج المواد `A/B/C`، الإنشاء التلقائي للشعب/الحافلات، المزامنة، حماية القُصّر، تقييد المعلم، المواضيع، القنوات الوزارية والإقرار، وصول ولي الأمر، ساعات المعلم والهدوء، الوسائط والحصص، الخصوصية، الإبلاغ والتدقيق و`Slow Mode`، الأرشفة والاحتفاظ، وتفضيلات المستخدم.

---

## 3. الإعدادات المشتركة والمتكررة والمتعارضة المكتشفة

1. **التكرار والتعارض في الحقول المخصصة:** `CFG-04-17` (`Classroom.customFields` في Prisma) و`Bus.customFields` و`SEC-05` (`STUDENT`) كلها تشير لنفس محرك `CustomFieldsService`، لكنه مقيد برمجياً بـ `STUDENT` فقط (`GAP-032`).
2. **التكرار في الدفع الأولي:** `enrollmentConfig` في `Shared/Prisma` تعرف 4 حقول دفع أولي غير مطبقة في `createStudent` (`GAP-038`)، بينما `studentPolicyConfig` تعرف `requireBookingPayment` و`defaultRegistrationFee` ما قد يخلق التباساً بين رسم الحجز والدفعة الأولية.
3. **تقاطع `PolicyVersioning` و`AuditLog` و`Document/Notification Templates`:** تكررت الحاجة لها في `SEC-04` و`SEC-05` و`SEC-08`؛ مما يثبت أنها **قدرات منصة مشتركة في `SEC-11`** وليست خاصة بقطاع واحد.
