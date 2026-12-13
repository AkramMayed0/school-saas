# 08 — معمارية الحقول الديناميكية (`Dynamic Fields Architecture`)

## 1. تطوير `CustomFieldsService` ونموذج `Hybrid Core + JSON`
- **الوضع الحالي (`AS-IS`):** `CustomFieldDefinition` + `SchoolFieldOverride` مقصوران على `STUDENT` (`SUPPORTED_PHASE1_ENTITIES`، `MAX_CUSTOM_FIELDS_PER_ENTITY = 40`)؛ بينما `Classroom.customFields` خام بلا خدمة.
- **التصميم المستهدف (`Proposed`):** الإبقاء على **`Hybrid Core + JSON`** (الكيانات الأساسية بأعمدة علائقية + الحقول المخصصة في `customFields` المحكومة بتعريفات `CustomFieldDefinition`) دون اللجوء إلى `EAV` أو `Dynamic DDL`.

---

## 2. معالجة دورة حياة الحقل والقيود الفنية

| التحدي التقني | الحل المعماري المقترح |
| :--- | :--- |
| **`Field Definition Versioning` وتغيير النوع** | يُحظر تغيير `fieldType` لحقل يحمل بيانات فعلية؛ يُؤرشف الحقل (`Archived`) ويُنشأ حقل جديد |
| **`Required Fields` مع بيانات تاريخية** | تُفرض الإلزامية على الإنشاء والتعديل اللاحقين فقط، ولا تُبطل السجلات التاريخية السابقة |
| **`Archived Fields` & `Historical Values`** | تبقى القيمة في `customFields` JSON للعرض التاريخي وتُمنع الكتابة عليها في النماذج الجديدة |
| **`Select Options` & `Validation Rules`** | توحيد التحقق في `Backend` (طول، نطاق رقمي، خيارات معتمدة، Regex محدود وآمن من `ReDoS`) |
| **`Unique Constraints`** | الحقول التي تتطلب فهرسة أو فرادة صارمة تبقى كأعمدة `Core` أو تُؤجل لفهارس `MySQL Generated Columns` عند الحاجة المثبتة فقط |
| **`Search`, `Indexing` & `Bulk Imports`** | **لا تفهرس جميع الحقول المخصصة**؛ يُفعل البحث المحدود على الكيانات المسجلة، وتُدمج قواعد التحقق في مسار `Bulk Import` |
| **`Sensitive Fields`** | وسم الحقل كـ `isSensitive` لإخفائه عن غير المخولين وحجبه (`Redaction`) في `AuditLog` |
