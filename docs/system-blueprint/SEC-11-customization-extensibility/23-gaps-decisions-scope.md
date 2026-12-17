# 23 — الفجوات والقرارات والنطاق (`Gaps, Decisions & Scope`)

> **تنبيه حوكمة:** اعتُمِد القراران `DEC-11-01` (`Modular Monolith`) و`ADR-11-01` (`Explicit Central Manifest Registration`) فقط من قِبل صاحب المشروع بتاريخ `2026-12-16` ضمن نطاق `#35` (`TSK-11-007`)؛ بينما تبقى بقية القرارات (`DEC-11-02..09`, `ADR-11-02..10`, `UX-DEC-01..04`) بحالة **`Proposed`**، ولا تُعد الصلاحيات القانونية والتنظيمية للوزارة محسومة (`UNK-41`).

## 1. سجل الفجوات (`GAP`) والمجاهيل (`UNK`) المصنفة حسب الطبيعة

| المعرف | التصنيف الدقيق | الوصف والوضع الحالي | المعالجة في الـ Blueprint |
| :--- | :--- | :--- | :--- |
| `GAP-004` | `Confirmed Existing Defect` | غياب `@RequirePermission` عن مسارات التخصيص والأدوار | `F0` Security Gate (`15`, `20`) |
| `GAP-006` | `Confirmed Existing Defect` | قصور تغطية `AuditLog` لتعديلات السياسات | `F0` Security Gate + `Redaction` (`13`, `20`) |
| `GAP-007`, `027`, `058`, `059`, `060`, `061` | `Confirmed Existing Defect` / `SEC-08 Gates` | بوابات أمنية لقطاع التواصل (جلسات، APIs، إشعارات، مجموعات، محادثات خاصة) | Feature-level Gates قبل `Pilot A` (`20`) |
| `GAP-032` | `Architectural Limitation` | قصر `CustomFieldsService` على `STUDENT` فقط | `EntityRegistry` + توسيع `STAFF/PARENT` (`08`) |
| `GAP-033` | `Confirmed Existing Defect` | إخفاء `StudentPolicySettingsPanel` (وعدم إثبات تطبيقها الفعلي) | `Customization Studio` + تحقق `SEC-05` (`16`, `21`) |
| `GAP-038` | `Confirmed Existing Defect` | إعدادات مخزنة مهملة في `enrollmentConfig` | تفكيك + تطبيق في منطق `SEC-05` (`21`) |
| `GAP-062` | `Architectural Limitation` | تبعثر الإعدادات وغياب `PolicyVersion / Snapshot` | `Typed Config Registry` + `Versioning` (`11`, `13`) |
| `GAP-063` | `Architectural Limitation` | الاقتران الضيق الموزع عند إضافة قطاع جديد | `SectorManifest` + `Explicit Registration` (`04`, `05`) |
| `GAP-064` | `Proposed Requirement` | غياب الشروط في النماذج الديناميكية | `Typed AST` + `DAG` (`10`) |
| `UNK-28` | `Unverified Business Need` | أولوية الكيانات لتفعيل الحقول المخصصة | مقترح `STAFF/PARENT` (`P1`) (`08`) |
| `UNK-36` | `Unverified Business Need` | مدد الاحتفاظ (`Retention`) وحدود أحجام المرفقات | `CFG-08-011B`, `014B` (`20`) |
| `UNK-39`, `UNK-40` | `Future Capability` / `Unverified` | القنوات الوزارية والإقرار الرسمي للتعاميم | مؤجلة (`F3`) (`20`) |
| `UNK-41` | `Future Capability` / `Unverified` | الحدود القانونية والتنظيمية بين الوزارة والمدارس | `Institutional Independence` بحالة `Proposed` (`01`, `12`) |
| `UNK-42` | `Unverified Business Need` | قائمة القطاعات المستقبلية المطلوبة بعد `SEC-08` | نموذج `Library` كمرجع توضيحي (`07`) |

---

## 2. سجل القرارات (`DEC-11`, `ADR-11`, `UX-DEC`)
- **`DEC-11-01..09`:** `Modular Monolith` (`01` — **`Accepted 2026-12-16` ضمن `#35`**)، `Hybrid Core+JSON` (`02` — `Proposed`)، `Workflow Templates` (`03` — `Proposed`)، `Deny-by-default` (`04` — `Proposed`)، تفكيك المفاتيح المجمعة (`05` — `Proposed`)، الوراثة الأولية `Platform/School` (`06` — `Proposed`)، أولوية `STAFF/PARENT` (`07` — `Proposed`)، حزمة `SEC-08 Foundation` (`08` — `Proposed`)، و**`Institutional Independence & Selective Adoption`** (`09` — `Proposed`).
- **`ADR-11-01..10`:** موثقة بالكامل في [Phase 04 — ADRs](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-11-customization-extensibility/phase-04-technical-architecture/23-architecture-decision-records.md) (`ADR-11-01` **`Accepted 2026-12-16`**, و`ADR-11-02..10` بحالة `Proposed`).
- **`UX-DEC-01..04`:** `IA-C` (`01`), `UX-C` (`02`), بدائل لوحة المفاتيح (`03`), و`SEC-08 Foundation UX` (`04`) (`Proposed`).

---

## 3. تقسيم النطاق (`6` مستويات)
1. **`SEC-08 Foundation`:** `F0–F2` (`Manifest`, `Deny-by-default`, `GAP-004/006` وبوابات `R0`, `Typed Config`, `Resolver Fail-closed`, `Foundation UX`).
2. **`Core Customization`:** `Dynamic Fields` (`STAFF/PARENT/CLASSROOM`), `Form Builder` الأساسي, `Policy Versioning`, و`Customization Studio`.
3. **`Advanced Customization`:** `Conditional Forms (AST)`, `Workflow Templates`, قوالب التقارير والمستندات، وودجات اللوحة.
4. **`Future Institutional Governance`:** `Ministry / Education Office` (`UNK-39/40/41`).
5. **`Developer Extensibility`:** `Developer SDK`, `CI Architecture Tests`, و`pnpm generate:sector`.
6. **`Out of Scope`:** `Runtime Plugins`، `Generic Workflow Engine`، `Generic Report Engine`، `Dynamic DDL / EAV`، `Microservices` الآن، وتنفيذ كود أو `PoC` في هذه المرحلة.
