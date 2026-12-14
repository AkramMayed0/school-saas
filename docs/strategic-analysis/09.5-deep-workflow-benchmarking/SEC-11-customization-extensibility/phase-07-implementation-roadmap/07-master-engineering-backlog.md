# 07 — سجل المهام الهندسي الشامل (`Master Engineering Backlog`)

> **الإحصاء الفعلي:** **`7` Releases | `12` Epics | `20` Features | `37` Tasks** (`TSK-11-001` .. `TSK-11-032` بما فيها تقسيم `005A/B/C` و`005D-1/2/3`).
> **ملاحظة التقدير:** تقديرات الجهد (`PD`) لمهام الحزمة الثانية مبدئية (`Provisional`) للعمل المدعوم بالذكاء الاصطناعي وتُتبع أوقاتها الفعلية عند التنفيذ.
> **قاعدة الجاهزية الصارمة:** لا تُصنّف أي مهمة `Ready` إذا كانت تعتمد على قرار (`DEC/ADR`) أو `PoC` أو عقد غير محسوم.

## 1. جدول الملاحم والميزات (`12 Epics → 20 Features`)
- `R0`: `EP-11-01` الجاهزية والاختبارات (`FT-11-01` CI/Standards) | `EP-11-02` معالجة الأمان الأساسية (`FT-11-02` GAP-004/006, `FT-11-03` Auth/API/RateLimit) | `EP-11-03` تجارب التحقق (`FT-11-04` Blocking PoCs)
- `R1`: `EP-11-04` سجل القطاعات (`FT-11-05` Manifest/Registry, `FT-11-06` Min Lifecycle/OrgContext) | `EP-11-05` الإعدادات والسياسات (`FT-11-07` Typed Config, `FT-11-08` Resolver & Min Versioning)
- `R2`: `EP-11-06` تمكين `SEC-08` (`FT-11-09` SEC-08 Manifest/Configs, `FT-11-10` Membership & Optional Sync, `FT-11-11` Security Gates & UserPrefs, `FT-11-12` SEC-08 Foundation UX)
- `R3`: `EP-11-07` الكيانات والحقول (`FT-11-13` EntityRegistry & Fields) | `EP-11-08` النماذج والاستوديو (`FT-11-14` Basic Form Builder, `FT-11-15` Studio Policy Mgmt)
- `R4`: `EP-11-09` الشروط ومسارات العمل (`FT-11-16` Declarative AST, `FT-11-17` Workflow Templates) | `EP-11-10` القوالب والتقارير (`FT-11-18` Templates & Reports)
- `R5`: `EP-11-11` عدة المطور (`FT-11-19` SDK, Scaffolding & CI Arch Tests)
- `Future`: `EP-11-12` الحوكمة المؤسسية (`FT-11-20` Institutional Entitlements & Ministry Scope)

---

## 2. السجل التفصيلي للمهام الـ `32` (`TSK-11-001` .. `TSK-11-032`)

| Task ID | العنوان والهدف المختصر | Rel | Epic/Feat | المتطلبات / الفجوات / القرارات | الاعتماديات | المكونات المتوقعة | `AC` & الاختبارات | الجهد (`PD`) / التعقيد / المخاطرة | الحالة (`Status`) |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| `TSK-11-001` | التحقق من `.github/workflows/ci.yml` وإضافة بوابات العزل والانحدار (`GAP-058`) | `R0` | `EP-01/FT-01` | `NFR-11-08`, `GAP-058` | — | `CI/CD`, `api/package.json` | `AC-11-30` (`CI`) | `2–3` / `Med` / `Low` | **`Changes Requested`** |
| `TSK-11-002` | تجهيز المعايير الدنيا، `PR Template`، ومسودة `AGENTS.md` لاعتماد أكرم | `R0` | `EP-01/FT-01` | `NFR-11-08` | — | `.github/`, `Docs` | مراجعة أكرم | `1–2` / `Low` / `Low` | **`Changes Requested`** |
| `TSK-11-003` | إغلاق `GAP-004` بمسارات التخصيص والأدوار (`custom-fields` و`custom-roles`) | `R0` | `EP-02/FT-02` | `FR-11-15`, `GAP-004` | — | `custom-fields/`, `roles/`, `Tests` | `AC-11-15, 24` (`Security`) | `2–4` / `Med` / `High` | **`Changes Requested`** |
| `TSK-11-004` | إغلاق `GAP-006` بالتخصيص والسياسات: `AuditLog` + `Redaction` المتداخل | `R0` | `EP-02/FT-02` | `NFR-11-04`, `GAP-006` | `003` عند الدمج | `audit-log/`, `custom-fields/`, `roles/` | `AC-11-26` (`Audit`) | `2–4` / `Med` / `Med` | **`Changes Requested`** |
| `TSK-11-005A` | إغلاق `GAP-007`: تحقق الجلسات، `tokenVersion`، وسياق المؤسسة (`Auth/WS`) | `R0` | `EP-02/FT-03` | `NFR-11-01`, `GAP-007`, `OD-01/02` | `TSK-11-001` *(دمج بعد `003/004`)* | `Auth`, `Guards`, `WS` | `AC-005A-01..05` | `2–3` *(مبدئي)* / `Med` / `High` | `Blocked` |
| `TSK-11-005B` | إغلاق `GAP-027`: `ValidationPipe(whitelist)` وحراس النطاق في `REST APIs` | `R0` | `EP-02/FT-03` | `NFR-11-01`, `GAP-027`, `OD-03` | `TSK-11-001, 003` *(دمج بعد `005A`)* | `DTOs`, `Guards` | `AC-005B-01..04` | `2–3` *(مبدئي)* / `Med` / `High` | `Blocked` |
| `TSK-11-005C` | معالجة `GAP-001`: `Rate Limiting` (`In-Memory` / `Throttler` / `429`) | `R0` | `EP-02/FT-03` | `GAP-001`, `OD-04` | `TSK-11-001` *(دمج بعد `005B`)* | `RateLimit`, `Auth/API` | `AC-005C-01..04` | `1–2` *(مبدئي)* / `Low` / `Med` | `Blocked` |
| `TSK-11-005D-1` | منع تصعيد صلاحيات الموظفين وحماية بيانات الطلاب الحساسة (`GAP-004` ج1) | `R0` | `EP-02/FT-03` | `GAP-004`, `OD-03` | `TSK-11-001, 003, 005B` | `school-admin/` | `AC-005D1-01..04` | `1–1.5` *(مبدئي)* / `Med` / `High` | `Blocked` |
| `TSK-11-005D-2` | تفويض التواصل والمجموعات والواجبات والحضور (`49` مساراً — `GAP-004` ج2) | `R0` | `EP-02/FT-03` | `GAP-004`, `OD-03` | `TSK-11-001, 003, 005B` | `comm/groups/hw/att` | `AC-005D2-01..04` | `1.5–2` *(مبدئي)* / `Med` / `Med` | `Blocked` |
| `TSK-11-005D-3` | تفويض المالية والنقل والتدقيق والإدارة الأكاديمية المتبقية (`38` مساراً — `GAP-004` ج3) | `R0` | `EP-02/FT-03` | `GAP-004`, `OD-03` | `TSK-11-001, 003, 005B` *(دمج بعد `005D-1`)* | `fin/trans/audit/admin` | `AC-005D3-01..03` | `1.5–2` *(مبدئي)* / `Med` / `Med` | `Blocked` |
| `TSK-11-006` | تنفيذ حزمة `PoC-01`, `PoC-02`, `PoC-03` (`Blocking PoCs` — فرع معزول) | `R0` | `EP-03/FT-04` | `ADR-11-01/08`, `OD-05` | `TSK-11-001` | `PoC Branch` | `AC-006-01..04` | `4–6` *(مبدئي)* / `High` / `High` | `Blocked` |
| `TSK-11-007` | بناء عقد `SectorManifest` و`Explicit Registry` وفحص `DAG` | `R1` | `EP-04/FT-05` | `FR-11-01, 03, 24`, `DEC-11-01` | `TSK-11-006` | `Shared`, `Backend`, `Tests` | `AC-11-01, 03` (`Unit/CI`) | `3–5` / `Med` / `Med` | `Needs PoC` |
| `TSK-11-008` | تسجيل صلاحيات القطاعات بوضع `Deny-by-default` مع `SEC-02` | `R1` | `EP-04/FT-05` | `FR-11-02`, `DEC-11-04` | `TSK-11-003, 007` | `Backend`, `Auth`, `Tests` | `AC-11-02` (`Security`) | `2–3` / `Med` / `High` | `Needs Decision` |
| `TSK-11-009` | تحديث `SchoolModule` للحد الأدنى (`Enabled/Disabled/ArchivedAccess`) + `OrgContext` | `R1` | `EP-04/FT-06` | `FR-11-04, 23`, `DEC-11-09` | `TSK-11-007` | `DB`, `Backend`, `Guards` | `AC-11-04, 33` (`E2E`) | `4–6` / `High` / `High` | `Needs Decision` |
| `TSK-11-010` | بناء `Typed Configuration Registry` وجدول `ConfigurationValue` | `R1` | `EP-05/FT-07` | `FR-11-09, 21`, `GAP-062` | `TSK-11-006, 007` | `DB`, `Shared`, `Backend` | `AC-11-09, 21` (`Unit/Int`) | `4–6` / `Med` / `Med` | `Needs PoC` |
| `TSK-11-011` | بناء `Effective Configuration Resolver` (`false/0`, `Fail-closed`, `AuthVersion`) | `R1` | `EP-05/FT-08` | `FR-11-10, 14`, `NFR-11-03` | `TSK-11-010` | `Backend`, `Cache`, `Tests` | `AC-11-10, 25, 35` | `4–6` / `High` / `High` | `Needs PoC` |
| `TSK-11-012` | بناء `Minimum Policy Versioning` (`PolicyVersion` + `PolicySnapshot` مصغر) | `R1` | `EP-05/FT-08` | `FR-11-13, 14` | `TSK-11-010` | `DB`, `Backend`, `Tests` | `AC-11-13, 14` | `3–5` / `Med` / `Med` | `Needs Decision` |
| `TSK-11-013` | عقود الأحداث والخدمات المشتركة (`Sync Contracts` & `Async Outbox`) | `R1` | `EP-04/FT-06` | `FR-11-22`, `GAP-063` | `TSK-11-007` | `Shared`, `Backend` | `AC-11-22` (`Contract`) | `3–4` / `Med` / `Med` | `Blocked` |
| `TSK-11-014` | إعداد `SEC-08 SectorManifest` وتسجيل صلاحيات `SEC-08` | `R2` | `EP-06/FT-09` | `FR-11-01, 02`, `DEC-11-08` | `TSK-11-008, 009` | `Backend`, `Shared` | `AC-11-01, 02` | `2–3` / `Low` / `Med` | `Needs Decision` |
| `TSK-11-015` | تسجيل مفاتيح `CFG-08` (`R0`) وتطبيق `Membership Integrity` المستقلة | `R2` | `EP-06/FT-09/10` | `FR-11-09, 24`, `CFG-08-004` | `TSK-11-011, 014` | `Backend`, `Tests` | `AC-11-36` (`Int`) | `3–5` / `Med` / `Med` | `Blocked` |
| `TSK-11-016` | عقود المزامنة الاختيارية لـ `SEC-08` مع `SEC-04/05` (`GAP-050, 060`) | `R2` | `EP-06/FT-10` | `FR-11-24`, `GAP-050, 060` | `TSK-11-013, 015` | `Backend`, `Events`, `Tests` | `AC-11-37` (`Int`) | `3–5` / `Med` / `Med` | `Blocked` |
| `TSK-11-017` | إغلاق `GAP-059, 061` واتساق `Security Policy` عبر `REST/WS/Jobs` | `R2` | `EP-06/FT-11` | `GAP-059, 061` | `TSK-11-011, 015` | `Backend`, `WS`, `Tests` | `AC-11-14, 40` (`Security`) | `4–6` / `High` / `High` | `Blocked` |
| `TSK-11-018` | بناء `UserPreference` (`CFG-08-010B, 016A/C`) + واجهات `SEC-08 Foundation UX` | `R2` | `EP-06/FT-11/12` | `FR-11-16, 17`, `UX-DEC-04` | `TSK-11-015` | `DB`, `Backend`, `Web/Mobile` | `AC-11-16, 17` (`E2E`) | `5–8` / `Med` / `Med` | `Needs Decision` |
| `TSK-11-019` | بناء `EntityRegistry` (`Hybrid Registration`) وترحيل `CustomFieldEntity` | `R3` | `EP-07/FT-13` | `FR-11-05`, `ADR-11-02` | `TSK-11-007` (+ `PoC-04`) | `DB`, `Backend`, `Tests` | `AC-11-05` (`Int`) | `3–5` / `Med` / `Med` | `Needs PoC` |
| `TSK-11-020` | توسيع `CustomFieldsService` لـ `STAFF`, `PARENT`, `CLASSROOM` (`CFG-04-17`) | `R3` | `EP-07/FT-13` | `FR-11-06, 20`, `DEC-11-07` | `TSK-11-019` | `Backend`, `API`, `Tests` | `AC-11-06, 20` (`E2E`) | `4–6` / `Med` / `Med` | `Needs Decision` |
| `TSK-11-021` | دعم `isSensitive`, `Field Archival`, و`Missing Values Finder` | `R3` | `EP-07/FT-13` | `FR-11-06`, `NFR-11-02` | `TSK-11-020` | `Backend`, `Web`, `Tests` | `AC-11-06, 24` | `3–5` / `Med` / `Med` | `Blocked` |
| `TSK-11-022` | بناء `FormDefinition/Version` و`Basic Drag & Drop Form Builder` (مع بدائل لوحة المفاتيح) | `R3` | `EP-08/FT-14` | `FR-11-07`, `NFR-11-06`, `UX-DEC-03` | `TSK-11-020` | `DB`, `Backend`, `Web` | `AC-11-07, 28` (`A11y`) | `6–10` / `High` / `Med` | `Needs Decision` |
| `TSK-11-023` | بناء `Customization Studio` (`Overview`, `Policies Editor`, `Versions/Rollback`) | `R3` | `EP-08/FT-15` | `FR-11-13, 16`, `UX-DEC-01/02` | `TSK-11-012, 018` | `Web`, `API`, `Tests` | `AC-11-13, 16, 29` | `6–9` / `High` / `Med` | `Needs Decision` |
| `TSK-11-024` | بناء محرك الشروط التصريحية (`Typed AST`, `DAG`, `Visual Condition Builder`) | `R4` | `EP-09/FT-16` | `FR-11-08`, `NFR-11-01`, `GAP-064` | `TSK-11-022` (+ `PoC-05`) | `Shared`, `Backend`, `Web` | `AC-11-08, 23` | `5–8` / `High` / `High` | `Needs PoC` |
| `TSK-11-025` | بناء مكونات `Guarded State Machine` و`Workflow Templates` (`In-flight Versioning`) | `R4` | `EP-09/FT-17` | `FR-11-11, 12`, `DEC-11-03` | `TSK-11-012` | `DB`, `Backend`, `Web` | `AC-11-11, 12` | `6–10` / `High` / `High` | `Needs Decision` |
| `TSK-11-026` | تخصيص `Dashboard`, `Document Templates`, وأعمدة التقارير (بصلاحيات التنفيذ) | `R4` | `EP-10/FT-18` | `FR-11-18, 19` | `TSK-11-021, 023` | `Backend`, `Web`, `Tests` | `AC-11-18, 19, 38` | `5–8` / `Med` / `Med` | `Blocked` |
| `TSK-11-027` | تغليف `Developer SDK` واختبارات العمارة في `CI` | `R5` | `EP-11/FT-19` | `NFR-11-08`, `GAP-063` | `TSK-11-007, 019` | `Shared`, `CI` | `AC-11-30` | `3–5` / `Med` / `Low` | `Blocked` |
| `TSK-11-028` | بناء أداة `pnpm generate:sector` ودليل القطاع الجديد | `R5` | `EP-11/FT-19` | `FR-11-01` | `TSK-11-027` | `CLI/Tooling`, `Docs` | اختبار توليد تجريبي | `3–4` / `Med` / `Low` | `Blocked` |
| `TSK-11-029` | ترحيل `enrollmentConfig` و`studentPolicyConfig` (`Shadow Reads` + `Cutover`) | `R3` | `EP-05/FT-07` | `FR-11-21`, `GAP-033, 038` | `TSK-11-010` (+ `PoC-06`) | `Scripts`, `Backend`, `Tests` | `AC-11-21, 27` | `4–6` / `Med` / `High` | `Needs PoC` |
| `TSK-11-030` | ترحيل `SchoolModule`, `TeacherChatSettings`, و`DashboardLayout` | `R2/R3` | `EP-04/FT-06` | `NFR-11-05` | `TSK-11-009, 018` | `Migrations`, `Backend` | `AC-11-27` (`Migration`) | `3–5` / `Med` / `High` | `Blocked` |
| `TSK-11-031` | تفعيل `Institutional Entitlements` و`Authorized Data Sharing` (الوزاري) | `Future` | `EP-12/FT-20` | `FR-11-23`, `UNK-41` | `TSK-11-009` + تحقق ميداني | `DB`, `Backend`, `Web` | `AC-11-31..35` | `6–10` / `High` / `High` | `Needs Decision` |
| `TSK-11-032` | القنوات الوزارية والإقرار الرسمي (`CFG-08-008A/B`) | `Future` | `EP-12/FT-20` | `UNK-39, 40` | `TSK-11-031` | `Backend`, `Web/Mobile` | `AC-11-31, 35` | `4–6` / `Med` / `Med` | `Needs Decision` |
