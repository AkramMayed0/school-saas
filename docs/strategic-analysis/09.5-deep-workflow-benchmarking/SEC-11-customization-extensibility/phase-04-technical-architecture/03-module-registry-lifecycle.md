# 03 — سجل الوحدات ودورة الحياة (`Module Registry & Lifecycle`)

## 1. فصل دورتي الحياة (`Platform` vs `School`)

1. **`Platform Deployment Lifecycle`:** `Development → Registration → Validation → Deployment → Availability → Upgrade → Retirement`.
2. **`School Module Lifecycle`:** `Unavailable → Disabled → Enabled ↔ Suspended → Disabling → ArchivedAccess` *(حالات مرشحة للدراسة)*.

```mermaid
flowchart LR
    Avail["Platform: Availability"] -->|"School Enablement (Check Dependencies)"| Enabled["School: Enabled"]
    Enabled -->|"Disable Request"| Check["Check In-flight & Dependents"]
    Check -->|"Safe"| Archived["School: ArchivedAccess (Read-Only History)"]
    Archived -->|"Re-enablement"| Enabled
```

**شرح المخطط:** لا يُسمح بتفعيل وحدة للمدرسة ما لم تكن متاحة بالمنصة ومُفعّلة اعتمادياتها؛ وعند التعطيل تمر بفحص المعاملات الجارية والقطاعات التابعة وتنتقل إلى `ArchivedAccess` دون حذف أي بيانات.

---

## 2. الانتقال من `SchoolModule` و`ModuleKey` وأثر التعطيل

- **الوضع الحالي (`AS-IS`):** `enum ModuleKey` (`6` قيم ثابتة) + جدول `SchoolModule (schoolId, moduleKey, isEnabled)` + `ModuleAccessGuard`.
- **التصميم المستهدف (`Proposed`):** دعم مفتاح نصي منضبط `sectorId` (أو ترحيل تدريجي من `ModuleKey`) مع حالة `status` موحدة مطابقة لدورة حياة المدرسة (`UNAVAILABLE | DISABLED | ENABLED | SUSPENDED | DISABLING | ARCHIVED_ACCESS`) وحقل `enabledVersion`.
- **أثر التعطيل على القنوات الخمس:**
  - **`REST APIs`:** يرفض `ModuleAccessGuard` عمليات الكتابة (`POST/PATCH/DELETE`)؛ وتُسمح قراءة السجلات التاريخية فقط في حالة `ARCHIVED_ACCESS` لصلاحية مخولة.
  - **`WebSocket`:** يُغلق الاشتراك بالغرف الخاصة بالوحدة المعطلة ويُرفض إرسال أحداث جديدة.
  - **`Background Jobs`:** تتوقف المهام المجدولة الجديدة، وتُستكمل أو تُلغى المهام الجارية وفق سياسة `CFG-11-06`.
  - **`Notifications` & `Exports`:** تتوقف إشعارات الوحدة المعطلة؛ وتبقى إمكانية التصدير التاريخي متاحة لمدير المدرسة المخول (`Historical Read Access`).
