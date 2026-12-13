# 01 — استراتيجية التنفيذ ومعالجة الملاحظات (`Execution Strategy & Blueprint Reconciliation`)

## 1. نموذج الفريق والتنفيذ (`Feature Ownership + Vertical Slice`)
- **`Akram`:** `Product Owner`, `Business Analyst`, `Architecture Lead`, `Final Acceptance Reviewer`.
- **`Developer 1..4` (`Developer A/B/C/D` مؤقتاً):** `Full-stack Task Owners` دون افتراض تخصصات ثابتة أو تساوي الساعات/المهارات؛ يستلم كل مطور شريحة عمودية (`Vertical Slice`) تشمل الطبقات اللازمة لها فقط حتى الـ `Pull Request`.

---

## 2. تسلسل الإصدارات (`R0` – `R5` + `Future`)
1. **`R0 — Engineering Readiness & Security`:** تهيئة المستودع، `CI Gates`، معالجة الثغرات القائمة، `PoCs` الحاسمة، والعقود المشتركة.
2. **`R1 — Minimum Shared Foundation`:** `SectorManifest`, `Explicit Registry`, `Required/Optional Dependencies`, `Permission-based Auth`, `Organization Context`, `Typed Config`, `Effective Resolver`, `Minimum Policy Versioning`, `Audit Contracts`, `Minimum SchoolModule`.
3. **`R2 — SEC-08 Development Enablement`:** تمكين فريق التواصل من بدء العمل (`Foundation Contracts`, `CFG-08`, `Membership Integrity`, `Optional Academic Sync`, `User Preferences`, `Feature-level Security Gates`).
4. **`R3 — Core Customization`:** `Entity Registration`, `Dynamic Fields`, `Form Definitions`, `Basic Form Builder`, `Policy Management`, `Customization Studio`.
5. **`R4 — Advanced Customization`:** `Declarative Conditions`, `Workflow Templates`, `Advanced Layouts`, `Document Templates`, `Reporting Customization`.
6. **`R5 — Developer Extensibility`:** `Developer SDK`, `Sector Scaffolding`, `Architecture Contract Tests`, `New Sector Guide`.
7. **`Future — Institutional Governance`:** `Selective Institutional Adoption`, `Ministry Governance`, `Authorized Data Sharing`, `Institutional Capabilities`.

---

## 3. معالجة الملاحظات الثماني على الـ Blueprint *(ضمن الخارطة دون دورة توثيق جديدة)*
1. **حل اعتماد `FR-11-14` على `FR-11-13`:** إدراج **`Minimum Policy Versioning`** (رقم إصدار السياسة + فحص `AuthorizationVersion` + لقطة مصغرة) في `R1`، وتأجيل واجهات المسودات والجدولة المتقدمة لـ `R3`.
2. **الحد الأدنى لـ `SchoolModule Lifecycle`:** تفعيل `Enabled / Disabled / ArchivedAccess` في `R1`، وتأجيل حالات التعليق والجدولة المتقدمة لـ `R3`.
3. **فصل تسجيل `Configuration Definition` عن تنفيذ الميزة:** تسجيل التعريفات في `Registry` (`R1`) لا يعني تنفيذ الميزات المؤجلة (مثل `CFG-08-007A/B` أو `008A/B`).
4. **التتبع الفردي لقواعد العمل والإعدادات:** كل مهمة في `07-master-engineering-backlog.md` مربوطة مباشرة بمعرفات `FR/NFR/BR/CFG/AC/GAP`.
5. **مراجعة المعنى الأصلي لـ `CFG-08` الـ `34`:** حصر مهام `R2` في إعدادات `Pilot A` الفعلية وإبقاء `Chat Folders / Reactions / Ministry Channels` مؤجلة.
6. **توحيد `Feature-level Security Gates` مع خارطة `SEC-08`:** تُفرض كل بوابة قبل تشغيل الميزة المرتبطة بها (`GAP-004/006/007/027/058/059/060/061`).
7. **منع التعارض بين `Institutional Independence` والتكامل الأكاديمي:** الاعتماديات الأكاديمية مع `SEC-04/05` اختيارية (`Optional`) لتشغيل التواصل الأساسي في `R2`.
8. **التعارضات المرصودة مع خارطة `SEC-08` *(دون تعديلها تلقائياً)*:** ضرورة تحديث مرجع `TTL` في خارطة `SEC-08` ليشمل `AuthorizationVersion` و`Organization Context`، ومواءمة ترقيم تسليم العقود مع `R1/R2`.
