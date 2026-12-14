# 03 — خطة التنفيذ المتوازي وترتيب الدمج (`Parallel Execution & Merge Plan`)

## 1. مخطط الاعتماديات ومسار التنفيذ (`Mermaid Dependency Graph`)

```mermaid
flowchart TD
    T1["TSK-11-001 Accepted (CI & Test Discovery)"] --> P["TSK-11-006 (#30): PoC-01, PoC-02, PoC-03 (Isolated Branch)"]
    T1 --> A["TSK-11-005A (#27): Auth & Session Security"]
    T1 --> C["TSK-11-005C (#29): Rate Limiting (Dev in Parallel)"]
    T1 --> T3["TSK-11-003 Accepted"]
    T3 --> B["TSK-11-005B (#28): REST Validation & Scope Guards"]

    T34["TSK-11-003/004 Corrections Merged"] -.->|"Rebase / Merge-Only"| A

    A -->|"Merge 1"| M1["Integration Gate 1"]
    M1 -->|"Rebase B"| B
    B -->|"Merge 2"| M2["Integration Gate 2"]
    M2 -->|"Rebase C"| C
    C -->|"Merge 3"| M3["Full R0 CI & Security Gate"]

    B -->|"Hard Dep"| D1["TSK-11-005D-1: Staff & Student Data"]
    B -->|"Hard Dep"| D2["TSK-11-005D-2: Comm/Groups/HW/Att (Parallel)"]
    B -->|"Hard Dep"| D3["TSK-11-005D-3: Finance/Trans/Audit/Admin"]
    D1 -->|"Merge Before D3"| D3
    P -->|"Evidence Only (No Prod Merge)"| DEC["DEC-11-01/05/06/08 & ADR-11-08"]
```

---

## 2. مصفوفة ملكية الملفات (`File Ownership Matrix`)

| الملف / المسار | `005A` | `005B` | `005C` | `006` | `005D` *(Proposed)* | حل التداخل (`Conflict Resolution`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `apps/api/src/core/auth/*`, `jwt-auth.guard.ts` | **مالك** | — | `@RateLimit` | — | — | `005A` تعدّل المنطق والمسارات أولاً، ثم تضبط `005C` حدود `@RateLimit`. |
| `apps/api/src/modules/communication/communication.gateway.ts` | **مالك** | — | — | — | — | ملكية حصرية لـ `005A`. |
| `apps/api/src/core/guards/roles.guard.ts` | تعديل مقيد | **مالك** | — | — | قراءة/توافق | تُدمج `005A` أولاً، ثم تكمل `005B` تشديد `Fail-closed`. |
| `apps/api/src/modules/*/dto/*`, `communication/groups.controller.ts` | — | **مالك** | — | — | إضافة `@RequirePermission` | `005B` تصلح `DTOs` المضمنة أولاً؛ `005D` تضيف الصلاحيات لاحقاً. |
| `apps/api/src/core/guards/rate-limit.guard.ts`, `app.module.ts` | — | — | **مالك** | — | — | ملكية حصرية لـ `005C` (تُدمج أخيراً بعد `005B`). |
| `apps/api/src/core/roles/custom-roles.service.ts`, `school-admin.service.ts` | إبطال `tokenVersion` | — | — | — | قيود إسناد الأدوار | `005A` تدمج بعد تصحيحات `003/004`؛ `005D` تبني فوقها. |
| بقية متحكمات `modules/*` و`audit-log` و`finance` | — | — | `@RateLimit` | — | **مالك** | تبقى خارج `005B` وتُعالج في `005D` بعد اعتماد المالك. |
| فرع `poc/tsk-11-006-*` | — | — | — | **مالك معزول** | — | فرع معزول تماماً لا يُدمج في `main`. |

---

## 3. تقييم التوازي وترتيب الدمج المقترح (`005A -> 005B -> 005C`)

1. **الأجزاء القابلة للتنفيذ المتوازي الآمن (`Concurrent Implementation`):**
   - **`TSK-11-006`** مستقلة كلياً وتُنفذ بالتوازي في فرع `PoC` معزول فور قبول `TSK-11-001`.
   - **`TSK-11-005A` و`TSK-11-005C`**: يمكن تطوير `RateLimitGuard` واختباراته في `005C` بالتوازي مع `logout` و`CommunicationGateway` في `005A`، بشرط ألا تُدمج `005C` قبل استقرار `auth.controller.ts`.
   - **`TSK-11-005B`**: يمكن البدء بتحويل `@Body()` المضمنة إلى `DTOs` في `communication` و`groups` بمجرد قبول `001` و`003`، مع تنسيق `roles.guard.ts` مع `005A`.
2. **تقييم ترتيب الدمج (`005A -> 005B -> 005C`):**
   - **ترتيب سليم ومُعتمد هندسياً** للأسباب التالية:
     1. **`005A` أولاً:** تثبّت مسارات `auth` (`logout`) وهوية/سياق الجلسة في `JwtAuthGuard`/`RolesGuard` وإبطال `tokenVersion` في `custom-roles`/`school-admin`.
     2. **`005B` ثانياً (بعد `Rebase` على `005A`):** تُحكم `RolesGuard` (`Fail-closed`) و`DTOs` دون تعارض في `roles.guard.ts` أو كسر اختبارات المصادقة.
     3. **`005C` ثالثاً (بعد `Rebase` على `005B`):** تطبّق سياسات `RateLimit` على المسارات النهائية المستقرة (بما فيها `logout`) وتضبط `APP_GUARD`/التوافق دون إرباك اختبارات `005A`/`005B`.
     4. **`TSK-11-005D-1 / D-2 / D-3`:** تبدأ بعد قبول `005B`؛ حيث تُنفذ **`005D-2` بالتوازي التام** مع **`005D-1`**، ثم تُدمج **`005D-3` بعد `005D-1`** لتجنب تعارض `school-admin.controller.ts`.
