# 12 — استراتيجية الجودة والاختبارات (`Testing & Quality Strategy`)

> **تذكير:** جميع الاختبارات الموصوفة هنا خطط مستقبلية؛ لم تُنفذ اختبارات `SEC-08` بعد.

## 1. تغطية أنواع الاختبارات الـ 14

| النوع | النطاق والأداة المقترحة | بوابة `CI` |
| :--- | :--- | :--- |
| **`Unit` & `Integration`** | `node:test` / `Jest`: منطق `Idempotency`، تعدد المصادر، `PolicyVersion`، وأحداث القطاعات | إلزامي في كل `PR` (`>80%` للنواة) |
| **`API` & `E2E`** | `Supertest` / `Playwright`: جميع المسارات، `Reply/Edit/Delete` منفصلة، `Push/DeepLink`، والـ `Presigned URLs` | إلزامي قبل الدمج في `main` |
| **`Security` & `Tenant Isolation`** | اختبار `GAP-004/027/059/060/061`، رفض `403` عبر المدارس، وسحب الوصول فور النقل | **حاجز إطلاق (`Release Blocker`)** |
| **`Concurrency`** | إرسال متزامن لنفس `clientMessageId` وتوليد `msgSeq` دون `Deadlocks` (`PoC #12`) | إلزامي في `R1` |
| **`Offline & Sync`** | `expo-sqlite` + قطع الشبكة + `410 Cursor Expired` + `Full Reconciliation` | إلزامي في `R3` |
| **`Migration`** | `Dry Run` + `Reconciliation` للمحتوى والمؤلفين والصلاحيات + `Rollback/Forward Recovery` | إلزامي قبل `R4 Cutover` |
| **`Performance`** | `k6` (`WS Fan-Out`, `MySQL FTS` عربي، قائمة موحدة بدون `N+1`) | إلزامي قبل `Pilot` و`Growth` |
| **`Accessibility` & `Usability`** | `RTL/LTR`، أهداف لمس `44pt`، و`9` سيناريوهات اختبار المستخدم (`Phase 05`) | قبل `Pilot A` |
| **`Disaster Recovery`** | استعادة `MySQL + Binlog` واختبار فقدان الـ `Outbox` | دوري في `Staging` |

---

## 2. اختبارات كل إصدار وبيئة الاختبار
- **بيئة الاختبار:** قاعدة `MySQL` معزولة ببيانات بذور اصطناعية (`Seed Data` لـ 3 مدارس، طلاب متعددين، معلمين بمدرستين، وأولياء أمور).
- **بوابات الإصدار (`CI Quality Gates`):** `R0` (أمن + `PoC`) -> `R1–R3` (`Unit + Integration + E2E + Offline`) -> `R4` (`Migration + Performance + Usability`) -> `R5/R6` (`Load + DR`).
