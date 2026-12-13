# 02 — بوابات القرار (`Decision Gates`)

> **تنبيه:** لا يُعتمد أي قرار تلقائياً هنا؛ تبقى جميعها بانتظار قرار **`Akram`**. **يجب التمييز بين الموافقة على تنفيذ `PoC` (لجمع الأدلة) وبين الموافقة النهائية على القرار (`DEC/ADR`) الناتج عنه؛ ولا يُجعل قرار يحتاج `PoC` شرطاً دائرياً لتنفيذ الـ `PoC` نفسه.** كما لا تُعد الصلاحيات الوزارية المستقبلية شرطاً لإطلاق `Pilot A`.

| Decision ID | التوصية المقترحة (`Proposed`) | البدائل | التصنيف | الأدلة المطلوبة (`PoC / Verification`) | المهام المحجوبة (بعد `PoC`) | المالك | آخر نقطة آمنة للقرار |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `DEC-11-01` / `ADR-11-01` | `Modular Monolith` + `Explicit Central Manifest` | `Runtime Plugins` | **`Required Before Development` (`R1`)** + `Needs PoC` | `PoC-01` *(مسموح تنفيذ `PoC-01` بموافقة `PoC` فقط)* | `TSK-11-007` .. `013` | `Akram` | بعد `PoC-01` وقبل `R1` |
| `DEC-11-04` / `ADR-11-09` | فرض `Deny-by-default` للقطاعات الجديدة | وراثة تلقائية | **`Required Before Development` (`R1`)** | مراجعة أمنية + `SEC-02` | `TSK-11-008`, `014` | `Akram` | قبل بدء `R1` |
| `DEC-11-08` / `ADR-11-10` | إطلاق `SEC-08 Foundation` مصغرة (`R1+R2`) | انتظار `SEC-11` كاملاً | **`Required Before Development` (`R1`)** | موافقة `Akram` | `TSK-11-014` .. `018` | `Akram` | قبل بدء `R2` |
| `ADR-11-08` | `Cache` بإصدار + `AuthorizationVersion` + `Fail-closed` | `TTL` فقط / `Redis` إلزامي | **`Required Before Development` (`R1`)** + `Needs PoC` | `PoC-03` (`Multi-instance`) | `TSK-11-011`, `017` | `Akram` | بعد `PoC-03` وقبل `R1` |
| `DEC-11-05` / `ADR-11-04` | صفوف ذرية `Typed` + تفكيك المفاتيح المجمعة | JSON مجمعة | **`Required Before Related Feature`** + `Needs PoC` | `PoC-02` + `PoC-06` *(مطلوبان لحسم القرار)* | `TSK-11-010`, `029` | `Akram` | بعد `PoC-02/06` وقبل `R1/R3` |
| `DEC-11-06` / `ADR-11-05` | حصر الوراثة الأولية في `Platform/School` | تفعيل الوزارة الآن | **`Required Before Development` (`R1`)** | مطابقة `UNK-41` | `TSK-11-010`, `011` | `Akram` | قبل `R1` Resolver |
| `DEC-11-09` | `Institutional Independence & Selective Adoption` | ربط إلزامي شامل | **`Required Before Development` (`R1`)** (حدوداً) | مراجعة العقود | `TSK-11-007`, `009`, `015` | `Akram` | قبل `R1` |
| `DEC-11-02` / `ADR-11-02/03` | `Hybrid Core + JSON` + `EntityRegistry` (`VARCHAR`) | `EAV` / `Enum` | **`Required Before Related Feature` (`R3`)** + `Needs PoC` | `PoC-04` | `TSK-11-019` .. `021` | `Akram` | قبل `R3` |
| `DEC-11-07` | أولوية `STAFF` و`PARENT` ثم `CLASSROOM/INVOICE` | كل الكيانات دفعة | **`Needs Client Verification`** (`UNK-28`) + `R3` | تأكيد أولوية العميل | `TSK-11-020` | `Akram` | قبل `R3` |
| `DEC-11-03` / `ADR-11-06/07` | `Typed AST` + `Workflow Templates` | `JS/SQL`, `Generic Engine` | **`Required Before Related Feature` (`R4`)** + `Needs PoC` | `PoC-05` | `TSK-11-024`, `025` | `Akram` | قبل `R4` |
| `UX-DEC-01..04` | `IA-C`, `UX-C`, بدائل لوحة المفاتيح، `Foundation UX` | `IA-A/B`, `UX-A/B` | **`Required Before Related Feature` (`R2/R3`)** | مراجعة `Design Gate` | `TSK-11-018`, `022`, `023` | `Akram` | قبل واجهات `R2/R3` |
| `UNK-39/40/41` | القنوات والصلاحيات القانونية للوزارة | — | **`Can Be Deferred`** (`Future`) + `Needs Client Verification` | تحقق ميداني وزاري | `TSK-11-031`, `032` | `Akram` | بعد `Pilot A` |
