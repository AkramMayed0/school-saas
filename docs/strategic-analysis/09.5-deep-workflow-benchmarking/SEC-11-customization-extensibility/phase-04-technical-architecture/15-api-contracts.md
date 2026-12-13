# 15 — عقود واجهات البرمجة (`API Contracts`)

## 1. مسارات `REST APIs` المبدئية (تُحمى جميعها بـ `JwtAuthGuard + RolesGuard + @RequirePermission`)

| المجال | المسار المبدئي | الوظيفة |
| :--- | :--- | :--- |
| **القطاعات والوحدات** | `GET /api/v1/extensibility/sectors` | عرض القطاعات المسجلة وحالتها للمدرسة |
| **تفعيل/تعطيل وحدة** | `PATCH /api/v1/schools/:schoolId/modules/:sectorId` | تفعيل أو تعطيل مع فحص الاعتماديات والمعاملات الجارية |
| **قراءة الإعداد الفعال** | `GET /api/v1/config/effective?sector=...` | إرجاع القيم الفعالة ومصدر كل مفتاح (`Locked/Inherited/Local`) |
| **مسودة السياسة** | `PUT /api/v1/config/drafts` | حفظ مسودة مع تحقق `Zod/class-validator` و`expectedVersion` |
| **معاينة الأثر والنشر** | `POST /api/v1/config/versions/:id/preview` و`.../publish` | حساب `Change Diff` ونشر ذري بـ `Optimistic Locking` |
| **التراجع (`Rollback`)** | `POST /api/v1/config/versions/:id/rollback` | إنشاء نسخة جديدة بقيم النسخة المحددة + `AuditLog` |
| **الحقول والنماذج** | `/api/v1/custom-fields/*` و`/api/v1/forms/*` | إدارة الحقول، أرشفتها، ومعاينة/نشر النماذج |
| **التفضيلات الشخصية** | `GET/PUT /api/v1/me/preferences` | قراءة وحفظ تفضيلات المستخدم دون دورة نشر |

---

## 2. معايير الـ `DTOs` والأخطاء والتزامن
- **`Optimistic Locking`:** إرجاع `409 CONFLICT` (`CFG_VERSION_CONFLICT`) عند تعارض `expectedVersion`.
- **`Error Codes` موحدة:** مثل `CFG_LOCKED_OVERRIDE_FORBIDDEN` (`403`)، `CFG_OUT_OF_BOUNDS` (`400`)، `MODULE_DEPENDENCY_MISSING` (`409`)، `FORM_CONDITION_CYCLE` (`422`).
- **`Pagination`:** إلزامي لقوائم `PolicyVersion` و`AuditLog` و`CustomFieldDefinition`.
