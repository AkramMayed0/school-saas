# 03 — خطة معالجة الثغرات الأمنية (`Security Remediation Plan`)

> **التزام:** لا يتم تعديل أي كود في هذه المرحلة؛ هذه خطة هندسية لتنفيذها في `R0` قبل أي إطلاق.

| GAP ID | دليل الكود وإعادة الإنتاج | الأثر والحل المقترح | الملفات المتأثرة | اختبارات الانحدار ومعيار القبول | بوابة الإطلاق |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **`GAP-004`** | `groups.controller.ts` & `communication.controller.ts` تستخدمان `@Roles` دون `@RequirePermission` | تجاوز صلاحيات الأدوار المخصصة؛ **الحل:** إضافة `@RequirePermission` لكل مسار | Controllers + `PermissionsGuard` | اختبار رفض `403` لدور مخصص بلا صلاحية | **Blocker** |
| **`GAP-007`** | `apps/app/App.tsx:62` تحفظ `token` في `useState` بالذاكرة | ضياع الجلسة عند الإغلاق؛ **الحل:** `expo-secure-store` + مسح عند الخروج | `App.tsx`, `api.ts` | بقاء الجلسة بعد إعادة التشغيل ومسحها عند الخروج | **Blocker** |
| **`GAP-027`** | أنواع مضمنة في `communication.controller.ts:109` و`groups.controller.ts:121,182,214`؛ و`GroupsPanel.tsx` لا تستدعي `read` | تعطيل `class-validator`؛ **الحل:** إنشاء DTOs محققة + استدعاء `read` بالويب | Controllers, DTOs, `GroupsPanel.tsx` | رفض حقول غير مصرح بها `400`؛ تصفير العداد بالويب | **Blocker** |
| **`GAP-059`** | `communication.service.ts:403-417` تستعلم بـ `userId` دون `schoolId` | اختلاط إشعارات المدارس؛ **الحل:** تمرير `req.schoolId` في الاستعلام والتحديث | `communication.controller.ts`, `service.ts` | مستخدم بمدرستين يرى إشعارات المدرسة النشطة فقط | **Blocker** |
| **`GAP-060`** | `groups.service.ts:85-114` لا تتحقق من عضوية `TEACHER` في المجموعة | إضافة أي معلم أعضاء لأي مجموعة؛ **الحل:** التحقق من العضوية/الإنشاء/الإدارة | `groups.service.ts` | رفض `403` عند محاولة معلم غير عضو إضافة أعضاء | **Blocker** |
| **`GAP-061`** | `communication.service.ts:44-49, 114-122` تتيح لأي كادر مراسلة أي طالب | تواصل غير مقيد؛ **الحل:** تقييد المعلم بطلاب/أولياء صفوفه عبر `SEC-04` | `communication.service.ts`, `access-scope.service.ts` | رفض `403` لمراسلة طالب لا يدرسه المعلم | **Blocker** |
| **`GAP-058`** | `0` اختبارات `Unit` لـ `Groups/Communication` | مخاطر أعطال صامتة؛ **الحل:** تغطية `Unit + E2E` لكل المسارات | `apps/api/test/` | نجاح 100% من اختبارات `SEC-08` في `CI` | **Blocker** |
| **`GAP-001`** | `rate-limit.guard.ts` بالذاكرة (`MAX_BUCKETS=10_000`) | **تقييم للطيار:** مقبول لطيار عقدة واحدة؛ ينتقل لـ Redis عند تعدد النسخ (`Growth`) | `rate-limit.guard.ts` | لا يمنع `Pilot` أحادي العقدة؛ **إلزامي قبل `Multi-Node`** | `Growth Gate` |
| **`GAP-006`** | غياب `AuditLog` في `Groups/Communication` | غياب الأثر الرقابي للحذف والطرد؛ **الحل:** تسجيل `AuditLog` للعمليات الحساسة | `groups.service.ts`, `communication.service.ts` | تحقق من وجود سجل `AuditLog` بعد حذف/طرد/بلاغ | **Blocker** *(للحذف/البلاغات)* |
