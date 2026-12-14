# 01 — تحليل خط الأساس والتضاربات (`Baseline & Conflict Analysis`)

## 1. التحقق من خط الأساس المرجعي (`Repository Baseline Verification`)

أُعيد فحص المستودع المحلي والمراجع البعيدة (`git fetch --all --prune`) بتاريخ `2026-12-14` دون أي تعديل أو سحب أو دمج:

| المرجع | المسار / الفرع | `Commit SHA` الكامل | الحالة الموثقة |
| :--- | :--- | :--- | :--- |
| **خط الأساس المحلي (`main`)** | `school-saas` (`main`) | `5897830cf4136830dab69b4c1484d371854fd04c` | `docs: add system analysis, blueprints and engineering roadmap (#22)` |
| **المستودع البعيد (`origin/main`)** | `school-saas-review` (`HEAD`) | `9988e8f2d39b1569dfe1ad19655c49f918b83867` | يضم الالتزامات الخمسة الأولية لـ `TSK-11-001` .. `TSK-11-004` |

### الحفاظ على التعديلات المحلية
- بقيت التعديلات المحلية القائمة في `school-saas` (`docs/README.md`, `TSK-11-001.md`, `TSK-11-002.md`, `01-sector-overview.md`, ملفات `.zip`, `docs/.obsidian/`) محفوظة دون أي مساس.

---

## 2. حالة تصحيحات الحزمة الأولى (`TSK-11-001` .. `TSK-11-004`)

> **توثيق القيد (`Limitation & Baseline Revalidation Required`):**
> بعد تنفيذ `git fetch --all --prune` وفحص مستودع `school-saas-review`، تبيّن أن فروع التصحيح اللاحقة للمراجعة المستقلة الخاصة بمهام `TSK-11-001` .. `TSK-11-004` **غير متاحة في المراجع البعيدة حتى الآن** (آخر التزام مرئي هو `9988e8f2d39b1569dfe1ad19655c49f918b83867` على `origin/main`).
> - **القاعدة الإلزامية:** لا يُفترض قبول أي من `TSK-11-001..004`؛ ويجب **إعادة التحقق من خط الأساس (`Baseline Revalidation`)** بمجرد توفر وقبول تصحيحات الحزمة الأولى وقبل نقل أي مهمة متأثرة إلى `Ready`.

---

## 3. الملفات المشتركة وتحليل تضاربات الدمج (`Shared Files & Merge Conflicts`)

| الملف / الخدمة | المهام المتقاطعة | طبيعة التداخل وتصنيفه الصحيح |
| :--- | :--- | :--- |
| `apps/api/src/core/guards/roles.guard.ts` | `005A`, `005B`, (`003`) | **تضارب ملف مشترك (`Shared-File Coordination`) + تقاطع سلوكي:** `005A` تتحقق من `tokenVersion`/سياق المؤسسة؛ `005B` تمنع التمرير الصامت عند غياب محددات الوصول (`lines 76-78`). |
| `apps/api/src/core/auth/auth.controller.ts` & `auth.service.ts` | `005A`, `005C` | **تنسيق دمج (`Merge-Only`):** `005A` تضيف `POST /api/auth/logout` وتحدّث إبطال `tokenVersion`؛ `005C` تضبط حدود `@RateLimit` على مسارات `auth`. |
| `apps/api/src/core/guards/rate-limit.guard.ts` | `005C` (مالك حصري) | ملكية حصرية لـ `005C` (إزالة تزوير `x-school-id` وإصلاح المفتاح). |
| `apps/api/src/core/roles/custom-roles.service.ts` & `school-admin.service.ts` | `005A`, (`003`/`004` تصحيحات) | **تنسيق دمج مع تصحيحات `003`/`004`:** تعدّل `005A` نقاط إبطال `tokenVersion` عند تغيير الأدوار/الصلاحيات؛ لذا يجب أن تُبنى أو تُعاد تمركزها (`Rebase`) فوق النسخة المصححة من `003/004` عند الدمج، دون تحويل ذلك إلى عائق يمنع التحضير الموازي. |
| `apps/api/src/core/school-admin/school-admin.service.ts` & `*.controller.ts` | `005B`, `005D` (`Proposed`) | `005B` تعالج `DTOs` المضمنة و`RolesGuard` فقط؛ بينما تعالج `005D` المقترحة إضافة `@RequirePermission` وقيود إسناد الأدوار عبر المتحكمات. |
| `apps/api/package.json` & `apps/api/src/app.module.ts` | `001`, `005C` | إذا اعتمدت `005C` حزمة `@nestjs/throttler` بعد تحليل التوافق (`OD-04`)، فستعدل `package.json` و`app.module.ts` وتُدمج بعد `001` و`005B`. |

---

## 4. تداخل المسؤوليات الأمنية (`Overlapping Security Responsibilities`)

1. **`Authentication & Revocation` (`005A`) vs `Rate Limiting` (`005C`):** مسارات المصادقة الحساسة (`login`, `activate-parent`, `link-child`, `change-password`, `logout`) تحتاج حماية `005C` من الإغراق بالتكامل مع قواعد `005A` (مثل السماح بـ `logout` عند `mustChangePassword=true`).
2. **`Scope Guards` (`005B`) vs `Cross-Sector @RequirePermission` (`005D` المقترحة):**
   - `TSK-11-005B` تضمن عدم وجود `@Body()` غير محمي بـ `DTO` وعدم وجود مسار يمر عبر `RolesGuard` بلا محدد وصول صريح.
   - `TSK-11-005D` المقترحة تتولى مسح المتحكمات المتبقية خارج `custom-fields`/`custom-roles` لإغلاق `GAP-004`، ومنع تصعيد الصلاحيات في `createStaff`/`updateStaff`، وتقييد تسريب بيانات الطلاب الحساسة.
   - **قرار الفصل (`OD-03`):** يُمنع دمج نطاق `005D` صامتاً داخل `005B`.
