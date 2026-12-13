# الخريطة الهرمية للنظام الحالي (System Sector Map)

> **البنية الهرمية المعتمدة:** `القطاع (Sector) ← القسم (Department) ← الوحدة (Module) ← الوظيفة (Function) ← العملية (Process)`  
> **المعيار:** كل وظيفة موثقة بمعرف موحد (`FN-XX.YY`)، سبب وجودها، آلية عملها الحالية، المستخدمون، علاقتها ببقية النظام، حالتها، وأدلة الملفات.

---

## 1. المخطط العام للقطاعات وعلاقاتها

```mermaid
flowchart LR
    SEC01["SEC-01\nالمنصة وتعدد المدارس"] --> SEC02["SEC-02\nالهوية والصلاحيات والتدقيق"]
    SEC01 --> SEC03["SEC-03\nالوزارة والرقابة المركزية"]
    SEC02 --> SEC04["SEC-04\nالهيكلة الأكاديمية والجدولة"]
    SEC02 --> SEC11["SEC-11\nالتخصيص والحقول الديناميكية"]
    SEC04 --> SEC05["SEC-05\nشؤون الطلاب وأولياء الأمور"]
    SEC05 --> SEC06["SEC-06\nالتعليم والواجبات والدرجات"]
    SEC05 --> SEC07["SEC-07\nالحضور والسلوك"]
    SEC05 --> SEC08["SEC-08\nالتواصل والمجموعات والإشعارات"]
    SEC05 --> SEC09["SEC-09\nالمالية والرسوم والتعهدات"]
    SEC05 --> SEC10["SEC-10\nالنقل المدرسي"]
    SEC11 -.-> SEC05
```

---

## 2. تفصيل القطاعات والوظائف

### القطاع `SEC-01`: البنية الأساسية وتعدد المدارس والمنصة (Platform & Multi-Tenancy)
- **القسم:** إدارة المنصة السحابية (`Platform Operations`) ← **الوحدة:** إدارة المستأجرين والوحدات (`Tenants & Modules`).
- **سبب الوجود:** تشغيل عدة مدارس مستقلة على بنية قاعدة بيانات واحدة مع عزل كامل لبيانات كل مدرسة والتحكم في اشتراكاتها بالوحدات.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-01.01` | إدارة المدارس (إنشاء وعرض) | إنشاء مدرسة بكود فريد، إنشاء حساب مدير المدرسة الأول، عرض إحصاءات المدارس | `SuperAdmin` | مكتملة | [tenants.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/tenants/tenants.controller.ts), [super-admin/page.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/app/super-admin/page.tsx) |
| `FN-01.02` | إدارة كتالوج الوحدات والاشتراكات | عرض كتالوج الوحدات الست، تفعيل/تعطيل وحدة لمدرسة مع تاريخ انتهاء محتمل | `SuperAdmin` | مكتملة | `ModuleDefinition`, `SchoolModule` في [schema.prisma](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/prisma/schema.prisma#L84-L107), [module-access.guard.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/guards/module-access.guard.ts) |
| `FN-01.03` | بوابة المدارس الذكية والتنبيهات (Overview & Alerts) | عرض مؤشرات الأداء، تخصيص تخطيط اللوحة (4 مناطق)، توليد تنبيهات الغياب المتكرر والفواتير المتأخرة والواجبات والطلاب غير المسكنين | `SCHOOL_ADMIN`, `VICE_PRINCIPAL`, `SUPERVISOR`, `TEACHER` | مكتملة | [school-admin.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/school-admin/school-admin.controller.ts), [OverviewPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/overview/OverviewPanel.tsx) |

---

### القطاع `SEC-02`: الهوية والأدوار والصلاحيات والتدقيق (Identity, RBAC & Audit)
- **القسم:** أمن المعلومات والحوكمة ← **الوحدات:** المصادقة (`Auth`)، الأدوار المخصصة (`CustomRoles`)، شؤون الموظفين (`Staff`)، التدقيق (`AuditLog`).
- **سبب الوجود:** ضمان دخول آمن، وتطبيق مبدأ أقل صلاحية، وتوثيق العمليات الحساسة، وتمكين المدرسة من بناء هيكل إداري مرن.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-02.01` | المصادقة وإدارة الجلسة | تسجيل الدخول (JWT + `tokenVersion`)، إجبار تغيير كلمة المرور الأولى، جلب سياق المستخدم | جميع المستخدمين | مكتملة | [auth.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/auth/auth.controller.ts), [jwt-auth.guard.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/guards/jwt-auth.guard.ts) |
| `FN-02.02` | شجرة الأدوار المخصصة والصلاحيات | عرض الشجرة التنظيمية، إنشاء/تعديل/استنساخ/حذف دور مخصص، ربط 36 صلاحية، سحب وإفلات لتغيير التبعية | `SCHOOL_ADMIN`, `VICE_PRINCIPAL` | مكتملة جزئياً | [custom-roles.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/roles/custom-roles.controller.ts), [RolesTreePanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/roles/RolesTreePanel.tsx) *(ملاحظة: بعض نقاط الـ API لا تفحص `@RequirePermission`)* |
| `FN-02.03` | إدارة الموظفين | إضافة موظف، إسناد أدوار ثابتة ومخصصة، تفعيل/تعطيل، إعادة تعيين كلمة المرور، تصدير CSV | `SCHOOL_ADMIN`, `VICE_PRINCIPAL` | مكتملة | [StaffPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/staff/StaffPanel.tsx), [school-admin.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/school-admin/school-admin.service.ts) |
| `FN-02.04` | سجل التدقيق الأمني (`AuditLog`) | تسجيل عمليات الطلاب والحقول والتصدير مع إخفاء الحقول الحساسة (`[REDACTED]`)، استعراض السجل عبر API | `SCHOOL_ADMIN`, `VICE_PRINCIPAL` | مكتملة جزئياً / غير مربوطة بالواجهة | [audit-log.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/audit-log/audit-log.controller.ts), [audit-log.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/audit-log/audit-log.service.ts) *(لا توجد شاشة عرض في `admin-web`)* |

---

### القطاع `SEC-03`: الوزارة والرقابة المركزية (Ministry & Central Oversight)
- **القسم:** الرقابة الوزارية ← **الوحدة:** بوابة الوزارة (`Ministry`).
- **سبب الوجود:** تمكين مسؤولي الوزارة من الاطلاع على إحصاءات المدارس والبحث عن أي طالب على مستوى المنصة وفق صلاحيات قراءة محددة.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-03.01` | إدارة حسابات مسؤولي الوزارة | إنشاء حساب وزارة، تحديد المسمى الوظيفي، ضبط 6 أعلام صلاحيات (`MinistryPermissions`)، تفعيل/تعطيل | `SuperAdmin` | مكتملة | [tenants.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/tenants/tenants.controller.ts), [super-admin/page.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/app/super-admin/page.tsx) |
| `FN-03.02` | لوحة إحصاءات المدارس للوزارة | عرض إجمالي المدارس والطلاب، توزيع الانتظام والانتساب والمنح، تفاصيل الصفوف والفصول ومختصر المالية لمدرسة | `MinistryAdmin`, `SuperAdmin` | نواة أولية | [ministry.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/ministry/ministry.controller.ts), [ministry/page.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/app/ministry/page.tsx) |
| `FN-03.03` | البحث المركزي في ملفات الطلاب | البحث عبر جميع المدارس بالاسم/الكود/المدرسة/الوضع الدراسي/المسار/المنحة، عرض ملف الطالب الموحد | `MinistryAdmin`, `SuperAdmin` | نواة أولية | [ministry.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/ministry/ministry.service.ts) *(صلاحية `canExportReports` بلا endpoint مخصص في الخادم)* |

---

### القطاع `SEC-04`: الهيكلة الأكاديمية والجدولة (Academic Structure & Scheduling)
- **القسم:** الشؤون التعليمية والأكاديمية ← **الوحدات:** الهيكل الأكاديمي (`Academic`)، الجدول الدراسي (`Timetable`)، إسناد المعلمين (`TeacherAssignments`).
- **سبب الوجود:** تنظيم الوعاء الزمني والمكاني للعملية التعليمية (السنوات، الصفوف، الفصول، المواد، الحصص، المعلمين).

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-04.01` | إدارة السنوات والصفوف والفصول | إنشاء/تفعيل سنة دراسية، إنشاء صفوف، إنشاء/تعديل/حذف فصول، تعيين رائد فصل، تسكين/إخراج طلاب | `SCHOOL_ADMIN`, `VICE_PRINCIPAL` | مكتملة | [AcademicStructurePanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/academic/AcademicStructurePanel.tsx), [ClassroomDetailDrawer.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/academic/ClassroomDetailDrawer.tsx) |
| `FN-04.02` | الترحيل السنوي (`Year-End Rollover`) | نقل الفصول لسنة جديدة، تحديد مصير كل طالب (ترفيع/إعادة/إكمال/معلق/منسحب)، إنشاء قيود `StudentEnrollment` | `SCHOOL_ADMIN`, `VICE_PRINCIPAL` | مكتملة | `rolloverAcademicYear` في [school-admin.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/school-admin/school-admin.service.ts) |
| `FN-04.03` | إدارة المواد والجدول الأسبوعي | إضافة/حذف مواد، ضبط أوقات الحصص، بناء جدول الفصل، تبديل حصتين بالسحب والإفلات، عرض جدول المعلم والطالب | الإدارة، المعلم، الطالب، ولي الأمر | مكتملة | [TimetablePanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/timetable/TimetablePanel.tsx), [AcademicScreen.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/src/screens/AcademicScreen.tsx) |
| `FN-04.04` | إسناد المعلمين للفصول والمواد | ربط المعلم بفصل ومادة، وتحديد صلاحيته التلقائية في رصد الدرجات والواجبات والتحضير | `SCHOOL_ADMIN`, `VICE_PRINCIPAL`, `SUPERVISOR` | مكتملة | `TeacherSubjectAssignment`, [MyStudentsPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/modules/MyStudentsPanel.tsx) |

---

### القطاع `SEC-05`: شؤون الطلاب وأولياء الأمور والقبول (Student Affairs, Parents & Enrollment)
- **القسم:** التسجيل وشؤون الطلاب ← **الوحدات:** دليل الطلاب (`Students`)، الاستيراد الجماعي (`BulkImport`)، أولياء الأمور (`Parents`).
- **سبب الوجود:** إدارة دورة حياة الطالب من القبول والتسجيل إلى التخرج أو الانسحاب، وربط ولي الأمر بطريقة تحفظ الخصوصية.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-05.01` | تسجيل وتعديل ملفات الطلاب ودليلهم | إضافة طالب، البحث والترقيم، الفلترة بالحقول الديناميكية، تقرير اكتمال الملفات، تعديل مع قفل التفاؤل (`version`) | الإدارة، شؤون الطلاب، المعلم (عرض) | مكتملة | [dashboard/page.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/app/dashboard/page.tsx), [AddStudentDrawer.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/students/AddStudentDrawer.tsx), [StudentDetailDrawer.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/students/StudentDetailDrawer.tsx) |
| `FN-05.02` | إدارة دورة حياة الطالب (`Lifecycle`) | تغيير الحالة بين 12 حالة، توثيق سبب الخروج، استجابة ولي الأمر، استلام الشهادة، إعادة تعيين كلمة المرور | الإدارة | مكتملة | `PATCH /school-admin/students/:id/lifecycle`, [enrollment.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/packages/shared/src/enrollment.ts) |
| `FN-05.03` | الاستيراد والتصدير الجماعي (CSV/XLSX) | تحميل قالب Excel، معاينة والتحقق وتوقيع الدفعة بـ HMAC، استيراد حتى 500 سجل، تصدير آمن من حقن المعادلات | الإدارة | مكتملة | [BulkImportStudentsPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/students/BulkImportStudentsPanel.tsx), [student-import-limits.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/lib/student-import-limits.ts) |
| `FN-05.04` | تفعيل وربط أولياء الأمور | توليد كود دعوة `PAR-xxxx` (بحد أقصى استخدامين)، تفعيل حساب ولي الأمر، ربط أبناء إضافيين عبر مدارس، عرض دليل أولياء الأمور | الإدارة، ولي الأمر | مكتملة | [auth.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/auth/auth.controller.ts), [ParentsPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/parents/ParentsPanel.tsx), [LoginScreen.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/src/screens/LoginScreen.tsx) |

---

### القطاع `SEC-06`: التعليم والتقييم والواجبات (Academics, Homework & Grading)
- **القسم:** التعليم والتقويم ← **الوحدة:** الواجبات والدرجات (`HOMEWORK`).
- **سبب الوجود:** متابعة التحصيل العلمي للطلاب عبر الواجبات المنزلية والاختبارات الدورية وإصدار الشهادات المدرسية.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-06.01` | إدارة الواجبات والتسليمات | إنشاء/تعديل/حذف واجب، تسليم الطالب للواجب عبر التطبيق، تصحيح المعلم ورصد الدرجة والملاحظات | المعلم، الطالب، ولي الأمر (عرض) | مكتملة | [homework.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/homework/homework.controller.ts), [HomeworkPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/modules/HomeworkPanel.tsx), [AcademicScreen.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/src/screens/AcademicScreen.tsx) |
| `FN-06.02` | رصد الدرجات وحساب المعدل التراكمي | تخصيص هيكل الفترات والأوزان والتقديرات، رصد الدرجات المقيد بمادة المعلم، حساب المجموع والتقدير، طباعة الشهادة | الإدارة، المعلم، الطالب، ولي الأمر | مكتملة | [GradesCertificatesPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/modules/GradesCertificatesPanel.tsx), [grading.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/packages/shared/src/grading.ts) |

---

### القطاع `SEC-07`: الانضباط والحضور والسلوك (Attendance & Behavior)
- **القسم:** شؤون الطلاب والانضباط ← **الوحدة:** الحضور والسلوك (`ATTENDANCE`).
- **سبب الوجود:** رصد المواظبة اليومية والانضباط السلوكي، وإشعار ولي الأمر تلقائياً عند الغياب.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-07.01` | التحضير اليومي والشبكة الأسبوعية | تسجيل حالة الطالب اليومية (`PRESENT/ABSENT/LATE/EXCUSED`)، عرض أسبوعي للفصل، إرسال إشعار تلقائي عند الغياب (`student.absent`) | الإدارة، المشرف، المعلم، ولي الأمر/الطالب (عرض) | مكتملة | [attendance.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/attendance/attendance.controller.ts), [AttendancePanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/modules/AttendancePanel.tsx), [StudentSummaryScreen.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/src/screens/StudentSummaryScreen.tsx) |
| `FN-07.02` | سجل السلوك والنقاط | تسجيل ملاحظة سلوكية مع نقاط (موجبة/سالبة) وتصنيف، وعرضها في ملف الطالب والتطبيق | الإدارة، المشرف، المعلم، ولي الأمر/الطالب (عرض) | مكتملة | `BehaviorNote`, [attendance.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/attendance/attendance.service.ts) |

---

### القطاع `SEC-08`: التواصل والمجموعات والإشعارات (Communication, Groups & Notifications)
- **القسم:** التواصل المدرسي ← **الوحدات:** المجموعات (`GROUPS`)، التواصل والإشعارات (`COMMUNICATION`).
- **سبب الوجود:** توفير قنوات تواصل منظمة تحترم خصوصية المعلم (ساعات العمل) وتفصل بين البث الجماعي والمحادثات الفردية.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-08.01` | قنوات المجموعات والتعليقات | إنشاء مجموعات (فصل/مادة/نشاط/باص)، نشر إعلانات، تثبيت منشور، التحكم بالتعليقات، الردود، التحديث اللحظي عبر WS | الإدارة، المعلم، الطالب، ولي الأمر | مكتملة | [groups.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/groups/groups.controller.ts), [GroupsPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/groups/GroupsPanel.tsx), [GroupsScreen.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/src/screens/GroupsScreen.tsx) |
| `FN-08.02` | المحادثات الفردية وساعات عمل المعلم | محادثة 1-on-1 لحظية، منع مراسلة الطالب/ولي الأمر لغير الموظفين، الرد التلقائي خارج ساعات عمل المعلم، تعديل/حذف/أرشفة | الجميع | مكتملة جزئياً | [communication.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/communication/communication.controller.ts), [ChatScreen.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/src/screens/ChatScreen.tsx) *(واجهة ضبط `teacher-settings` غير موجودة في `admin-web` أو `app`)* |
| `FN-08.03` | الإشعارات الداخلية وتوكنات الجوال | تخزين وعرض الإشعارات داخل التطبيق، تعليمها كمقروءة، API لتسجيل `DeviceToken` | الجميع | مكتملة جزئياً | [NotificationsScreen.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/src/screens/NotificationsScreen.tsx) *(لا يوجد Push فعلي عبر Expo/FCM، ولا عارض إشعارات في `admin-web`)* |

---

### القطاع `SEC-09`: المالية والرسوم والتعهدات (Finance, Fees & Exit Pledges)
- **القسم:** الشؤون المالية ← **الوحدة:** المالية (`FINANCE`).
- **سبب الوجود:** متابعة الفواتير المدرسية والأقساط والمدفوعات، وضبط المديونيات المتبقية عند سحب ملف الطالب أو تخرجه.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-09.01` | الفواتير الجماعية والفردية والأقساط | إصدار فاتورة لطالب أو لفصل كامل، إنشاء خطة أقساط، تعديل/حذف فاتورة، تحديث الحالة تلقائياً (`PENDING/PARTIAL/PAID/OVERDUE`) | الإدارة، المحاسب (جزئياً)، ولي الأمر/الطالب (عرض) | مكتملة | [finance.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/finance/finance.controller.ts), [FinancePanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/modules/FinancePanel.tsx) |
| `FN-09.02` | تحصيل الدفعات وطباعة الإيصالات | تسجيل دفعة (نقدي/غيره)، طباعة إيصال سداد، تصدير CSV | الإدارة، المحاسب | مكتملة | `recordPayment` في [finance.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/finance/finance.service.ts), [print.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/lib/print.ts) |
| `FN-09.03` | تعهدات الخروج وتنبيهات الاستحقاق | إنشاء تعهد سداد عند الانسحاب/التخرج، الوفاء بالتعهد، تشغيل فحص التعهدات المتأخرة لإرسال إشعارات `PLEDGE_DUE` | الإدارة، المشرف (عرض) | مكتملة | `ExitPledge`, [StudentDetailDrawer.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/students/StudentDetailDrawer.tsx) |

---

### القطاع `SEC-10`: النقل المدرسي (School Transport)
- **القسم:** الخدمات المساندة ← **الوحدة:** النقل (`TRANSPORT`).
- **سبب الوجود:** إدارة الحافلات وتوزيع الطلاب عليها وتوثيق صعودهم ونزولهم لطمأنة أولياء الأمور.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-10.01` | إدارة الحافلات وتسكين الطلاب | إضافة/تعديل/حذف حافلة (السائق، المشرف، اللوحة، الخط)، ربط/فك ربط طالب مع محطة، تصدير كشف الحافلة | الإدارة، المشرف | مكتملة | [transport.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/transport/transport.controller.ts), [TransportPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/modules/TransportPanel.tsx) |
| `FN-10.02` | تتبع أحداث الصعود والنزول | تسجيل حدث `BOARDED`/`DROPPED_OFF`، عرض الأحداث في تطبيق الطالب/ولي الأمر | المشرف، الطالب، ولي الأمر | مكتملة جزئياً | [transport.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/transport/transport.service.ts#L206), [StudentSummaryScreen.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/src/screens/StudentSummaryScreen.tsx) *(يصدر حدث `bus.trip_event` لكن لا يوجد مستمع يرسل إشعاراً فعلياً)* |

---

### القطاع `SEC-11`: التخصيص والسياسات الديناميكية (Customization & Policies)
- **القسم:** التهيئة والسياسات ← **الوحدات:** الحقول الديناميكية (`CustomFields`)، سياسات القبول والطلاب (`Policies`).
- **سبب الوجود:** تكييف النظام مع متطلبات كل مدرسة دون تعديل قاعدة البيانات.

| المعرف | الوظيفة | العمليات الأساسية | من يستخدمها | الحالة | الأدلة ومسارات الملفات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FN-11.01` | محرك الحقول الديناميكية وتجاوز الحقول الأساسية | إنشاء حقول مخصصة للطلاب (حتى 40 حقلاً)، حزم جاهزة، إعادة ترتيب، إخفاء/إلزام الحقول الأساسية، ترحيل خيارات القوائم | `SCHOOL_ADMIN`, `VICE_PRINCIPAL` | مكتملة جزئياً | [custom-fields.controller.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/custom-fields/custom-fields.controller.ts), [CustomFieldsSettingsPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/settings/CustomFieldsSettingsPanel.tsx) *(مقيد بكيان `STUDENT` فقط رغم وجود 6 كيانات في الـ Enum)* |
| `FN-11.02` | سياسات القبول والتسجيل (`EnrollmentPolicy`) | ضبط الحالة الافتراضية للطالب الجديد، قواعد الترحيل، رسوم الحجز والدفعة المقدمة | `SCHOOL_ADMIN`, `VICE_PRINCIPAL` | مكتملة | [EnrollmentPolicyPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/settings/EnrollmentPolicyPanel.tsx) |
| `FN-11.03` | سياسات الطلاب والمنح (`StudentPolicy`) | تفعيل المسارات (بنين/بنات)، الانتساب، الأقساط، تعهدات الخروج، المنح الدراسية | `SCHOOL_ADMIN`, `VICE_PRINCIPAL` | غير مربوطة بالواجهة (`Unwired`) | [StudentPolicySettingsPanel.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/components/features/settings/StudentPolicySettingsPanel.tsx) مستورد في [dashboard/page.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/app/dashboard/page.tsx#L114) لكنه غير معروض في JSX |
