# 16 — ضبط النطاق وإدارة التغيير (`Scope & Change Control`)

> **القاعدة الحاكمة:** **`No unapproved feature expansion.`** يستطيع المطور اقتراح تحسين، لكنه لا ينفذ تغييرات خارج نطاق المهمة دون موافقة أكرم.
> إذا اكتشف المطور مشكلة خارج النطاق، **يسجلها ولا يصلحها تلقائياً**، إلا إذا منعت التنفيذ الآمن، وعندها **يوقف الجزء المتأثر ويطلب قراراً**.

## 1. تصنيف التغييرات السبعة
1. `Implementation Improvement` (تحسين داخلي لا يغير العقد — يتطلب مراجعة `PR`).
2. `Bug Fix Within Scope` (إصلاح خلل ضمن المهمة — ينفذ مع اختبار).
3. `Out-of-scope Bug` (خلل خارج النطاق — يُسجل كتذكرة جديدة).
4. `New Feature Request` / `Business Rule Change` / `Architecture Change` / `UI/UX Change` (تخضع جميعها لـ `Change Request` وموافقة `Akram`).

---

## 2. قالب طلب التغيير (`Change Request Template`)
```markdown
- **CR ID / Title:** ...
- **Proposed Change:** ...
- **Reason:** ...
- **Impact (Scope / Schedule / Regression):** ...
- **Affected Requirements & Sectors:** (FR/CFG/SEC)
- **Security Impact:** ...
- **Estimated Effort (Person-days):** ...
- **Approval Status:** Pending Akram Review (Approved / Rejected / Deferred)
```
