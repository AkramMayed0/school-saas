# التحليل التقني والبرمجي للنظام الحالي (Technical Analysis AS-IS)

> **الهدف:** تقييم البنية البرمجية، الأمان، الأداء، جودة الكود، التكامل، والاختبارات في النظام الحالي، وتوثيق المشكلات التقنية المرصودة بأدلتها.

---

## 1. المكدس التقني والبنية المعمارية (Tech Stack)

| الطبقة | التقنية المعتمدة | الملاحظات المثبتة |
| :--- | :--- | :--- |
| **إدارة المستودع** | `pnpm workspaces` + `TypeScript 5.7` | حزمة مشتركة `@school-saas/shared` توحّد الأنواع والقواعد بين الخادم والواجهات. |
| **الخادم الخلفي** | `NestJS 11` + `Prisma 6` + `MySQL` | بنية معيارية (`core/` + `modules/`)، بادئة `/api`، تحقق عبر `class-validator`. |
| **الاتصال اللحظي** | `Socket.IO` (`/ws/communication`) | تحقق من JWT و`tokenVersion` وعضوية المدرسة والمجموعة قبل الانضمام للغرف. |
| **لوحة الويب** | `Next.js 15` (App Router) + `React 19` + `Tailwind` | دعم RTL/LTR وDark/Light، تصدير CSV محصّن، استيراد Excel محمي من هجمات Zip/Formula. |
| **تطبيق الجوال** | `Expo 58` + `React Native 0.88` | تنقل مخصص بـ `useState` بدون `React Navigation`؛ التحديث عبر Polling كل 8 ثوانٍ + WebSocket للمحادثات والمجموعات. |

---

## 2. نقاط القوة التقنية المثبتة (Observed Strengths)

1. **عزل المستأجرين ونطاق الوصول (`Multi-Tenancy & Scoping`):**
   - `RolesGuard` يتحقق من `x-school-id` وعضوية المستخدم النشطة في المدرسة ([roles.guard.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/guards/roles.guard.ts)).
   - `AccessScopeService` يمنع تصعيد الصلاحيات عبر تعدد الأدوار (مثلاً معلم وهو ولي أمر في نفس المدرسة) ([access-scope.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/access-scope/access-scope.service.ts)).
2. **الأمان في التعامل مع البيانات والملفات:**
   - إبطال التوكنات عند تغيير كلمة المرور أو إعادتها عبر `tokenVersion`.
   - إخفاء الحقول الحساسة في `AuditLogService`، وتطبيق Fail-Closed عند تصدير CSV للطلاب (يفشل التصدير إذا فشل تسجيل التدقيق).
   - حماية استيراد وتصدير Excel/CSV من حقن المعادلات (`=`, `+`, `-`, `@`) وهجمات OOXML/Zip Bombs ([student-import-limits.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/lib/student-import-limits.ts)).
   - قفل تفاؤلي (`version`) + قفل صفوف قاعدة البيانات (`FOR UPDATE`) عند تعديل بيانات الطالب لمنع تعارض التعديلات المتزامنة.

---

## 3. المشكلات والديون التقنية الأولية (Technical Findings)

| المعرف | المشكلة التقنية | الدليل ومسار الملف | الأثر والمخاطرة |
| :--- | :--- | :--- | :--- |
| `FND-10` | **تخزين `RateLimitGuard` في الذاكرة المحلية (`In-Memory`)** | [rate-limit.guard.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/guards/rate-limit.guard.ts) (`MAX_BUCKETS = 10_000`) | لا يعمل بشكل موحد عند التوسع الأفقي (تعدد الخوادم/Containers)، وهو ما يتطلب Redis عند النشر الوزاري. |
| `FND-11` | **تكرار منطق عزل الفصول (`Scoping Duplication`)** | [school-admin.service.ts#L66](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/school-admin/school-admin.service.ts#L66) مقابل `AccessScopeService` | الدالة المكررة لا تتعامل مع المستخدمين ذوي الأدوار المخصصة فقط، وقد تؤدي لتباين أمني مستقبلاً. |
| `FND-12` | **مدخلات بدون DTOs محققة في التواصل والمجموعات** | [communication.controller.ts#L109](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/communication/communication.controller.ts#L109) و`groups.controller.ts` | استخدام أنواع TypeScript مضمنة (`{ content: string }`) بدلاً من كلاسات DTO يجعل `ValidationPipe` لا يطبق قواعد `class-validator`. |
| `FND-13` | **تخزين الدرجات بدون مفاتيح أجنبية (`ExamGrade`)** | [schema.prisma#L674-L688](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/prisma/schema.prisma#L674-L688) | `subjectName` و`term` نصوص حرة؛ تغيير اسم مادة أو سنة دراسية لا ينعكس على الدرجات ويعقّد التقارير الوزارية. |
| `FND-14` | **قصر الحقول الديناميكية على كيان `STUDENT` برمجياً** | [custom-fields.service.ts#L248](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/custom-fields/custom-fields.service.ts#L248) | كيانات `STAFF, PARENT, CLASSROOM, BUS, INVOICE` معطلة، وحقل `Bus.customFields` يُحفظ بدون تحقق من المحرك. |
| `FND-15` | **خطأ توجيه الصفحة الرئيسية لمسؤول الوزارة** | [apps/admin-web/src/app/page.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/app/page.tsx) | إذا دخل مسؤول الوزارة إلى `/` يُوجَّه إلى `/dashboard` بدلاً من `/ministry` (بعكس صفحة `/login`). |
| `FND-16` | **فجوة التغطية بالاختبارات الآلية** | `apps/api/test/` (4 ملفات فقط)، `admin-web` (0)، `app` (0) | وحدات المالية، النقل، الحضور، الواجبات والدرجات، المجموعات، الترحيل السنوي، والوزارة غير مغطاة بأي اختبار آلي. |
| `FND-17` | **تخزين التوكن في الذاكرة فقط في تطبيق الجوال** | [apps/app/App.tsx](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/app/App.tsx) | إغلاق التطبيق يجبر المستخدم على إعادة تسجيل الدخول في كل مرة (لا يوجد `SecureStore` أو `AsyncStorage`). |
| `FND-18` | **عدم استدعاء `GET /auth/me` في `admin-web`** | [apps/admin-web/src/lib/api.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/lib/api.ts) | تعتمد الواجهة كلياً على `localStorage`؛ تعديل صلاحيات المستخدم أو فصله لا ينعكس لحظياً حتى يعيد تسجيل الدخول. |
