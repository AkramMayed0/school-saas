# 22 — دليل المطور المبدئي لإضافة قطاع جديد (`New Sector Development Guide`)

> **مثال افتراضي توضيحي:** إضافة قطاع `Library Management` (`SEC-12-LIBRARY`) — **للتوضيح التصميمي فقط ولا يُنفذ الآن**.

## خطوات المطور التسع في التصميم المستهدف
1. **تصميم البيانات:** إضافة نماذج `LibraryBook` و`BookLoan` في `schema.prisma` (مع `schoolId`) وتشغيل `Migration`.
2. **إنشاء هيكل الوحدة:** إنشاء مجلد `apps/api/src/modules/library/` (أو توليده مستقبلاً بأمر `pnpm generate:sector library`).
3. **كتابة `library.manifest.ts`:** تعريف `sectorId: 'SEC-12-LIBRARY'`، الاعتماديات (`SEC-01`, `SEC-02`, `SEC-05`)، الصلاحيات (`library.book.*`)، الإعدادات (`library.loan.maxDays`)، والكيانات القابلة للتخصيص.
4. **تنفيذ منطق العمل:** كتابة `LibraryService` و`LibraryController` مع `@RequirePermission` و`ModuleAccessGuard`.
5. **الربط عبر العقود:** استهلاك `IStudentEligibilityContract` من `SEC-05` وإصدار أحداث `library.loan.overdue` دون الوصول المباشر لجداول `Student`.
6. **التسجيل المركزي:** إضافة `LibraryModule` و`libraryManifest` في قائمة التسجيل الموحدة.
7. **واجهات `Web / Mobile`:** إضافة صفحات المكتبة ومساهمات القائمة المحمية بالصلاحية وتفعيل الوحدة.
8. **الاختبارات:** تشغيل `manifest.spec.ts` (فحص الدورات والتكرار) + اختبارات العزل (`Tenant Isolation`) والـ `E2E`.
9. **النشر والتفعيل:** نشر الإصدار على المنصة (`Availability`) ثم تفعيله انتقائياً للمدارس (`School Enablement`).
