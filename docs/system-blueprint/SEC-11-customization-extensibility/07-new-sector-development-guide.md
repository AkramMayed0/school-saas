# 07 — الدليل العملي لإضافة قطاع جديد (`New Sector Development Guide`)

> **دراسة حالة افتراضية كاملة:** إضافة قطاع **`Library Management` (`SEC-12-LIBRARY`)** — **للتوضيح الهندسي فقط؛ يُمنع تنفيذ الأمر أو إنشاء القطاع فعلياً في هذه المرحلة**.

## 1. الخطوات الـ `17` لإضافة قطاع جديد

| الخطوة | ما يفعله المطور | ما يُعاد استخدامه من النواة |
| :-: | :--- | :--- |
| **1–2** | تحليل نطاق القطاع وتحديد `required` و`optional` dependencies (`SEC-01`, `SEC-02`, واختيارياً `SEC-05/07`) والمؤسسات المستهدفة | معايير `SectorManifest` |
| **3** | إنشاء هيكل الملفات في `apps/api/src/modules/library/` (أو مستقبلاً عبر `pnpm generate:sector library`) | قوالب `Developer SDK` |
| **4** | كتابة `library.manifest.ts` بجميع المعرفات والقدرات | `defineSectorManifest()` |
| **5–6** | تصميم `Domain Models` وإضافة `LibraryBook`, `BookLoan` في `schema.prisma` + `Migration` | `PrismaService` وعزل `schoolId` |
| **7** | تعريف الصلاحيات (`library.book.*`) في الـ `Manifest` | تسجيل `Deny-by-default` في `SEC-02` |
| **8** | تعريف الإعدادات (`library.loan.maxDays`) بصورة `Typed` | `Typed Configuration Registry` |
| **9** | تسجيل `LibraryBook` ككيان قابل للتخصيص في `EntityRegistry` | `CustomFieldsService` |
| **10–11** | تطوير `LibraryService` و`LibraryController` مع تفويض مبني على الصلاحيات (`Permission-based` لا `RolesGuard` وحده) يغطي: `Authentication`, `Organization Context`, `Institutional Entitlement`, `Module Enablement`, `Required Permission`, `Resource Scope`, `Access Conditions`, `Effective Security Policy` + `Deny-by-default` | `JwtAuthGuard`, `RolesGuard`, `@RequirePermission`, `ModuleAccessGuard`, `AccessScopeService` |
| **12** | إضافة واجهات `Next.js` و`Expo` ومساهمات القائمة المحمية | مكونات الواجهة المشتركة |
| **13** | ربط القطاعات عبر `IStudentEligibilityContract` (`Sync`) و`library.loan.overdue` (`Async`) | `@school-saas/shared` و`Outbox` |
| **14–15** | كتابة اختبارات `manifest.spec.ts` و`Tenant Isolation` و`E2E` | `createManifestTestHarness()` |
| **16–17** | النشر (`Availability`)، التفعيل للمدرسة، والترقية/التعطيل الآمن (`ArchivedAccess`) | `SchoolModule` و`AuditLog` |

---

## 2. هيكل الملفات المقترح وأمر التوليد المستقبلي

```text
apps/api/src/modules/library/
├── library.manifest.ts       # التعريف الكامل (صلاحيات، إعدادات، كيانات، أحداث)
├── library.module.ts         # NestJS Module
├── library.controller.ts     # REST APIs المحمية
├── library.service.ts        # منطق العمل المستقل
├── contracts/                # عقود التكامل المعلنة
└── tests/
    ├── library.manifest.spec.ts
    └── library.isolation.e2e-spec.ts
```

- **أمر التوليد المستقبلي (`pnpm generate:sector library`):** يولّد هيكل المجلد وملف الـ `Manifest` الأولي والاختبار الهيكلي وسطر التسجيل، **بينما يكتب المطور `Prisma Schema` ومنطق العمل والواجهات المتخصصة يدوياً**.
