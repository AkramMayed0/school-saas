# التحليل الإداري والحوكمة للنظام الحالي (Administrative Analysis AS-IS)

> **الهدف:** تحليل كيفية إدارة المدرسة للهيكل التنظيمي، والصلاحيات، والسياسات، والترحيل السنوي، والتدقيق الإداري في الوضع الراهن.

---

## 1. الهيكل الإداري والصلاحيات (`RBAC`)

**[حقيقة مثبتة]** يجمع النظام بين نموذجين للصلاحيات:
1. **الأدوار الثابتة (`SchoolRole`):** 6 أدوار (`SCHOOL_ADMIN`, `VICE_PRINCIPAL`, `SUPERVISOR`, `TEACHER`, `PARENT`, `STUDENT`).
2. **الأدوار المخصصة الشجرية (`CustomRole`):** 7 قوالب افتراضية و36 صلاحية دقيقة في `PERMISSION_TREE` ([permissions.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/packages/shared/src/permissions.ts)).

```mermaid
flowchart TB
    SA["مدير المدرسة\nSCHOOL_ADMIN"] --> VP["وكيل المدرسة\nVICE_PRINCIPAL"]
    VP --> SAFF["شؤون الطلاب\nSTUDENT_AFFAIRS"]
    VP --> SEC["السكرتارية\nSECRETARY"]
    VP --> ACC["المحاسب\nACCOUNTANT"]
    VP --> SUP["المشرف التربوي\nSUPERVISOR\n(مقيد بـ SupervisorScope)"]
    SUP --> TCH["المعلم\nTEACHER\n(مقيد بـ TeacherSubjectAssignment)"]
```

### ملاحظات إدارية حرجة في تطبيق الصلاحيات
- **[حقيقة مثبتة] (`FND-06`):** في `RolesGuard` ([roles.guard.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/guards/roles.guard.ts#L125-L134))، إذا وُضع `@Roles(...)` فقط دون `@RequirePermission(...)` على المسار البرمجي، فإن المستخدم الذي يملك دوراً مخصصاً (مثل المحاسب `ACCOUNTANT` أو شؤون الطلاب `STUDENT_AFFAIRS`) دون دور ثابت مطابق **يُمنع من الوصول**. وهذا ينطبق حالياً على مسارات حساسة مثل:
  - إنشاء خطط الأقساط وتعهدات الخروج في `FinanceController` (`POST /finance/invoices/installments`, `POST /finance/pledges`).
  - إدارة السنوات الدراسية والفصول والجدول وإعادة تعيين كلمة مرور الطالب في `SchoolAdminController`.
  - سجل التدقيق `GET /api/audit-logs`.
- **[حقيقة مثبتة] (`FND-07`):** في لوحة الإدارة (`apps/admin-web/src/app/dashboard/page.tsx#L411-L412`)، شرط `staffAllowed` في `useEffect` ينسى فحص `customRoles.length > 0`، مما يمنع تحميل البيانات تلقائياً لأي موظف يملك دوراً مخصصاً فقط دون دور ثابت.

---

## 2. إدارة الترحيل السنوي (`Year-End Rollover`)

**[حقيقة مثبتة]** يوفر النظام معالج ترحيل سنوي (`POST /api/school-admin/academic-years/rollover`) يقوم بـ:
- إنشاء سنة دراسية جديدة وتفعيلها.
- نسخ الفصول الدراسية من السنة السابقة.
- تسجيل قرار لكل طالب (`ACTIVE` للترفيع، `REPEATING` للإعادة، `SUPPLEMENTARY` للإكمال، `ON_HOLD`، `WITHDRAWN`، `GRADUATED`) وحفظه في سجل تاريخي (`StudentEnrollment`).
- **[استنتاج تحليلي]:** الاعتماد على قرار يدوي لكل طالب أمر مرن للمدارس الصغيرة، لكنه يفتقر حالياً إلى قواعد ترفيع آلية مبنية على درجات الطالب في `ExamGrade` (لأن `ExamGrade` غير مرتبط أصلاً بـ `AcademicYear` أو `Subject` كمفاتيح أجنبية).

---

## 3. إدارة السياسات والتخصيص الإداري

**[حقيقة مثبتة]** لدى المدرسة ثلاث حزم إعدادات مخزنة كـ `Json` في جدول `School`:
1. **سياسة القبول (`enrollmentConfig`):** تديرها شاشة `EnrollmentPolicyPanel` بشكل كامل (الحالة الافتراضية، رسوم الحجز، الدفعة الأولى).
2. **سياسة الدرجات (`gradingConfig`):** تديرها شاشة `GradesCertificatesPanel` (الفترات، الأوزان، سلم التقديرات).
3. **سياسة الطلاب والمنح (`studentPolicyConfig`):** شاشة `StudentPolicySettingsPanel.tsx` جاهزة ومستوردة في `dashboard/page.tsx` ([السطر 114](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/app/dashboard/page.tsx#L114))، **لكنها غير معروضة للمستخدم إطلاقاً (`FND-08`)**، مما يجعل تعديل إعدادات الانتساب والمسارات والمنح غير متاح من الواجهة.

---

## 4. الرقابة والتدقيق الإداري (`Audit & Accountability`)

- **[حقيقة مثبتة] (`FND-09`):** رغم وجود جدول `AuditLog` وخدمة `AuditLogService` القوية (التي تُخفي البيانات الحساسة تلقائياً)، فإن:
  1. لوحة الإدارة `admin-web` **لا تحتوي على أي شاشة لعرض سجل التدقيق** (`GET /api/audit-logs` غير مستخدم).
  2. التغييرات المالية (`FinanceService`) وتعديلات الأدوار (`CustomRolesService`) وعمليات الوزارة (`MinistryService`) والمنصة (`TenantsService`) **لا تسجّل في `AuditLog`** حالياً.
- **[حقيقة مثبتة]:** لا توجد في النظام آلية موافقات متعددة المستويات (`Approval Workflows`) لعمليات حساسة مثل: حذف فاتورة، منح خصم/منحة، نقل طالب، أو تعديل درجة بعد اعتمادها.
