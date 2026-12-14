# قائمة تحقق حماية الفرع `main` (`GitHub Branch Protection Checklist`)

> **ملاحظة حوكمة (`TSK-11-001` / Issue #23):**
> تعديل `.github/workflows/ci.yml` داخل المستودع **لا يفعّل** حماية الفرع تلقائياً. وبحسب الفحص الفعلي عبر `GitHub API`، فإن حماية الفرع وقواعد المستودع (`Branch Protection` / `Rulesets`) على `AkramMayed0/school-saas` **غير مفعّلة حالياً (`HTTP 403`)** لأن المستودع خاص (`Private`) على خطة لا تدعم هذه الميزة.

## خطوات التفعيل المطلوبة من المالك (`Akram`) عند الترقية إلى `GitHub Pro / Team` أو تحويل المستودع لعام:
1. الانتقال إلى: `Settings` → `Branches` → `Add branch protection rule` (أو `Rulesets`).
2. تعيين `Branch name pattern`: `main`.
3. تفعيل `Require a pull request before merging`:
   - تفعيل `Require approvals` (`1` على الأقل).
   - تفعيل `Require review from Code Owners` (لإنفاذ `.github/CODEOWNERS`).
   - تفعيل `Dismiss stale pull request approvals when new commits are pushed`.
4. تفعيل `Require status checks to pass before merging`:
   - تفعيل `Require branches to be up to date before merging`.
   - إضافة فحص الحالة المطلوب: **`verify`** (الاسم الدقيق للـ job في `.github/workflows/ci.yml`).
5. تفعيل `Do not allow bypassing the above settings` (بما في ذلك المدراء).
6. منع `Force pushes` وحذف الفرع `main`.
