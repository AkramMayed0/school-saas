# 08 — خطة تطوير الخادم (`Backend Implementation Plan`)

> **تنبيه:** لا يتم تعديل الكود الفعلي أو اعتماد بنية ملفات نهائية قبل حسم `ADR-08-001/002` ونتائج `PoC`.

## 1. الوحدات الحالية المتأثرة (بأدلة الكود)

- `apps/api/src/modules/groups/`: [groups.controller.ts](../../../../../apps/api/src/modules/groups/groups.controller.ts) و[groups.service.ts](../../../../../apps/api/src/modules/groups/groups.service.ts) و`dto/groups.dto.ts`.
- `apps/api/src/modules/communication/`: [communication.controller.ts](../../../../../apps/api/src/modules/communication/communication.controller.ts) و[communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts) و[communication.gateway.ts](../../../../../apps/api/src/modules/communication/communication.gateway.ts).
- وحدات التكامل والحراسة: `access-scope.service.ts`, `permissions.guard.ts`, `rate-limit.guard.ts`, `audit-log.service.ts`, `attendance.service.ts`, `finance.service.ts`, `transport.service.ts`.

---

## 2. المسارات الحالية مقابل المقترحة وهندسة التنفيذ

| المكون في `NestJS` | الوضع الحالي (`AS-IS`) | الخطة المقترحة (`TO-BE` — تدريجياً) |
| :--- | :--- | :--- |
| **`Controllers` & `DTOs`** | `31` مساراً (`/api/groups`, `/api/communication`)، 4 منها بأنواع مضمنة (`GAP-027`) | إغلاق `GAP-027` في `R0`؛ وتبني `API Versioning` (`/api/v2/messaging` أو مسارات متوافقة) مع عقود أخطاء موحدة (`400/403/409/410`) |
| **`Guards` & `Authorization`** | `@Roles` فقط (`GAP-004`) | إضافة `@RequirePermission` + فحص `SchoolContext` و`ActiveRole` و`AssignmentScope` في `AccessScopeService` |
| **`Domain` & `Repositories`** | منطق مخلوط داخل `Services` باستعلامات `N+1` | فصل حدود `Messaging Domain` (`Repositories` نظيفة لـ `Conversation`, `Message`, `MembershipSource`, `SyncEvent`) |
| **`Transactional Outbox` & `Workers`** | إرسال مباشر للـ `WS` دون طابور، وبث `student.absent` فقط | كاتب `OutboxEvent` داخل معاملة الحفظ + `Workers` منفصلة للـ `Push`, `Media`, `Membership Sync`, و`Nightly Reconciliation` |
| **`WebSocket Gateway`** | `In-Memory Socket.IO` (`/ws/communication`) يعيد استعلام DB لكل Socket | إبقاء الفحص الفوري عند `handshake`؛ في `Growth` يُضاف `@socket.io/redis-streams-adapter` + إبطال Cache عند سحب الصلاحية |
| **`Idempotency` & `Event Contracts`** | غير موجودة في الرسائل | فرض `(conversationId, senderId, clientMessageId)` + عقود أحداث `EVT-08-001..010` بـ `eventId` و`schemaVersion` |
