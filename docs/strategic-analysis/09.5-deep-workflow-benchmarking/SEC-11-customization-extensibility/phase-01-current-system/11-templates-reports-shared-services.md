# 11 — القوالب، التقارير، والخدمات المشتركة (`Templates, Reports & Shared Services`)

## فصل قدرات المنصة المشتركة عن مسؤوليات القطاعات المتخصصة (`AS-IS`)

| القدرة | الوضع الحالي (`AS-IS`) | التصنيف المقترح: منصة مشتركة (`SEC-11/Core`) أم قطاع متخصص؟ |
| :--- | :--- | :--- |
| **`Configuration Templates`** | قوالب `ApplyPresetDto` للحقول الديناميكية فقط؛ لا قوالب لسياسات المدارس | **قدرة منصة مشتركة (`SEC-11`)** |
| **`Role Templates`** | `DEFAULT_ROLE_TEMPLATES` في `packages/shared/src/permissions.ts` | **قدرة منصة مشتركة (`SEC-02/11`)** |
| **`Document Templates`** | طباعة HTML ثابتة في `apps/admin-web/src/lib/print.ts` (شهادات/إيصالات) | محرك القوالب **مشترك**؛ المحتوى **متخصص** (`SEC-06/09`) |
| **`Notification Templates`** | نصوص عربية ثابتة (`Hardcoded`) في `communication.service.ts` و`finance.service.ts` | القوالب والـ Push **مشترك (`SEC-08`)**؛ المحفز **متخصص** |
| **`Custom Reports` & `Filters`** | فلاتر `CustomFieldFilterInput` (`9` معاملات) في `custom-fields`؛ تقارير ثابتة بالبقية | محرك الفلاتر **مشترك**؛ مؤشرات القطاع **متخصصة** |
| **`Audit Logging`** | `AuditLogService` في `core/audit-log/` (تغطي `CustomFields` و`SchoolAdmin`؛ **غائبة عن `Finance/Communication/Ministry`** `GAP-006`) | **قدرة منصة مشتركة (`SEC-02`)** |
| **`File Management`** | **غير موجود** (`GAP-051`)؛ لا يوجد تخزين ملفات بالمنصة | **قدرة منصة مشتركة (`Core Storage`)** |
| **`Import` and `Export`** | استيراد جماعي للطلاب في `BulkImportStudentsPanel.tsx` + `csv.ts` (مع حماية Formula Injection) | محرك الاستيراد/CSV **مشترك**؛ قواعد الربط **متخصصة** |
| **`Event Contracts`** | `EventEmitterModule.forRoot()` في `app.module.ts` بدون `Outbox` أو سجل عقود موحد | **قدرة منصة مشتركة (`Core Event Bus`)** |
