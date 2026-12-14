# حزمة العمل الثانية (`R0 — Second Work Package`)

> **الحالة العامة:** جميع المهام السبع (`TSK-11-005A`, `TSK-11-005B`, `TSK-11-005C`, `TSK-11-005D-1`, `TSK-11-005D-2`, `TSK-11-005D-3`, `TSK-11-006`) في حالة **`Blocked`** ولا تنتقل إلى `Ready` قبل استيفاء شروط الجاهزية الفردية لكل مهمة.
> **ملاحظة التصميم (`Vibe Coding`):** قُسّمت `TSK-11-005D` بقرار المالك إلى ثلاث مهام صغيرة مستقلة المراجعة، وتُعامل تقديرات الجهد كمؤشرات مبدئية (`Provisional`) مع تتبع الوقت الفعلي للتنفيذ والمراجعة والتصحيح.
> **طبيعة هذه الوثائق:** مراجعة وتنقيح للمواصفات فقط — **دون أي تعديل على كود الإنتاج أو `schema.prisma` أو تنفيذ `PoCs` أو تعديل فروع التصحيح**.

---

## 1. نطاق الحزمة الثانية (`R0`)

| Task ID | GitHub Issue | العنوان | الفجوة / القرارات المرتبطة | الحالة الحالية |
| :--- | :---: | :--- | :--- | :---: |
| **`TSK-11-005A`** | `#27` | Authentication and Session Security | `GAP-007`, `NFR-11-01`, `AC-11-40`, `OD-01`, `OD-02` | **`Blocked`** |
| **`TSK-11-005B`** | `#28` | REST Validation and Scope Guards | `GAP-027`, `NFR-11-01`, `AC-11-23`, `OD-03` | **`Blocked`** |
| **`TSK-11-005C`** | `#29` | Rate Limiting (`In-Memory` / `Throttler` / `429`) | `GAP-001`, `OD-04`, `Pilot A` Blocker | **`Blocked`** |
| **`TSK-11-006`** | `#30` | Blocking Architecture PoCs (`PoC-01`, `PoC-02`, `PoC-03`) | `ADR-11-01/04/05/08`, `DEC-11-01/05/06/08`, `OD-05` | **`Blocked`** *(Conditional Approval)* |
| **`TSK-11-005D`** *(Index)* | `TBD` | Cross-Sector Authorization Remediation (Split Overview) | `GAP-004`, `OD-03` | **`Blocked` (`Split into D-1/2/3`)** |
| **`TSK-11-005D-1`** | `TBD` | Staff Privilege Escalation & Sensitive Student Data | `GAP-004`, `OD-03` | **`Blocked`** |
| **`TSK-11-005D-2`** | `TBD` | Communication, Groups, Homework & Attendance AuthZ | `GAP-004`, `OD-03` | **`Blocked`** |
| **`TSK-11-005D-3`** | `TBD` | Finance, Transport, AuditLog & Remaining Admin AuthZ (`38` routes) | `GAP-004`, `OD-03` | **`Blocked`** |

---

## 2. فهرس وثائق الحزمة (`Document Index`)

1. [01-baseline-and-conflict-analysis.md](./01-baseline-and-conflict-analysis.md) — التحقق من خط الأساس في Git، حالة تصحيحات الحزمة الأولى (`TSK-11-001..004`)، الملفات المشتركة، وتضاربات الدمج.
2. [02-dependency-and-readiness-matrix.md](./02-dependency-and-readiness-matrix.md) — مصفوفة الاعتماديات المصححة (التمييز بين الاعتماديات الصلبة واعتماديات الدمج والتنسيق وبوابات التحقق).
3. [03-parallel-execution-plan.md](./03-parallel-execution-plan.md) — خطة التنفيذ المتوازي، مصفوفة ملكية الملفات، وتقييم ترتيب الدمج `005A -> 005B -> 005C`.
4. [TSK-11-005A.md](TSK-11-005A.md) — المواصفة المنقحة للمهمة `#27` (استخدام `tokenVersion`، دلالات `logout`، وسياق `WebSocket` للمؤسسات المتعددة).
5. [TSK-11-005B.md](TSK-11-005B.md) — المواصفة المنقحة للمهمة `#28` (تحقق `DTOs` وحراس النطاق، دون توسيع صامت).
6. [TSK-11-005C.md](TSK-11-005C.md) — المواصفة المنقحة للمهمة `#29` (`In-Memory` في `R0`، تفضيل `NestJS Throttler` مع تحليل التوافق، وحماية الترويسات).
7. [TSK-11-005D.md](TSK-11-005D.md) — فهرس تقسيم معالجة التفويض عبر القطاعات (`95` مساراً بلا تداخل).
   - [TSK-11-005D-1.md](TSK-11-005D-1.md) — منع تصعيد صلاحيات الموظفين وحماية بيانات الطلاب الحساسة.
   - [TSK-11-005D-2.md](TSK-11-005D-2.md) — تفويض التواصل والمجموعات والواجبات والحضور (`49` مساراً).
   - [TSK-11-005D-3.md](TSK-11-005D-3.md) — تفويض المالية والنقل والتدقيق والإدارة الأكاديمية المتبقية (`38` مساراً).
8. [TSK-11-006.md](TSK-11-006.md) — المواصفات التنفيذية لتجارب التحقق المعمارية (`PoC-01`, `PoC-02`, `PoC-03`).
9. [04-master-acceptance-and-test-matrix.md](./04-master-acceptance-and-test-matrix.md) — مصفوفة القبول والاختبارات الشاملة وبوابات `CI` الكاملة.
10. [05-owner-decisions-and-open-questions.md](./05-owner-decisions-and-open-questions.md) — حالة القرارات المفتوحة وطلبات النطاق المعلقة بعد اعتماد `OD-01..05`.
11. [06-executive-summary.md](./06-executive-summary.md) — الملخص التنفيذي وجاهزية المواصفات مقابل جاهزية التنفيذ.
12. [07-owner-decision-record.md](./07-owner-decision-record.md) — سجل قرارات المالك المعتمدة (`OD-01` .. `OD-05`) وشروطها الملزمة.
13. [08-revision-changelog.md](./08-revision-changelog.md) — سجل التغييرات مقارنةً بالمراجعة السابقة.
