# قائمة تحقق حماية الفرع `main` والاستثناء الإجرائي المؤقت (`GitHub Branch Protection Checklist`)

> **حالة الفرع المثبتة (`Branch Status`):** `protected: false` على الفرع `main`.
> **تشخيص القيد (`Plan Limitation`):** تعيد واجهتا `Branch Protection` و`Rulesets` على `AkramMayed0/school-saas` رمز **`HTTP 403`** لأن المستودع خاص (`Private`) على خطة لا تدعم الحماية الآلية. تعديل `.github/workflows/ci.yml` لا يفعّل الحماية تلقائياً.

---

## 1. الاستثناء المؤقت المعتمد (`OD-003` — موثق في Issue #23)

بموجب قرار المالك المعتمد بتاريخ `2026-12-14` (`OD-003`):
- **نطاق الاستثناء:** يُسمح مؤقتاً بالمضي في إجراءات الدمج بدون تفعيل آلي لحماية الفرع على GitHub نظراً لقيد الخطة الحالية.
- **مدة الصلاحية:** يسري هذا الاستثناء حتى تاريخ **`2027-01-13`**، أو ينتهي قبل ذلك فور توفر الحماية التقنية وتفعيلها؛ وأي تجديد يتطلب مراجعة وموافقة صريحة من المالك (`Akram`).
- **الضوابط الإجرائية الإلزامية (`Procedural Controls — ليست بديلاً عن الإنفاذ التقني`):**
  1. يُمنع الدفع المباشر (`Direct Push`) إلى `main`؛ جميع التغييرات عبر `Pull Request` فقط.
  2. **`Akram` وحده** يصرّح بالدمج وينفذه وفق اتفاق الفريق.
  3. يجب نجاح فحص **`verify`** للالتزام المرشح الدقيق (`Exact Candidate SHA`) ولمرشح الدمج الحالي (`Current Merge Candidate`).
  4. يشترط اجتياز **المراجعة الهندسية المستقلة** واعتماد المالك الصريح قبل الدمج.
  5. إعادة التحقق بعد أي التزامات جديدة أو تغييرات ذات صلة على الفرع الأساسي.
  6. إبقاء المستودع خاصاً (`Private`)، وتوثيق الـ `SHA` المقبول بدقة قبل الدمج.

---

## 2. خطوات التفعيل التقني المطلوبة فور دعم الخطة (`GitHub Pro / Team`)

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
