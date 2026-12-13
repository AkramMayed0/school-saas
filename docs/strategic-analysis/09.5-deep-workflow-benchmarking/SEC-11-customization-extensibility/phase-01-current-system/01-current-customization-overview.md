# 01 — النظرة العامة لتقييم التخصيص وقابلية التوسع (`AS-IS`)

## 1. الخلاصة التقييمية للوضع الحالي

يمتلك النظام الحالي (`school-saas`) **نواة أولية واعدة** للتخصيص على مستوى المدرسة الفردية (خاصةً في `CustomFieldsService` للطلاب، وثلاثة كائنات سياسات JSON في `School`، وتخطيط لوحة التحكم، ونظام `CustomRole` و`SchoolModule`)، **لكنه يفتقر إلى معمارية منصة موحدة (`Extensible Platform Core`)**؛ فالامتداد لإضافة قطاع جديد أو كيان ديناميكي جديد لا يزال يتطلب تعديلات يدوية موزعة في قاعدة البيانات والخادم والباقة المشتركة والويب والجوال.

## 2. تقييم القدرات الاستراتيجية التسع (`AS-IS`)

| القدرة المطلوبة | التقييم الحالي | الأدلة الفعلية من الكود |
| :--- | :---: | :--- |
| **1. دعم مدارس باحتياجات مختلفة** | **جزئي** | `gradingConfig`, `enrollmentConfig`, `studentPolicyConfig` في `School` (`schema.prisma:54-56`) |
| **2. تخصيص البيانات والنماذج والسياسات** | **جزئي** | `CustomFieldsService` يدعم `STUDENT` فقط (`L53-55`)؛ `StudentPolicySettingsPanel` غير معروض (`GAP-033`) |
| **3. تخصيص الأدوار ونطاق الوصول** | **متقدم نسبياً** | `CustomRole`, `PERMISSION_TREE` (36+ صلاحية), `DEFAULT_ROLE_TEMPLATES`, `AccessScopeService` |
| **4. إضافة وظائف وكيانات جديدة** | **يدوي بالكامل** | يتطلب تعديل `schema.prisma`, `AppModule`, `permissions.ts`, `dashboard/page.tsx`, `App.tsx` |
| **5. إضافة قطاعات كاملة مستقبلاً** | **محدود بـ Compile-time** | `enum ModuleKey` ثابت بـ 6 قيم (`GROUPS, COMMUNICATION, ATTENDANCE, HOMEWORK, TRANSPORT, FINANCE`) |
| **6. تفعيل/تعطيل الوحدات لكل مدرسة** | **موجود** | `SchoolModule` + `ModuleAccessGuard` (`module-access.guard.ts:18-71`) |
| **7. إعادة استخدام الخدمات المشتركة** | **جزئي** | `PrismaModule`, `AuditLogModule`, `AccessScopeModule`, `CustomFieldsModule`, `EventEmitter2` |
| **8. التطوير دون نسخ برمجية منفصلة** | **موجود (Single Codebase)** | عزل عبر `schoolId` وتخصيصات JSON وحقول ديناميكية في نفس المستودع |
| **9. عزل المدارس وسلامة البيانات** | **قوي في النواة مع ثغرات** | عزل `schoolId` و`AuditLog`، مع ثغرات موثقة (`GAP-016, 040, 059, 060`) |
