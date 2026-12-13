# 08 — الكيانات والحقول الديناميكية (`Dynamic Entities & Fields`)

## 1. التصميم المستهدف: `Hybrid Core + JSON` و`Entity Registration`
- **الوضع الحالي (`AS-IS`):** `CustomFieldsService` يخدم `STUDENT` فقط (`SUPPORTED_PHASE1_ENTITIES`)؛ بينما `Classroom.customFields` خام بلا خدمة.
- **التصميم المستهدف (`TO-BE — Proposed`):**
  - الإبقاء على **`Hybrid Core + JSON`** (الكيانات الثابتة بأعمدة علائقية + الحقول المخصصة بعمود JSON محكوم) وتوسيعه دون `EAV` أو `Dynamic DDL`.
  - تسجيل الكيانات عبر **`Hybrid Registration`** (`entityType VARCHAR(64)` + `EntityRegistry` في الكود يُملأ من `SectorManifest`) لتفادي تعديل `Enum` مركزي عند كل إضافة.
  - **أولوية التوسع (`DEC-11-07`):** `STAFF` و`PARENT` (`P1`) ثم `CLASSROOM` و`INVOICE` (`P2`) ثم `BUS` (`P3`).

---

## 2. عقد تسجيل الكيان وحماية البيانات
> **قاعدة:** وجود عمود `customFields JSON` وحده لا يكفي لدعم الكيان؛ يجب إعلان `Storage Adapter`، `Validation Adapter`، `Authorization Adapter`، `Query Capabilities`، `Import/Export`، و`Reporting`.

- **دورة حياة الحقل (`FR-11-06`):** `Draft → Published → Deprecated → Archived`.
- **تغيير النوع والأرشفة:** يُمنع تغيير `dataType` مع وجود بيانات فعلية؛ ويُفرّق بين إزالة الحقل من نموذج (تخطيط فقط) وبين **أرشفته** (إخفاؤه من الجديد مع حفظ البيانات التاريخية).
- **الحقول الحساسة (`isSensitive`) والعزل المؤسسي:** تُخفى الحقول الحساسة عن غير المخولين وتُحجب في `AuditLog`، **ولا تسمح الحقول المخصصة بتسريب بيانات مؤسسة أو مدرسة أخرى عبر البحث أو التصدير أو التقارير (`AC-11-38`)**.
