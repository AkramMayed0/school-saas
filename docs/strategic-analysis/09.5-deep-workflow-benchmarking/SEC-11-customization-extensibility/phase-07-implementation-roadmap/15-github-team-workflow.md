# 15 — مسار العمل في GitHub (`GitHub Team Workflow`)

> **تنبيه:** تصميم إجرائي فقط — **لا تُنشأ `GitHub Issues` أو `Projects` أو `Branches` فعلياً الآن**.

## 1. دورة حياة المهمة (`Workflow`)
`Backlog` ← `Ready` ← `In Progress` ← `Pull Request` ← `Technical Review` *(زميل + فحص آلي)* ← `Akram Acceptance` ← `Approved` ← `Merge` ← `Done`.

## 2. الضوابط الحاكمة للمستودع
- **حماية `main` (`Branch Protection`):** **يُمنع الرفع المباشر إلى `main` نهائياً**؛ يتطلب الدمج اجتياز `CI Checks` (`typecheck`, `lint`, `unit/integration tests`) + مراجعة تقنية (`Peer Review`) + قبول **`Akram`**.
- **فصل الأدوار:** **لا يُسمح لصاحب المهمة باعتماد عمله منفرداً**، ولا يُجعل أكرم المراجع التقني الوحيد لكل `PR`؛ بل يراجع أحد المطورين الكود أولاً (`Peer Review`) ثم يراجع أكرم القبول والمتطلبات والمعمارية.
- **تسمية الفروع (`Branch Naming`):** `feat/tsk-11-003-gap004-guards` أو `fix/tsk-11-...`.
- **حقول `GitHub Projects` المقترحة:** `Task ID`, `Release`, `Status`, `Owner`, `Priority`, `Blocked By`, `Pending Decision`.
- **تنسيق الـ `Migrations` والـ `Rollback`:** تدمج `Prisma Migrations` تسلسلياً، ويُوثق مسار `Rollback` (تراجع الكود بـ `Feature Flag` أو `Forward Recovery` للبيانات) في وصف الـ `PR` قبل الدمج، مع وسم الإصدارات بـ `Release Tags` (`v0.1-r0`, `v0.2-r1`...).
