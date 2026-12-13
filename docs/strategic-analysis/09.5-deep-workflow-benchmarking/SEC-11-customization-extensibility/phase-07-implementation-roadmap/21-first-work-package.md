# 21 — حزمة العمل الأولى (`First Work Package — Team Launch`)

> **تنبيه التنسيق:** المهام الأربع متوازية من حيث التنفيذ الأولي لكنها **ليست مستقلة تماماً** (تتداخل `003` و`004` في `CustomFieldsService` و`CustomRolesService`)، ولا تبدأ إلا بعد اعتماد أكرم لقائمة ما قبل الانطلاق.

## 1. قائمة التحقق قبل الانطلاق (`Pre-Start Checklist`)
- **خط الأساس المشترك (`Shared Repository Baseline`):** سحب أحدث نسخة من `main` والتحقق من نجاح `pnpm --filter @school-saas/shared build` و`pnpm --filter @school-saas/api test` محلياً.
- **القواعد الهندسية الدنيا (`Minimum Engineering Rules` — يعتمدها أكرم لا المطورون):** حظر الرفع لـ `main`، الالتزام بـ `Allowed Files`، فحص `@RequirePermission` وعزل `schoolId`، وعدم توسيع النطاق دون موافقة أكرم.
- **مسؤولية المراجعة والتكامل:** يراجع زميلٌ الـ `PR` تقنياً أولاً (`Peer Review`)، ثم يراجع **`Akram`** القبول النهائي، وتُعاد اختبارات التكامل كاملة على النسخة المدمجة بعد كل دمج.

## 2. توزيع المهام، ملكية الملفات، وترتيب الدمج

| المهمة (المالك المؤقت) | ملكية الملفات (`File Ownership`) | ترتيب الدمج | الملف المفصل |
| :--- | :--- | :---: | :--- |
| **`TSK-11-002`** (`Developer B`) | `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS`, مسودة `AGENTS.md` | **1** | [TSK-11-002.md](./first-work-package/TSK-11-002.md) |
| **`TSK-11-001`** (`Developer A`) | `.github/workflows/ci.yml`, `apps/api/package.json` | **2** | [TSK-11-001.md](./first-work-package/TSK-11-001.md) |
| **`TSK-11-003`** (`Developer C`) | `apps/api/src/core/custom-fields/*`, `apps/api/src/core/roles/*` | **3** | [TSK-11-003.md](./first-work-package/TSK-11-003.md) |
| **`TSK-11-004`** (`Developer D`) | `apps/api/src/core/audit-log/*` + نقاط الكتابة *(Rebase فوق `003`)* | **4** | [TSK-11-004.md](./first-work-package/TSK-11-004.md) |
