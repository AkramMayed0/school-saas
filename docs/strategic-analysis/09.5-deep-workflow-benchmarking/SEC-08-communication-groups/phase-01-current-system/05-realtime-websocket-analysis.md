# 05 — تحليل البث اللحظي و`WebSocket` (`Socket.IO`) (AS-IS)

## 1. البنية الحالية لبوابة التواصل (`CommunicationGateway`)

تعمل البوابة في [communication.gateway.ts](../../../../../apps/api/src/modules/communication/communication.gateway.ts) (513 سطراً) على مساحة الاسم `/ws/communication` باستخدام `Socket.IO`:

- **المصادقة عند الاتصال (`handleConnection`):**
  1. يستخرج التوكن من `socket.handshake.auth?.token` أو `headers.authorization`، و`schoolId` من `handshake.auth?.schoolId` أو `headers['x-school-id']`.
  2. يتحقق من التوكن عبر `JwtService` ويفحص قاعدة البيانات: `User.isActive`، `tokenVersion`، `mustChangePassword`، `tokenExpiresAt`، و`SchoolMembership.isActive`، و`SchoolModule(COMMUNICATION)`.
  3. إذا نجح التحقق، يضم السوكيت إلى الغرفة الشخصية `user:{userId}` وغرفة المدرسة `school:{schoolId}`.
- **الانضمام إلى الغرف (`join_conversation` / `join_group`):**
  - يتحقق من صلاحية المستخدم وعضويته في المحادثة (`ConversationParticipant`) أو المجموعة (`GroupMember` أو دور إداري مع تفعيل `ModuleKey.GROUPS`) قبل تنفيذ `socket.join(...)`.
- **آلية البث الآمن (`broadcast` — `L482-512`):**
  - قبل إرسال أي حدث (`new_message`, `group_post`, `group_comment`, `notification`)، تجلب البوابة السوكيتات في الغرف المستهدفة عبر `fetchSockets()`، ثم **تعيد التحقق من قاعدة البيانات لكل مستلم** (`validateSocketAccess`)؛ فإذا تم تعطيل المستخدم أو تدوير التوكن أو إلغاء عضويته، يُطرد السوكيت (`disconnect(true)`) ولا يصله الحدث.

---

## 2. مخطط آلية التحقق والبث اللحظي

```mermaid
flowchart TD
    E["حدث من Service\n(رسالة / منشور / تعليق / إشعار)"] --> B["gateway.broadcast(rooms, event, payload)"]
    B --> F["this.server.in(rooms).fetchSockets()\n(الذاكرة المحلية للعملية فقط)"]
    F --> L["لكل Socket متصل: validateSocketAccess()"]
    L --> C{"هل المستخدم نشط\nوالتوكن والعضوية سارية؟"}
    C -->|نعم| Emit["socket.emit(event, payload)"]
    C -->|لا| Kick["socket.disconnect(true)\nعدم تسليم الحدث"]
```

**شرح المخطط:**  
يوفر هذا التصميم حماية أمنية عالية ضد تسرب البيانات اللحظي عند إيقاف حساب أو فصل طالب، لكنه يعتمد كلياً على `fetchSockets()` في الذاكرة المحلية لنسخة Node.js الواحدة، ويزيد من استعلامات قاعدة البيانات مع كل بث لكل متصل.

**مثال تشغيلي واقعي:**  
إذا تم تعطيل حساب معلم في لوحة الإدارة أثناء فتحه صفحة المحادثات، فإن أول رسالة جديدة تصل للمحادثة تستدعي `validateSocketAccess` فتكتشف أن `User.isActive = false` وتفصل اتصاله بالويب سوكيت فوراً دون تسليم الرسالة.

---

## 3. القيود والمخاطر المثبتة في البنية الحالية

1. **غياب `Redis Adapter` (فشل التوسع الأفقي — `GAP-052`):** يستخدم الخادم المحول الافتراضي في الذاكرة (`In-Memory Adapter`). عند تشغيل نسختين (2 Pods/Instances) من الـ API خلف Load Balancer، لن تصل أحداث المستخدم المتصل بالنسخة الأولى إلى المستخدم المتصل بالنسخة الثانية.
2. **إعادة الانضمام للغرف عند إعادة الاتصال (`Reconnect`):** في تطبيق الجوال ([socket.ts](../../../../../apps/app/src/socket.ts)) ولوحة الإدارة ([socket.ts](../../../../../apps/admin-web/src/lib/socket.ts))، يُرسل `join_conversation` أو `join_group` عند تركيب شاشة React (`useEffect`) وليس تلقائياً داخل مستمع `socket.on('connect')`. إذا انقطع الويب سوكيت وأعاد الاتصال في الخلفية، يفقد العميل اشتراكه في غرف المحادثة/المجموعة حتى يعيد فتح الشاشة.
3. **غياب `RateLimitGuard` على أحداث WebSocket:** تخضع نقاط HTTP لحماية `RateLimitGuard`، بينما لا يوجد حد معدل (Throttling) على طلبات `join_conversation` / `join_group` عبر السوكيت.
4. **حمل قاعدة البيانات عند البث (`DB Amplification`):** دالة `validateSocketAccess` تنفذ استعلاماً لقاعدة البيانات لكل Socket في الغرفة عند كل رسالة أو منشور، ما قد يضغط على MySQL في المجموعات الكبيرة.
5. **غياب تعويض الرسائل الفائتة (`Gap Recovery / Sync`):** لا يوجد `sequenceId` أو `ack` أو طلب مزامنة تلقائي للرسائل الفائتة عند عودة الاتصال؛ يعتمد الجوال فقط على الاستطلاع كل `8000ms` لسد الفجوة.
