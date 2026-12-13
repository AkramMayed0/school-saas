# 14 — جرد نماذج البيانات ونقاط الـ API لقطاع `SEC-11` (`AS-IS`)

## 1. نماذج قاعدة البيانات المرتبطة بالتخصيص في `schema.prisma`

| النموذج / الـ `Enum` | الأسطر | الغرض الفعلي |
| :--- | :---: | :--- |
| `enum ModuleKey` & `ModuleDefinition` & `SchoolModule` | `L14-21`, `L84-107` | كتالوج الوحدات الست وتفعيلها واشتراكاتها لكل مدرسة |
| `School` (`gradingConfig`, `enrollmentConfig`, `studentPolicyConfig`) | `L54-56` | تخزين 3 كائنات سياسات JSON على مستوى المدرسة |
| `SchoolMembership.dashboardLayout` | `L148` | تخطيط لوحة التحكم الشخصي للمستخدم داخل المدرسة |
| `CustomRole` & `SchoolMembershipCustomRole` | `L172-208` | الأدوار المخصصة وصلاحياتها (`permissions Json`) |
| `enum CustomFieldEntity / Type / Visibility` | `L811-836` | أنواع الكيانات (6)، أنواع الحقول (9)، ومستويات الرؤية (3) |
| `CustomFieldDefinition` & `SchoolFieldOverride` | `L838-879` | تعريفات الحقول الديناميكية وتجاوزات الحقول الأساسية |
| `AuditLog` | `L881-896` | سجل التدقيق العام (`actorUserId`, `action`, `entityType`, `metadata`) |

---

## 2. نقاط النهاية (`REST API Endpoints`) الحالية للتخصيص

- **`CustomFieldsController` (`/api/custom-fields` — `172` سطراً):**
  - `GET /custom-fields` (جلب السكيما والتجاوزات)، `POST /custom-fields` (إنشاء)، `PATCH /custom-fields/reorder` (ترتيب)، `PATCH /custom-fields/:id` (تعديل)، `DELETE /custom-fields/:id` (حذف/تعطيل)، `PUT /custom-fields/overrides` (تجاوز الحقول الأساسية)، `POST /custom-fields/presets` (تطبيق قالب جاهز).
- **`CustomRolesController` (`/api/custom-roles`):** جلب `PERMISSION_TREE` والقوالب، إنشاء وتعديل وتعطيل وتعيين الأدوار المخصصة.
- **`SchoolAdminController` (`/api/school-admin`):** `GET/PUT enrollment-config` (`L137-148`), `GET/PUT student-policy` (`L632-643`), `GET/PUT/DELETE dashboard-layout` (`L82-119`)، وإدارة `grading-config`.
- **`TenantsController` / `SuperAdmin`:** تفعيل وتعطيل وحدات `SchoolModule` للمدارس.
