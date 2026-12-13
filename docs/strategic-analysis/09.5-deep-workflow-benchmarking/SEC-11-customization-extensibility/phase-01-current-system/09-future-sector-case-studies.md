# 09 — دراسات حالة نظرية لقطاعات مستقبلية (`Extensibility Case Studies`)

> **تنبيه حوكمة:** القطاعات الثلاثة أدناه (`Library`, `Human Resources`, `Inventory & Assets`) **افتراضية لدراسة قابلية التوسع الهندسية فقط**، وليست جزءاً معتمداً من نطاق المنتج ولن يتم تنفيذها في هذه المرحلة.

## مقارنة متطلبات إضافة ثلاثة قطاعات مستقبلية على الكود الحالي

| المحور | 1. إدارة المكتبة (`Library Management`) | 2. الموارد البشرية (`Human Resources`) | 3. المخزون والأصول (`Inventory & Assets`) |
| :--- | :--- | :--- | :--- |
| **الخدمات المشتركة المعاد استخدامها** | `JwtAuthGuard`, `ModuleAccessGuard`, `RolesGuard`, `AuditLogService`, `EventEmitter2`, `CustomFieldsService` (بعد توسيعه) | نفس خدمات النواة + `SchoolMembership` + `TeacherSubjectAssignment` | نفس خدمات النواة + `School` + `Classroom` (كموقع للأصول) |
| **الكيانات الجديدة المطلوبة (`Prisma`)** | `BookCatalog`, `BookCopy`, `LoanRecord`, `LibraryFine` | `EmployeeContract`, `LeaveRequest`, `PayrollRun`, `AttendanceShift` | `AssetCategory`, `AssetItem`, `AssetAssignment`, `MaintenanceTicket` |
| **الصلاحيات والإعدادات الجديدة** | `library.*` + سياسة مدة الإعارة وغرامة التأخير | `hr.*` + سياسة الإجازات والرواتب وساعات العمل | `inventory.*` + سياسة الجرد والعهدة |
| **الاعتماديات على القطاعات الحالية** | `SEC-05` (المستعير الطالب)، `SEC-09` (غرامات)، `SEC-08` (تنبيه تأخر الإرجاع) | `SEC-02` (الموظف)، `SEC-04` (الأنصبة)، `SEC-09` (الرواتب) | `SEC-02` (المستلم)، `SEC-04` (القاعات/الشعب)، `SEC-09` (المشتريات) |
| **التعديلات المطلوبة في النواة حالياً** | 1. إضافة `LIBRARY`, `HR`, `INVENTORY` إلى `enum ModuleKey` و`CustomFieldEntity` في `schema.prisma`.<br>2. تعديل `SUPPORTED_PHASE1_ENTITIES` في `custom-fields.service.ts`.<br>3. إضافة مجموعات الصلاحيات في `packages/shared/src/permissions.ts`.<br>4. إضافة تبويبات وشاشات يدوياً في `apps/admin-web/src/app/dashboard/page.tsx` و`apps/app/App.tsx`. | ← نفس التعديلات الموزعة في النواة لكل قطاع | ← نفس التعديلات الموزعة في النواة لكل قطاع |
| **مخاطر التأثير على المدارس الحالية** | إغلاق قطاع `LIBRARY` قد يترك غرامات معلقة في `SEC-09`؛ وتعديل `School` JSON يزيد تضخم جدول المدرسة | تداخل جدول دوام الموظف مع `TeacherChatSettings` ومفهوم `Staff` الحالي | كسر علاقات العهدة إذا حُذف فصل (`GAP-047`) أو موظف |
