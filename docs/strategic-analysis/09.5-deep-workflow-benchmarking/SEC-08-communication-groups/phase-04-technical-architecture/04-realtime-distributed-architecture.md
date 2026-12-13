# 04 — معمارية البث اللحظي والتوزيع (`Realtime & Distributed Architecture`)

> **تاريخ مراجعة المصادر:** `2026-12-13`  
> **المصادر الرسمية:** [Socket.IO Redis Adapter](https://socket.io/docs/v4/redis-adapter/) | [Socket.IO Redis Streams Adapter](https://socket.io/docs/v4/redis-streams-adapter/)

---

## 1. التمييز الدقيق بين الأدوار المعمارية الخمسة

لا نفترض الحاجة لجميع التقنيات دفعة واحدة؛ بل نميز الوظيفة الهندسية لكل طبقة:

| الطبقة | الوظيفة | التقنيات المرشحة | لماذا تختلف عن البقية؟ |
| :--- | :--- | :--- | :--- |
| **1. `Real-time Transport`** | قناة اتصال ثنائية الاتجاه مع العميل | `Socket.IO` (الحالي)، `Native WebSocket`، `HTTP + Long Polling` | `Socket.IO` يوفر إعادة اتصال تلقائية و`Rooms` وتراجعاً لـ `Long Polling` في الشبكات المقيدة |
| **2. `Distributed Socket Adapter`** | تمرير أحداث الغرف بين نسخ الخادم المتعددة | `@socket.io/redis-adapter` (Pub/Sub)، `@socket.io/redis-streams-adapter` | يحل مشكلة `GAP-052` (فقدان البث عند تشغيل أكثر من نسخة API) |
| **3. `Event Bus` vs `Durable Queue`** | نقل أحداث القطاعات ومهام الخلفية (Push/Media) | `Redis Streams`، `BullMQ` (على Redis)، `NATS`، `RabbitMQ` | الطابور الدائم (`Durable Queue`) يضمن عدم ضياع مهمة الـ Push أو المزامنة عند توقف العامل |
| **4. `Cache & Rate Limiting`** | تسريع فحص الصلاحيات وحد المعدل الموزع | `Redis` | يحل `GAP-001` (`RateLimitGuard` بالذاكرة) ويقلل استعلامات `validateSocketAccess` المتكررة |

---

## 2. لماذا لا يكفي `Redis Pub/Sub` وحده لحفظ الرسائل؟

`Redis Pub/Sub` هو نمط **أطلق وانسَ (`Fire-and-Forget`)**: إذا لم يكن هناك مشترك متصل لحظة النشر، أو إذا انقطع اتصال خادم Node.js بـ Redis لثانية واحدة، **يضيع الحدث نهائياً**. لذلك:
> **تنبيه موثوقية:** `Redis Streams` ليس شرطاً وحيداً لتحقيق الموثوقية؛ في الإطلاق الأول (الطيار)، يكفي نمط **`Transactional Outbox` في `MySQL` + `Worker` بسيط** لضمان عدم ضياع الرسائل والإشعارات، بينما تُضاف `Redis Streams` أو الطوابير الموزعة عند تشغيل عدة نسخ API.

1. تُحفظ الرسالة أولاً في قاعدة البيانات (`Durable Persistence`) مع حدث في `OutboxEvent`.
2. في الطيار: يقرأ `Outbox Worker` بسيط الأحداث ويبثها. عند التوسع لتعدد الخوادم: يُستخدم `Redis Streams Adapter` (أو `@socket.io/redis-adapter` مع `Delta Sync` من DB) لضمان البث بين العقد.

---

## 3. خصائص البث اللحظي الحرجة

- **المصادقة وسحب الصلاحية (`Access Revocation`):** الإبقاء على التحقق عند الاتصال، واستبدال استعلام DB الكامل في كل بث بـ **تخزين مؤقت قصير في Redis مع إبطال فوري (`Cache Invalidation`)** عند تعطيل المستخدم أو تغيير عضويته.
- **إعادة الاتصال والانضمام للغرف (`GAP-056C`):** نقل `join_conversation / join_group` إلى مستمع `socket.on('connect')` في العميل + طلب `Delta Sync` للأحداث الفائتة أثناء الانقطاع.
- **`Heartbeat`, `Backpressure` & `Ordering`:** ضبط `pingInterval/pingTimeout`، وتحديد حد أقصى للاتصالات المتزامنة لكل مستخدم، وفرض ترتيب الرسائل بالـ `seq` القادم من الخادم لا من توقيت البث.
