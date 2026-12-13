# 11 — الأدوار والصلاحيات ونطاق الوصول (`Roles, Permissions & Access Scope`)

> **الملفات المرتبطة:** [00-README.md](./00-README.md) | [04-student-identity.md](./04-student-identity.md) | [08-parents-guardians.md](./08-parents-guardians.md) | [10-customization-policies.md](./10-customization-policies.md)

---

## 1. الفصل المعماري بين المفاهيم الأربعة (`Role` vs `Permission` vs `Scope` vs `Condition`)

| المفهوم | ماذا يحدد؟ | مثال من نظامنا (`AS-IS` / `TO-BE`) |
| :--- | :--- | :--- |
| **`Role` (الدور)** | المسمى الوظيفي أو المجموعة التنظيمية. | `SCHOOL_ADMIN`, `TEACHER`, أو دور مخصص `شؤون الطلاب`. |
| **`Permission` (الصلاحية)** | الفعل المسموح على المورد. | `students.view`, `students.create`, `students.export`. |
| **`Scope` (النطاق)** | أي السجلات يرى أو يدير؟ | كل المدرسة، فصول مشرف (`SupervisorScope`)، فصول معلم، أبناء ولي الأمر، أو مدارس مكتب تربية (`TO-BE`). |
| **`Condition` (الشرط)** | متى يُسمح بالفعل؟ | منع التعديل على سنة مغلقة، أو اشتراط عدم وجود معلقات قبل الموافقة، أو ساعات عمل المعلم. |

> **تمييز حاسم بين المشرفين:** يجب عدم الخلط بين **`SUPERVISOR` الداخلي** في الكود الحالي (موظف داخل المدرسة يدير فصولاً محددة عبر `SupervisorScope`) وبين **المشرف التربوي الخارجي** التابع لمكتب التربية (`SEC-03` مستقبلاً) الذي يزور عدة مدارس.

---

## 2. التحقق من الوضع الحالي `AS-IS` عبر `Guards` و`Decorators` و`AccessScopeService`

بفحص [roles.guard.ts](../../../apps/api/src/core/guards/roles.guard.ts)، و[school-admin.controller.ts](../../../apps/api/src/core/school-admin/school-admin.controller.ts)، و[access-scope.service.ts](../../../apps/api/src/core/access-scope/access-scope.service.ts):
- `RolesGuard` يطبق منطق `OR` إذا وُجد `@Roles` و`@RequirePermission` معاً.
- **مصفوفة التحقق الحالية `AS-IS` (المثبتة في الكود):**

| نقطة النهاية (`Endpoint`) | الحراسة الفعلية في الكود | الفجوة المكتشفة |
| :--- | :--- | :--- |
| `GET /school-admin/students` | `@Roles(ADMIN, VP, SUP, TEACHER)` + `@RequirePermission('students.view')` + `AccessScopeService` | مكتملة ومحمية. |
| `POST /school-admin/students` | `@Roles(ADMIN, VP)` + `@RequirePermission('students.create')` | مكتملة. |
| `PATCH /school-admin/students/:id` | `@Roles(ADMIN, VP)` + `@RequirePermission('students.edit')` | مكتملة. |
| `PATCH /school-admin/students/:id/lifecycle` | `@Roles(ADMIN, VP)` + `@RequirePermission('students.edit')` | بلا فصل بين المنفذ والمعتمد (`GAP-035`). |
| `POST /school-admin/students/:id/reset-password` | `@Roles(ADMIN, VP)` **بدون `@RequirePermission`** | الدور المخصص محجوب (`GAP-004`). |
| `POST /school-admin/students/:id/regenerate-code` | `@Roles(ADMIN, VP)` **بدون `@RequirePermission`** | الدور المخصص محجوب (`GAP-004`). |
| `GET /school-admin/students/export` | `@Roles(ADMIN, VP, SUP, TEACHER)` **بدون `@RequirePermission('students.export')`** | يعتمد على الدور الثابت فقط (`GAP-004`). |

---

## 3. مصفوفة الصلاحيات الحالية (`AS-IS`) مقابل المقترحة (`TO-BE`)

### أ. الصلاحيات الموجودة فعلياً (`AS-IS`)

| الصلاحية الفعلية | `SCHOOL_ADMIN` / `VP` | `SUPERVISOR` (داخلي) | `TEACHER` | `PARENT` | `STUDENT` | `MinistryAdmin` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `students.view` | كل المدرسة | فصول `SupervisorScope` | فصوله المسندة | أبناؤه فقط | نفسه فقط | عبر `/ministry` (إذا فُعّل) |
| `students.create` / `import` | ✅ | ❌ (إلا بدور مخصص) | ❌ | ❌ | ❌ | ❌ |
| `students.edit` | ✅ | ❌ (إلا بدور مخصص) | ❌ | ❌ | ❌ | ❌ |
| `students.export` | ✅ | ✅ (في الكنترولر) | ✅ (في الكنترولر) | ❌ | ❌ | ⚠️ (`canExportReports` بلا API) |

### ب. الصلاحيات المقترحة مستقبلاً (`TO-BE` — غير معتمدة بعد)

| الصلاحية المقترحة | مدير المدرسة | شؤون الطلاب | مكتب التربية | الوزارة | ولي الأمر | الطالب (خريج/منقول) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `identity.search_global` (بحث بالحد الأدنى) | ✅ | ✅ | نطاق المكتب | الكل + `AuditLog` | ❌ | ❌ |
| `identity.merge` / `unmerge` (دمج الهويات) | ❌ | ❌ | ✅ (اعتماد) | ✅ | ❌ | ❌ |
| `students.transfer.initiate` (طلب نقل) | ✅ | ✅ | ✅ | ❌ | اختياري | ❌ |
| `students.transfer.approve` (اعتماد نقل) | ✅ | ❌ (منفذ لا يعتمد) | استثنائي | استثنائي | ❌ | ❌ |
| `students.lifecycle.reverse` (تراجع عن خطأ نهائي) | ✅ (مع سبب) | ❌ | ✅ | ✅ | ❌ | ❌ |
| `students.archive.read_only` (وصول تاريخي) | ✅ | ✅ | نطاق المكتب | ✅ | أبناؤه | ✅ (`READ_ONLY_ARCHIVE`) |

---

## 4. مصفوفة المسؤوليات (`RACI Matrix` — `TO-BE`)

| العملية | شؤون الطلاب | المحاسب | مدير/وكيل المدرسة | المدرسة المستقبلة | مكتب التربية | ولي الأمر |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| تسجيل طالب جديد | **R** | C | **A** | — | — | **I** |
| الترحيل السنوي | **R** | — | **A** | — | **I** | **I** |
| نقل خارجي قياسي | **R** (طلب) | C | **A** (إرسال) | **A** (قبول) | **I** | **I** |
| نقل استثنائي (نزوح) | — | — | C | C | **A** | **I** |
| انسحاب وإخلاء طرف | **R** | C | **A** | — | — | C / **I** |

---

## 5. تعارض الأدوار، تبديل السياق، وإلغاء الصلاحيات الفوري

- **تعارض الأدوار وتبديل السياق:** مستخدم يجمع `TEACHER + PARENT` في نفس المدرسة يعزله `AccessScopeService`؛ ولتحسين التجربة يُنصح بمبدل سياق واضح في الواجهة (`Context Switcher`: أنا أتصفح الآن بصفتي معلماً / بصفتي ولي أمر).
- **الفصل بين المنفذ والمعتمد (`Maker-Checker`):** في الحساسات (دمج هويات، إلغاء نقل، تخرج بالخطأ) يُمنع الشخص نفسه من تنفيذ الطلب واعتماده.
- **الإلغاء الفوري للصلاحيات:** أي سحب لصلاحية أو إلغاء عضوية أو فك ارتباط ولي أمر يرفع `tokenVersion` ويقطع جلسات `Socket.IO` القائمة فوراً.
