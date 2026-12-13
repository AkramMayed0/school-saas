# 06 — تحليل منظومة الإشعارات وجرد الأحداث (AS-IS)

## 1. جرد أحداث النظام ومصادر الإشعارات (`Event Inventory`)

يستخدم الخادم مكتبة `@nestjs/event-emitter` المُفعّلة في [app.module.ts](../../../../../apps/api/src/app.module.ts#L21)، بالإضافة إلى إنشاء مباشر لسجلات `Notification` في قاعدة البيانات:

| المصدر / الحدث | المسار في الكود | نوع الإشعار (`type`) | المستلمون | القناة المستخدمة | الحالة / الملاحظة |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **رسالة فردية جديدة** | [communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts#L331) | `'MESSAGE'` | المشاركون الآخرون في المحادثة | DB `Notification` + `WS emitNotification` | **يعمل داخل التطبيق فقط** (لا يوجد Push) |
| **غياب طالب (`student.absent`)** | [attendance.service.ts](../../../../../apps/api/src/modules/attendance/attendance.service.ts#L73) → [communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts#L431-L454) | `'ABSENCE'` | أولياء الأمور المرتبطون (`ParentStudentLink`) | DB `Notification` + `WS emitNotification` | **يعمل داخل التطبيق فقط** (لا يوجد Push) |
| **قرب استحقاق تعهد مالي** | [finance.service.ts](../../../../../apps/api/src/modules/finance/finance.service.ts#L326-L333) | `'PLEDGE_DUE'` | مديرو المدرسة + أولياء الأمور | DB `Notification` فقط (`createMany`) | **لا يبث عبر WebSocket** ولا يوجد Push |
| **أحداث الحافلة (`bus.trip_event`)** | [transport.service.ts](../../../../../apps/api/src/modules/transport/transport.service.ts#L206) | — | — | `eventEmitter.emit` فقط | **مهمل (`GAP-031`):** لا يوجد أي `@OnEvent('bus.trip_event')` يستقبله! |
| **منشور أو تعليق جديد بالمجموعة** | [groups.service.ts](../../../../../apps/api/src/modules/groups/groups.service.ts) | — | أعضاء المجموعة | `WS group_post / group_comment` فقط | **لا ينشئ سجل `Notification` في DB** ولا يرسل Push |

---

## 2. تحليل إشعارات الدفع (`Push Notifications`) و`DeviceToken` (`GAP-025`)

- **ما هو موجود فعلياً:**
  - جدول `DeviceToken` في [schema.prisma](../../../../../apps/api/prisma/schema.prisma#L576-L588) يحفظ `userId` و`token` و`platform`.
  - نقطة النهاية `POST /api/communication/device-tokens` في [communication.controller.ts](../../../../../apps/api/src/modules/communication/communication.controller.ts#L178-L184) تحفظ أو تحدث التوكن.
- **ما هو مفقود بالكامل:**
  - لا توجد مكتبة `expo-server-sdk` أو `firebase-admin` أو `apns` في الخادم، ولا توجد دالة تقرأ من `DeviceToken` لإرسال أي إشعار دفع.
  - لا توجد مكتبة `expo-notifications` في تطبيق الجوال `apps/app`؛ التطبيق لا يسجل توكن حقيقي للجهاز عند الدخول.
  - البديل الحالي في الجوال هو مؤقت `setInterval(..., 8000)` في [App.tsx](../../../../../apps/app/App.tsx) لجلب الإشعارات والمحادثات دورياً ما دام التطبيق مفتوحاً في المقدمة.

---

## 3. خصائص وإمكانيات الإشعارات الحالية

- **قراءة الإشعارات:** `GET /communication/notifications` يعيد آخر **50 إشعاراً فقط** مرتبة تنازلياً ([communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts#L403-L410)) دون ترقيم صفحات (`Pagination`) ودون فصل أو تصفية حسب المدرسة (`schoolId`) عند الاستعلام (يعرض الكل لـ `userId`).
- **تحديد كمقروء:** `PATCH /communication/notifications/:id/read` يحدد إشعاراً واحداً فقط كمقروء؛ **لا توجد نقطة نهاية "تحديد الكل كمقروء" (`Mark All as Read`)**.
- **التفضيلات وكتم الإشعارات:** لا توجد إعدادات لتفضيلات الإشعارات، ولا كتم، ولا ربط بالـ Deep Linking للانتقال من الإشعار إلى المحادثة أو الطالب المعني.
