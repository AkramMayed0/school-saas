# 13 — التفويض وعزل المدارس (`Authorization & Tenant Isolation`)

## 1. التكامل مع `SEC-02` ومبدأ `Deny-by-default`
- **تسجيل الصلاحيات (`Permission Registration`):** تعلن كل وحدة صلاحياتها في `SectorManifest`، وتُسجل في طبقة `SEC-02` بوضع **`Deny-by-default`**؛ فلا ترث `CustomRole` القائمة أي صلاحية جديدة تلقائياً.
- **قوالب الأدوار (`Role Templates`):** قوالب مقترحة لتسريع تهيئة مدرسة جديدة، مع بقاء المنح صريحاً ومقيداً بالوحدات المفعلة (`ModuleAccessGuard`).
- **نطاق المورد والحقول (`Resource & Field-level Auth`):** تطبيق التحقق في `Backend` (`RolesGuard` + `@RequirePermission` + `AccessScopeService`)؛ **ولا يُعد إخفاء الحقول أو القوائم في `Frontend` آلية حماية**.

---

## 2. مصفوفة منع التهديدات الأمنية

| التهديد | آلية المنع المعمارية |
| :--- | :--- |
| **`Cross-tenant Access`** | إلزام `schoolId` من سياق الجلسة الموثق في كل استعلام وتحديث لإعداد أو حقل أو نموذج (`GAP-004`) |
| **`Privilege Escalation` & `Unauthorized Overrides`** | منع تعديل مفاتيح `LOCKED` أو خارج `BOUNDED` في `Backend`، ومنع منح صلاحية وحدة غير مفعلة للمدرسة |
| **`Mass Assignment`** | تصفية حقول DTO (`whitelist: true`) وفصل مسارات `School Config` عن `Platform Config` |
| **`Metadata Leakage` & `Unauthorized Search/Export`** | إزالة الحقول المحظورة (`ADMIN_ONLY` / `isSensitive`) قبل الإرجاع أو الفلترة أو التصدير |
| **`Stale Permission Cache` & Background/WS** | إبطال فوري لـ Cache عند تغيير الدور/السياسة الأمنية + تحقق من الصلاحية في `WebSocket` والعمليات الخلفية |
| **`Audit Logging`** | تسجيل التغييرات مع **حجب الأسرار والقيم الحساسة (`Redaction`)** (`GAP-006`) |
