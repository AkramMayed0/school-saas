# 12 — تحليل الأداء وقابلية التوسع (AS-IS)

## 1. الاختناقات البرمجية المثبتة في الخادم والعميل

| الاختناق | الموقع في الكود | الوصف التقني | الأثر عند التوسع |
| :--- | :--- | :--- | :--- |
| **استعلام `N+1` لحساب غير المقروء** | [groups.service.ts](../../../../../apps/api/src/modules/groups/groups.service.ts#L193-L211) | دالة `attachUnreadCounts` تنفذ `Promise.all(groups.map(... prisma.groupPost.count(...)))` | إذا كان المستخدم عضواً في 30 مجموعة، ينفذ `listGroups` 30 استعلام `COUNT` متوازياً في كل طلب |
| **حلقات تسلسلية عند إرسال رسالة** | [communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts#L330-L353) | حلقة `for` تنفذ `notification.create` و`teacherChatSettings.findUnique` بشكل متسلسل | يبطئ زمن استجابة إرسال الرسالة |
| **غياب الترقيم (`Pagination`)** | `getMessages`، `getPosts`، `listConversations`، `listComments` | تجلب جميع السجلات دفعة واحدة دون `take` أو `cursor` (ما عدا `listNotifications` `take: 50` و`listGroups` آخر منشور واحد) | تضخم استجابة JSON وذاكرة المتصفح/الجوال في المحادثات الطويلة |
| **إعادة التحقق في DB عند كل بث WS** | [communication.gateway.ts](../../../../../apps/api/src/modules/communication/communication.gateway.ts#L482-L512) | تنفيذ `validateSocketAccess` لكل Socket متصل في الغرفة عند كل حدث | في مجموعة صفية بها 100 ولي أمر متصل، كل منشور يولد 100 استعلام DB فوري |
| **الاستطلاع الدوري في الجوال (`Polling`)** | [App.tsx](../../../../../apps/app/App.tsx) | `setInterval(..., 8000)` غير مشروط بحالة الشاشة أو انقطاع الويب سوكيت | ضغط دوري مستمر على الخادم والبطارية حتى مع وجود اتصال WebSocket فعال |
| **غياب `Redis Adapter` في `Socket.IO`** | [communication.gateway.ts](../../../../../apps/api/src/modules/communication/communication.gateway.ts) | البث مقصور على ذاكرة عملية Node.js واحدة | يمنع تشغيل أكثر من خادم API خلف موازن أحمال (`Load Balancer`) |
| **`RateLimitGuard` بالذاكرة (`GAP-001`)** | `apps/api/src/core/guards/rate-limit.guard.ts` | تخزين العدادات في `Map` بحد أقصى `10_000` دلو بالذاكرة | غير مشترك بين الخوادم المتعددة ولا يغطي أحداث `WebSocket` |
