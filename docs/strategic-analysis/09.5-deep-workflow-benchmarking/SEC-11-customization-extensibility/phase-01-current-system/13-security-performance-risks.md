# 13 — المخاطر الأمنية والأدائية والتشغيلية للتخصيص (`AS-IS Risks`)

| فئة الخطر | الوصف والتحليل في الوضع الحالي (`AS-IS`) | الدليل / الارتباط |
| :--- | :--- | :--- |
| **`Cross-tenant Leakage` & `Privilege Escalation`** | `CustomFieldsController` يفحص `@Roles` دون `@RequirePermission('custom_fields.manage')`؛ وبعض الجداول (`Classroom.customFields`) غير محمية عبر `CustomFieldsService` | `custom-fields.controller.ts:41-50`, `GAP-004` |
| **`Unauthorized Config Changes` & `Drift`** | غياب `PolicyVersion` و`History` يتيح لأي مسؤول مدرسة استبدال `enrollmentConfig/studentPolicyConfig` فوق القيم القديمة دون سجل من غيّر ماذا ومتى (`AuditLog` غائب عن تحديث السياسات) | `school-admin.service.ts`, `GAP-006` |
| **`Unsafe Dynamic Queries` & `Performance`** | تخزين القيم في `customFields Json?` يحد من كفاءة الفهرسة عند الفلترة المعقدة عبر آلاف الطلاب مع غياب فهارس JSON المخصصة | `schema.prisma`, `custom-fields.service.ts` |
| **`Invalid Configurations` & `Migration`** | تغيير `fieldType` أو حذف خيارات من `SELECT` في `CustomFieldDefinition` لا يعالج البيانات القديمة المخزنة في `StudentProfile.customFields` | `custom-fields.service.ts` |
| **`Data Loss` عند تعطيل الوحدات** | `ModuleAccessGuard` يمنع الوصول فوراً عند `isActive=false` أو انتهاء `expiresAt`، لكنه لا يوضح كيف تتعامل القطاعات المعتمدة (مثل فواتير معلقة أو إشعارات) عند التعطيل المفاجئ | `module-access.guard.ts:56-66` |
| **`Uncontrolled Workflow` & `Breaking Changes`** | غياب حراس انتقالات الحالات (`GAP-035`) والاعتماد على `Direct DB Access` بين الوحدات يزيد خطر كسر القطاعات عند أي تعديل مستقبلي | `school-admin.service.ts:1711-1839` |
| **`Cache Invalidation`** | حالياً لا يوجد Cache موزع للسياسات (تُقرأ من DB في كل طلب)، ما يجعل التحضير للـ Cache مستقبلاً بحاجة لاستراتيجية إبطال فوري | `school-admin.service.ts` |
