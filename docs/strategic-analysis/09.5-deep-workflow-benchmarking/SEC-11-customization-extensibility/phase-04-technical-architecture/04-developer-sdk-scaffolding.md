# 04 — عدة المطور وأداة التوليد (`Developer SDK & Scaffolding`)

## 1. مكونات `Developer SDK` المقترحة (`@school-saas/shared` + `apps/api/src/core/extensibility`)

- **`Sector Manifest Types` & `Registration Helpers`:** دوال مثل `defineSectorManifest(manifest)` و`defineConfig(def)` للتحقق من الأنواع وقت الترجمة (`TypeScript`).
- **`Entity & Permission Helpers`:** `defineEntityContract(...)` و`definePermissions(sectorId, [...])` لضمان `Namespacing`.
- **`Event Contracts` & `Test Utilities`:** عقود أحداث مكتوبة + `createManifestTestHarness()` لاختبار عدم وجود دورات أو تصادم مفاتيح في `CI`.
- **`Architecture Validation`:** قاعدة `ESLint` أو اختبار `Jest` يمنع استيراد `PrismaService` لجداول قطاع آخر مباشرة.

---

## 2. أداة التوليد المستقبلية (`pnpm generate:sector library`) — دراسة افتراضية

| ما يمكن توليده تلقائياً (`Scaffolded`) | ما يجب أن يكتبه المطور يدوياً (`Manual`) |
| :--- | :--- |
| مجلد `apps/api/src/modules/library/` و`library.module.ts` | **`Prisma Schema` والعلاقات** (لا يولدها السكربت تلقائياً) |
| هيكل `library.manifest.ts` مع `sectorId` وصلاحيات أولية | **منطق العمل (`Domain Services`)** وقواعد التحقق |
| ملف `library.manifest.spec.ts` (اختبار العقد والاعتماديات) | واجهات `React` وشاشات `Expo` المتخصصة |
| مسار تسجيل في `SECTOR_MANIFESTS` وقالب توثيق القطاع | `Migrations` واختبارات التكامل (`E2E`) |

- **نقاط التعديل المتبقية في النواة عند إضافة قطاع (`Minimized, not Zero`):** (1) إضافة النماذج في `schema.prisma` + `Migration`، (2) استيراد الـ `Module` و`Manifest` في السجل المركزي، (3) إضافة مسارات `Web/Mobile` الخاصة بالقطاع عند الحاجة.
