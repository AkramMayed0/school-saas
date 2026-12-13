# 14 — نموذج البيانات المفاهيمي والمنطقي (`Conceptual & Logical Data Model`)

> **ملاحظة:** الكيانات أدناه **مرشحة للتصميم المنطقي** وليست تعديلاً فعلياً على `schema.prisma` ولا جداول إلزامية كلها في الدفعة الأولى.

## 1. المخطط المفاهيمي (`ER Diagram`)

```mermaid
erDiagram
    School ||--o{ SchoolModule : "activates"
    School ||--o{ ConfigurationValue : "overrides"
    School ||--o{ PolicyVersion : "publishes"
    School ||--o{ CustomFieldDefinition : "defines"
    School ||--o{ FormDefinition : "customizes"
    FormDefinition ||--o{ FormVersion : "versions"
    User ||--o{ UserPreference : "owns"
    PolicyVersion ||--o{ PolicySnapshot : "referenced_by"
```

**شرح المخطط:** ترتبط جميع كيانات التخصيص المدرسية بـ `School` عبر `schoolId` لضمان عزل المستأجرين، بينما ترتبط `UserPreference` بـ `User` مباشرة وتُدار `PolicySnapshot` كمرجع مصغر داخل المعاملات الحساسة.

---

## 2. مقارنة إعادة استخدام الجداول الحالية مقابل جداول جديدة

| الكيان المرشح | الوضع الحالي (`AS-IS`) | التوجه المنطقي المقترح | القيود والفهارس (`Keys & Integrity`) |
| :--- | :--- | :--- | :--- |
| **`SchoolModule`** | موجود (`ModuleKey` enum) | توسيعه بـ `sectorId (VARCHAR)`, `status`, `enabledVersion` | `UQ(schoolId, sectorId)` |
| **`ConfigurationValue`** | أعمدة JSON مبعثرة بـ `School` | جدول موحد أو دمج تدريجي مع إبقاء `School` متوافقاً | `UQ(scopeType, scopeId, configKey, effectiveFrom)` + `IX(schoolId, configKey)` |
| **`PolicyVersion`** | غير موجود | جدول للسياسات الخاضعة للحوكمة والنشر | `UQ(schoolId, policyGroup, versionNumber)` + `version` للتفاؤل |
| **`PolicySnapshot`** | غير موجود | مرجع/حزمة JSON مصغرة داخل سجل المعاملة أو جدول مستقل | `PK(id)`, `FK(policyVersionId)` (بدون `Cascade Delete`) |
| **`CustomFieldDefinition`** | موجود (`STUDENT` فقط) | توسيع `entityType` إلى `VARCHAR(64)` + `isSensitive` + `lifecycleStatus` | `UQ(schoolId, entityType, key)` |
| **`FormDefinition/Version`** | غير موجود | جدولان عند بدء مرحلة `Core Customization` | `UQ(schoolId, formKey, context)` |
| **`WorkflowTemplate/Version`** | غير موجود | جدولان عند بدء `Advanced Customization` | `UQ(schoolId, workflowKey, version)` |
| **`UserPreference`** | جزئي في `dashboardLayout` | جدول خفيف `(userId, prefKey, valueJson)` | `UQ(userId, prefKey)` |
