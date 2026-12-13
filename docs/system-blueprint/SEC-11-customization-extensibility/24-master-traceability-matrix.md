# 24 — مصفوفة التتبع الشاملة (`Master Traceability Matrix`)

## 1. ملخص الأعداد الفعلية للمعرفات (تم التحقق آلياً)
- **`FR-11`:** `24` متطلباً وظيفياً (`FR-11-01` .. `FR-11-24`)
- **`NFR-11`:** `8` متطلبات غير وظيفية (`NFR-11-01` .. `NFR-11-08`)
- **`BR-11`:** `12` قاعدة عمل (`BR-11-01` .. `BR-11-12`)
- **`CFG-11`:** `8` إعدادات حوكمة لـ `SEC-11` *(مفصولة عن `CFG-08` الـ `34` و`CFG-04` الـ `17` وإعدادات `SEC-05`)*
- **`AC-11`:** `40` معيار قبول فردي (`AC-11-01` .. `AC-11-40`)
- **`DEC-11`:** `9` | **`ADR-11`:** `10` | **`UX-DEC`:** `4` | **`PoC`:** `6` *(جميعها `Proposed` / غير منفذة)*

> **ملاحظة حالة التحقق:** الحالة الحالية لجميع الصفوف أدناه هي **`Defined & Mapped`** (معرّفة ومربوطة بالوثائق) — **ولا يُدّعى أنها `Verified` أو `Tested` أو `Implemented` بعد**.

---

## 2. مصفوفة التتبع الفردية للمتطلبات (`FR-11-01..24` & `NFR-11-01..08`)

| ID | المصدر | وثيقة الـ Blueprint | المالك | الإعداد المرتبط | القرار | معيار القبول | الاختبار المخطط | النطاق | الاعتماديات | الحالة |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- | :--- | :---: | :--- | :---: |
| `FR-11-01` | `Phase 03/15` | `04`, `05` | `SEC-11` | `Manifest` | `DEC-11-01`, `ADR-11-01` | `AC-11-01` | `PoC-01` + `Contract` | `F0` | `SEC-02` | `Defined & Mapped` |
| `FR-11-02` | `Phase 03/15` | `05`, `15` | `SEC-02` | `CFG-11-01` | `DEC-11-04`, `ADR-11-09` | `AC-11-02` | `Security / Unit` | `F0` | `SEC-02` | `Defined & Mapped` |
| `FR-11-03` | `Phase 03/15` | `05`, `06` | `SEC-11` | `Manifest` | `ADR-11-01` | `AC-11-03` | `PoC-01` + `CI` | `F0` | `FR-11-01` | `Defined & Mapped` |
| `FR-11-04` | `Phase 03/15` | `06`, `18` | `SEC-11` | `CFG-11-03, 06` | `DEC-11-01` | `AC-11-04` | `Integration / E2E` | `F1` | `SEC-01` | `Defined & Mapped` |
| `FR-11-05` | `GAP-032` | `08` | `SEC-11` | `EntityRegistry` | `ADR-11-02` | `AC-11-05` | `PoC-04` | `Core` | `FR-11-01` | `Defined & Mapped` |
| `FR-11-06` | `Phase 03/15` | `08` | `SEC-11` | `CFG-11-02` | `ADR-11-03` | `AC-11-06` | `Integration` | `Core` | `FR-11-05` | `Defined & Mapped` |
| `FR-11-07` | `Phase 03/15` | `09`, `16` | `SEC-11` | `FormDef` | `UX-DEC-02/03` | `AC-11-07` | `Usability / A11y` | `Core` | `FR-11-06` | `Defined & Mapped` |
| `FR-11-08` | `GAP-064` | `10` | `SEC-11` | `CFG-11-05` | `ADR-11-06` | `AC-11-08` | `PoC-05` | `Adv` | `FR-11-07` | `Defined & Mapped` |
| `FR-11-09` | `GAP-062` | `11`, `18` | `SEC-11` | `CFG-11-*`, `CFG-08-*` | `ADR-11-04` | `AC-11-09` | `PoC-02` + `Unit` | `F0` | `FR-11-01` | `Defined & Mapped` |
| `FR-11-10` | `Phase 03/15` | `12` | `SEC-11` | `CFG-04/05/08` | `DEC-11-06`, `ADR-11-05` | `AC-11-10` | `PoC-02` | `F0/Core` | `FR-11-09` | `Defined & Mapped` |
| `FR-11-11` | `Phase 03/15` | `14` | `SEC-11` | `WorkflowTemplate` | `DEC-11-03`, `ADR-11-07` | `AC-11-11` | `Integration` | `Adv` | `FR-11-09` | `Defined & Mapped` |
| `FR-11-12` | `Phase 03/15` | `14` | `SEC-11` | `WorkflowVersion` | `ADR-11-07` | `AC-11-12` | `Integration` | `Adv` | `FR-11-11` | `Defined & Mapped` |
| `FR-11-13` | `GAP-062` | `13` | `SEC-11` | `CFG-11-04` | `ADR-11-04` | `AC-11-13` | `E2E / Concurrency` | `Core` | `FR-11-09` | `Defined & Mapped` |
| `FR-11-14` | `Phase 03/15` | `13`, `20` | `SEC-11` | `PolicySnapshot` | `ADR-11-08` | `AC-11-14` | `PoC-03` | `F0/F2` | `FR-11-13` | `Defined & Mapped` |
| `FR-11-15` | `GAP-004/006` | `15`, `20` | `SEC-02` | `CFG-08-013B` | `ADR-11-09` | `AC-11-15` | `Security / Audit` | `F0` | `SEC-02` | `Defined & Mapped` |
| `FR-11-16` | `GAP-033` | `16` | `SEC-11` | `Studio` | `UX-DEC-01/02` | `AC-11-16` | `Usability` | `F2/Core` | `FR-11-04, 10` | `Defined & Mapped` |
| `FR-11-17` | `Phase 03/15` | `17`, `20` | `SEC-11` | `CFG-08-010B, 016*` | `ADR-11-04` | `AC-11-17` | `Integration` | `F1` | `FR-11-09` | `Defined & Mapped` |
| `FR-11-18` | `Phase 03/15` | `17` | `SEC-11` | `CFG-11-07` | `UX-DEC-01` | `AC-11-18` | `E2E` | `Adv` | `FR-11-01, 15` | `Defined & Mapped` |
| `FR-11-19` | `Phase 03/15` | `17` | `SEC-11` | `Templates` | `UX-DEC-02` | `AC-11-19` | `Security / E2E` | `Adv` | `FR-11-05` | `Defined & Mapped` |
| `FR-11-20` | `GAP-032`, `CFG-04-17` | `08`, `21` | `SEC-11` | `CFG-04-17` | `DEC-11-07` | `AC-11-20` | `PoC-04` + `Migration` | `Core` | `FR-11-05` | `Defined & Mapped` |
| `FR-11-21` | `GAP-038` | `21` | `SEC-11/05` | `enrollment/studentPolicy` | `DEC-11-05` | `AC-11-21` | `PoC-06` | `Core` | `FR-11-09` | `Defined & Mapped` |
| `FR-11-22` | `GAP-063` | `19` | `SEC-11` | `Contracts` | `ADR-11-01` | `AC-11-22` | `Architecture / CI` | `F0/F1` | `FR-11-01` | `Defined & Mapped` |
| `FR-11-23` | `Batch 2 Add` | `01`, `02`, `15` | `SEC-01/02/11` | `Entitlements` | `DEC-11-09` | `AC-11-31..35, 38..40` | `Security / Isolation` | `Future/F0` | `SEC-01/02` | `Defined & Mapped` |
| `FR-11-24` | `Batch 2 Add` | `05`, `19`, `20` | `SEC-11/08` | `Manifest Deps` | `DEC-11-09` | `AC-11-36, 37` | `Contract / Degradation` | `F0/F1` | `FR-11-01` | `Defined & Mapped` |
| `NFR-11-01` | `GAP-004` | `10`, `15` | `SEC-02/11` | `Security` | `ADR-11-06/09` | `AC-11-23` | `Security Tests` | `F0` | `SEC-02` | `Defined & Mapped` |
| `NFR-11-02` | `SEC-01/02` | `15`, `18` | `SEC-11` | `Isolation` | `DEC-11-09` | `AC-11-24`, `38` | `Tenant Isolation` | `F0` | `SEC-01` | `Defined & Mapped` |
| `NFR-11-03` | `Phase 03/15` | `13`, `20` | `SEC-11` | `Cache/Perf` | `ADR-11-08` | `AC-11-25`, `40` | `PoC-03` + `Perf` | `F0/F2` | `FR-11-14` | `Defined & Mapped` |
| `NFR-11-04` | `GAP-006` | `13`, `15` | `SEC-02` | `CFG-11-08` | `ADR-11-10` | `AC-11-26` | `Audit Tests` | `F0` | `SEC-02` | `Defined & Mapped` |
| `NFR-11-05` | `Phase 03/15` | `06`, `21` | `SEC-11` | `Migration` | `ADR-11-03/04` | `AC-11-27`, `39` | `Migration / Regression` | `F2/Core` | `FR-11-04` | `Defined & Mapped` |
| `NFR-11-06` | `Phase 03/15` | `09`, `16` | `SEC-11` | `RTL/A11y` | `UX-DEC-03` | `AC-11-28` | `A11y / Usability` | `Core` | `FR-11-07` | `Defined & Mapped` |
| `NFR-11-07` | `Phase 03/15` | `13`, `21` | `SEC-11` | `Rollback` | `ADR-11-04` | `AC-11-29` | `E2E` | `Core` | `FR-11-13` | `Defined & Mapped` |
| `NFR-11-08` | `Phase 03/15` | `04`, `05` | `SEC-11` | `CI/TS` | `ADR-11-01` | `AC-11-30` | `PoC-01` + `CI` | `F0` | `FR-11-01` | `Defined & Mapped` |

---

## 3. قواعد العمل وإعدادات الحوكمة (`BR-11-01..12` & `CFG-11-01..08`)
- **قواعد العمل (`12` قاعدة):** `BR-11-01` (ملكية منطق القطاع)، `BR-11-02` (منع الوصول المباشر للجداول)، `BR-11-03` (فصل التوفر عن التفعيل)، `BR-11-04` (حفظ البيانات عند التعطيل)، `BR-11-05` (حماية `Core Fields`)، `BR-11-06` (إلزامية المخفي الاختياري فقط)، `BR-11-07` (عدم توحيد نموذج الوراثة)، `BR-11-08` (`Per-Setting Resolution`)، `BR-11-09` (حظر `JS/SQL`)، `BR-11-10` (`Rollback` لا يلغي المعاملات)، `BR-11-11` (`Deny-by-default`)، `BR-11-12` (فصل `User Preferences`).
- **إعدادات `SEC-11` (`8` إعدادات):** `CFG-11-01` (`Deny-by-default`), `CFG-11-02` (حد الحقول `40` مقترح), `CFG-11-03` (وصول الأرشيف), `CFG-11-04` (إلزامية المعاينة), `CFG-11-05` (الشروط التصريحية), `CFG-11-06` (المعاملات الجارية عند التعطيل), `CFG-11-07` (تخصيص اللوحة), `CFG-11-08` (مدة حفظ التدقيق `UNK-36`).
