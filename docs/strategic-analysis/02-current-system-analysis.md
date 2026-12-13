# التحليل الشامل للنظام الحالي (AS-IS System Analysis)

> **الهدف من هذا التقرير:** تقديم صورة كاملة وواضحة وموثقة بالأدلة عن الوضع الفعلي لنظام `school-saas` كما هو مبني حالياً في الكود المصدري وقاعدة البيانات والواجهات، دون افتراضات أو تعديلات.

---

## 1. النظرة العامة والبنية المعمارية (Architecture Overview)

**[حقيقة مثبتة]** النظام مبني كبنية مستودع أحادي (`Monorepo`) باستخدام `pnpm workspaces` ولغة `TypeScript`، ويتكون من أربع حزم رئيسية ([package.json](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/package.json), [README.md](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/README.md)):

```mermaid
flowchart TB
    subgraph Clients["تطبيقات المستخدمين (Client Applications)"]
        AdminWeb["لوحة الإدارة والوزارة\napps/admin-web\nNext.js 15 + React 19 + Tailwind"]
        MobileApp["تطبيق الطلاب وأولياء الأمور والمعلمين\napps/app\nExpo 58 + React Native 0.88"]
    end

    subgraph Shared["الحزمة المشتركة"]
        SharedPkg["packages/shared\nEnums, Permissions, Policies, Grading"]
    end

    subgraph Backend["الخادم الخلفي (apps/api)"]
        NestAPI["NestJS 11 REST API\nPrefix: /api"]
        WSGateway["Socket.IO Gateway\nNamespace: /ws/communication"]
        PrismaORM["Prisma 6 ORM"]
    end

    subgraph DB["قاعدة البيانات"]
        MySQL[("MySQL 8\n32 جدولاً / نموذجاً")]
    end

    AdminWeb -->|"REST HTTP + JWT + x-school-id"| NestAPI
    AdminWeb -->|"WebSocket"| WSGateway
    MobileApp -->|"REST HTTP + JWT + x-school-id"| NestAPI
    MobileApp -->|"WebSocket"| WSGateway
    AdminWeb -.-> SharedPkg
    MobileApp -.-> SharedPkg
    NestAPI -.-> SharedPkg
    NestAPI --> PrismaORM
    WSGateway --> PrismaORM
    PrismaORM --> MySQL
```

### مكونات المستودع الرئيسية
1. **الخادم الخلفي (`apps/api`):**
   - مبني بإطار `NestJS 11` و`Prisma 6` فوق قاعدة بيانات `MySQL`.
   - يخدم واجهات برمجية (`REST API`) تحت البادئة `/api` مع تفعيل `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true`) ([main.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/main.ts)).
   - يضم بوابة اتصال لحظي (`CommunicationGateway`) عبر `Socket.IO` تحت المسار `/ws/communication` ([communication.gateway.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/communication/communication.gateway.ts)).
2. **لوحة الإدارة والوزارة (`apps/admin-web`):**
   - مبنية بإطار `Next.js 15` (App Router) و`React 19` و`Tailwind CSS`، وتدعم العربية (`RTL`) والإنجليزية (`LTR`) والوضع الداكن والفاتح ([layout.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/app/layout.tsx)).
   - تخدم ثلاث بوابات متميزة: بوابة مدير المنصة (`/super-admin`)، بوابة الوزارة (`/ministry`)، ولوحة المدرسة للمدير والوكيل والمشرف والمعلم (`/dashboard`).
3. **تطبيق المستخدمين (`apps/app`):**
   - مبني بإطار `Expo 58` و`React Native 0.88` للعمل على Android وiOS والويب ([package.json](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/package.json)).
   - يخدم بشكل أساسي **الطلاب وأولياء الأمور** (5 تبويبات: المجموعات، الأكاديمي، المحادثات، الإشعارات، ملفي/الابن)، كما يدعم **المعلمين والإدارة** بواجهة مبسطة (3 تبويبات: المجموعات، المحادثات، الإشعارات) ([App.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/App.tsx)).
4. **الحزمة المشتركة (`packages/shared`):**
   - توحّد تعريفات الوحدات (`ModuleKey`)، الأدوار (`SchoolRole`)، شجرة الصلاحيات (`PERMISSION_TREE`)، قواعد التقييم (`grading.ts`)، سياسات القبول (`enrollment.ts`)، سياسات الطلاب (`student-policy.ts`)، صلاحيات الوزارة (`ministry.ts`)، ومنطق الحقول الديناميكية (`dynamic-fields.ts`) ([index.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/packages/shared/src/index.ts)).

---

## 2. قاعدة البيانات والعلاقات (Database Schema)

**[حقيقة مثبتة]** يحتوي ملف [schema.prisma](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/prisma/schema.prisma) (896 سطراً) على **32 نموذجاً (Model)** و**9 تعدادات (Enums)** موزعة على 10 أقسام منطقية:

| القسم في المخطط | النماذج (Models) | الغرض الأساسي |
| :--- | :--- | :--- |
| **1. النواة وتعدد المدارس** | `School`, `ModuleDefinition`, `SchoolModule` | عزل بيانات كل مدرسة (`schoolId`) وتفعيل الوحدات المدفوعة لكل مدرسة. |
| **2. الهوية والصلاحيات** | `User`, `SchoolMembership`, `SchoolMembershipRole`, `CustomRole`, `SchoolMembershipCustomRole`, `SupervisorScope` | حساب موحد للمستخدم مع عضويات متعددة في المدارس، أدوار ثابتة ومخصصة شجرية، ونطاق إشراف للمشرف. |
| **3. الهيكلة الأكاديمية والطلاب** | `AcademicYear`, `Grade`, `Classroom`, `Subject`, `TeacherSubjectAssignment`, `TimetableSlot`, `StudentProfile`, `StudentEnrollment`, `ParentStudentLink` | السنوات الدراسية، الصفوف، الفصول، المواد، إسناد المعلمين، الجدول الأسبوعي، ملف الطالب، التسجيل السنوي، وربط أولياء الأمور. |
| **4. وحدة المجموعات** | `Group`, `GroupMember`, `GroupPost`, `PostComment` | قنوات بث شبيهة بتيليجرام للفصول والأنشطة والباصات مع تعليقات وتثبيت منشورات. |
| **5. وحدة التواصل والإشعارات** | `TeacherChatSettings`, `Conversation`, `ConversationParticipant`, `DirectMessage`, `Notification`, `DeviceToken` | محادثات فردية لحظية، ساعات عمل المعلم والرد التلقائي، إشعارات داخلية، وتوكنات الأجهزة. |
| **6. وحدة الحضور والسلوك** | `AttendanceRecord`, `BehaviorNote` | تحضير يومي (حاضر/غائب/متأخر/بعذر) وملاحظات سلوكية بنقاط. |
| **7. وحدة الواجبات والدرجات** | `Homework`, `HomeworkSubmission`, `ExamGrade` | واجبات الفصل، تسليمات الطلاب، ودرجات الاختبارات الدورية. |
| **8. وحدة النقل المدرسي** | `Bus`, `BusAssignment`, `BusTripEvent` | الحافلات، توزيع الطلاب عليها، وأحداث الصعود والنزول. |
| **9. وحدة المالية والرسوم** | `FeeInvoice`, `FeePayment`, `ExitPledge` | الفواتير، الدفعات، وتعهدات السداد عند الخروج/الانتقال. |
| **10. الحقول الديناميكية والتدقيق** | `CustomFieldDefinition`, `SchoolFieldOverride`, `AuditLog` | محرك الحقول المخصصة، تجاوزات الحقول الأساسية، وسجل التدقيق الأمني. |

### الملاحظات الجوهرية في بنية قاعدة البيانات
- **[حقيقة مثبتة]** **لا يوجد جدول للإدارات التعليمية / المديريات / المناطق (`District` / `Directorate`)**: نموذج `School` مرتبط مباشرة بالمنصة ولا يحمل `districtId` أو `regionId` أو تسلسلاً هرمياً فوق المدرسة.
- **[حقيقة مثبتة]** **غياب جدول `Exam` أو `Assessment` مستقل**: جدول `ExamGrade` يخزن `subjectName` و`term` كنصوص حرة (`String`) دون ربط بجدول `Subject` أو `AcademicYear` أو `Classroom` كمفاتيح أجنبية (`Foreign Keys`).
- **[حقيقة مثبتة]** **حفظ الإعدادات في حقول `Json`**: إعدادات الدرجات (`gradingConfig`)، القبول (`enrollmentConfig`)، سياسة الطلاب (`studentPolicyConfig`)، وصلاحيات الأدوار المخصصة (`permissions`) والوزارة (`ministryPermissions`) مخزنة كـ `Json` في MySQL.

---

## 3. نظام الأدوار والصلاحيات (RBAC & Security Model)

**[حقيقة مثبتة]** يعتمد النظام على ثلاث طبقات من الهوية والتحقق:
1. **مستوى المنصة والوزارة (`User`):**
   - `isSuperAdmin`: صلاحيات كاملة على إدارة المدارس والوحدات وحسابات الوزارة (`TenantsController`).
   - `isMinistryAdmin`: وصول للعرض عبر جميع المدارس وفق 6 صلاحيات دقيقة في `MinistryPermissions` ([ministry.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/packages/shared/src/ministry.ts)).
2. **مستوى المدرسة (`SchoolMembership`):**
   - **6 أدوار ثابتة (`SchoolRole`):** `SCHOOL_ADMIN`, `VICE_PRINCIPAL`, `SUPERVISOR`, `TEACHER`, `PARENT`, `STUDENT`.
   - **أدوار مخصصة شجرية (`CustomRole`):** تحتوي على شجرة من 36 صلاحية موزعة على 12 مجموعة في `PERMISSION_TREE` ([permissions.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/packages/shared/src/permissions.ts))، مع 7 قوالب افتراضية (مثل شؤون الطلاب، السكرتارية، المحاسب).
3. **نطاق الوصول للبيانات (`AccessScopeService`):**
   - يعزل بيانات المعلم والمشرف وولي الأمر والطالب داخل المدرسة ([access-scope.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/access-scope/access-scope.service.ts))، ويمنع تداخل الصلاحيات إذا كان للمستخدم أكثر من دور في نفس المدرسة.

---

## 4. محرك الحقول الديناميكية (Dynamic ERP Custom Fields)

**[حقيقة مثبتة]** يتيح النظام للمدرسة تخصيص استماراتها عبر `CustomFieldDefinition` و`SchoolFieldOverride` ([custom-fields.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/custom-fields/custom-fields.service.ts)):
- يدعم 9 أنواع حقول (`TEXT`, `TEXTAREA`, `NUMBER`, `DATE`, `SELECT`, `MULTI_SELECT`, `BOOLEAN`, `PHONE`, `EMAIL`)، و3 مستويات رؤية (`ADMIN_ONLY`, `STAFF`, `PARENT_AND_STUDENT`)، وقواعد تحقق، وحزم جاهزة (`identity_admission`, `medical_emergency`, `services_uniform`).
- **قيد حالي مثبت:** رغم أن `CustomFieldEntity` في المخطط يشمل `STUDENT, STAFF, PARENT, CLASSROOM, BUS, INVOICE`، فإن دالة `assertSupportedEntity` في الخادم تقصر التفعيل حالياً على **`STUDENT` فقط**.

---

## 5. الوثائق الموجودة في المشروع (Existing Documentation)

**[حقيقة مثبتة]** يضم مجلد `docs/` **56 ملف Markdown** تغطي جوانب سابقة من المشروع:
- **وثائق معمارية واكتشاف (`docs/architecture/`, `docs/discovery/`):** دراسة الحقول الديناميكية ودليل مقابلة مدير المدرسة (`school-principal-interview-guide.md`).
- **تدقيق عام ومراحل الحقول الديناميكية (`docs/audit/`):** تقارير التدقيق الأمني والبرمجي والجاهزية الإنتاجية وتنفيذ المراحل 1 و1.1 و2 و3 للحقول الديناميكية.
- **إعادة تصميم تجربة المستخدم (`docs/design/experience-redesign/`):** توثيق نظام التصميم الحالي والمقترح ومواصفات دليل الطلاب.
- **تكامل CI/CD (`.github/workflows/ci.yml`):** مسار آلي يتحقق من هجرات Prisma، وفحص الأنواع (`typecheck`)، واختبارات الـ API، وبناء `api` و`admin-web`.

---

## 6. ملخص حالة الاختبارات الآلية (Testing Status)

| التطبيق / الحزمة | ملفات الاختبار الموجودة | التغطية الفعلية |
| :--- | :--- | :--- |
| **`apps/api`** | 4 ملفات (`unit.spec.ts`, `security-e2e.spec.ts`, `phase1-1-security.spec.ts`, `phase2-dynamic-fields.spec.ts`) | تغطي بشكل أساسي: الحقول الديناميكية، عزل المستأجرين، `AccessScopeService`، `AuditLogService`، `RateLimitGuard`، وأمان WebSocket. **لا توجد اختبارات آلية** لوحدات المالية، النقل، الحضور، الواجبات والدرجات، المجموعات، الترحيل السنوي، أو الوزارة. |
| **`apps/admin-web`** | **لا يوجد (0 ملفات)** | يقتصر التحقق على `tsc --noEmit` و`eslint` و`next build`. |
| **`apps/app`** | **لا يوجد (0 ملفات)** | يقتصر التحقق على `tsc --noEmit`. |
