# 09 — تخطيط العمل المتوازي (`Parallel Work Planning`)

> **قاعدة التوزيع:** **لا تُعد مهام `TSK-11-001..004` مستقلة تماماً**؛ حيث تتداخل `TSK-11-003` و`TSK-11-004` في `custom-fields.service.ts` و`custom-roles.service.ts`. يُسمح بالعمل المتوازي مع **تحديد ملكية الملفات وترتيب الدمج وإعادة الاختبارات على النسخة المدمجة**.

## 1. تنسيق الحزمة الأولى (`FWP`) ومسارات العمل (`Developer A/B/C/D` مؤقتاً)

| المهمة (المالك المؤقت) | الملفات المسموحة (`Allowed`) | الملفات المشتركة وتضارب الدمج (`Shared & Conflicts`) | ترتيب الدمج (`Merge Order`) | اختبارات الانحدار المطلوبة بعد الدمج |
| :--- | :--- | :--- | :---: | :--- |
| **`TSK-11-002`** (`Dev B`) | `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS`, مسودة `AGENTS.md` | لا تتداخل برمجياً | **1** | فحص الروابط والتنسيق |
| **`TSK-11-001`** (`Dev A`) | `.github/workflows/ci.yml`, `apps/api/package.json` (سكربتات الاختبار فقط) | `apps/api/package.json` (تنسيق إذا أُضيف ملف اختبار جديد) | **2** | تشغيل `pnpm --filter @school-saas/api test` + `typecheck` + `lint` |
| **`TSK-11-003`** (`Dev C`) | `apps/api/src/core/custom-fields/*`, `apps/api/src/core/roles/*`, اختبارات `003` | **`custom-fields.service.ts` و`custom-roles.service.ts`** (مشتركة مع `004`) | **3** | تشغيل كامل `api test` + اختبارات عزل المدارس و`403` |
| **`TSK-11-004`** (`Dev D`) | `apps/api/src/core/audit-log/*`, نقاط الكتابة في `custom-fields`/`roles`/`School`, اختبارات `004` | **تعيد التمركز (`Rebase`) فوق `TSK-11-003`** قبل الدمج النهائي | **4** | إعادة تشغيل كامل `pnpm --filter @school-saas/api test` على النسخة المدمجة |

- **نقاط التكامل والتجميد:** تعديلات `schema.prisma` تُنسّق تسلسلياً (مهمة واحدة تعدل الـ Schema في المرة الواحدة)؛ وتُجمّد عقود `@school-saas/shared` في نهاية `R1` قبل بدء `R2` بالتوازي.
