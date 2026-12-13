# 04 — تحليل نظام المحادثات ودورة حياة الرسالة (AS-IS)

## 1. جرد وظائف المحادثات في النظام الحالي

تنقسم المراسلات في النظام الحالي إلى نمطين منفصلين تماماً:
1. **المحادثات الفردية (`Direct Messages` / `Conversation`):** محادثات ثنائية (1-on-1) فقط في [communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts).
2. **منشورات المجموعات (`GroupPost` & `PostComment`):** نظام منشورات وتعليقات داخل المجموعات في [groups.service.ts](../../../../../apps/api/src/modules/groups/groups.service.ts).

| الوظيفة | الحالة في الدردشة الفردية | الحالة في المجموعات | الأدلة والملاحظات |
| :--- | :---: | :---: | :--- |
| **المحادثة الفردية (1-on-1)** | موجودة | — | `startOrGetConversation` تتحقق من مشاركين اثنين فقط |
| **المحادثة الجماعية الفورية (Group Chat)** | غير موجودة | جزئية | المجموعات مبنية كـ `Post + Comment` لا كسيل رسائل شبيه بالدردشة |
| **الرسائل النصية** | موجودة | موجودة | `DirectMessage.content` و`GroupPost.content` و`PostComment.content` |
| **الصور / الفيديو / الملفات / الصوت** | غير موجودة | غير موجودة | حقول `attachments Json?` غير مستخدمة في الـ DTOs والواجهات |
| **الرد على رسالة (`Reply`)** | جزئية | غير موجودة | يتم في الواجهة بدمج نص اقتباس داخل المتن (`↩ author: snippet\nbody`) دون `replyToId` في DB |
| **إعادة التوجيه (`Forward`)** | غير موجودة | غير موجودة | لا توجد آلية أو حقل لإعادة التوجيه |
| **تعديل الرسالة / المنشور / التعليق** | موجودة | موجودة | `PATCH /communication/messages/:id` (يضع `isEdited: true`)؛ و`PATCH /groups/posts/:id` و`comments/:id` |
| **حذف الرسالة** | موجودة (Soft Delete) | موجودة (Hard Delete) | الدردشة تضع `deletedAt` وتمسح النص لعبارة حذف؛ المجموعات تحذف السجل نهائياً (`delete`) |
| **التفاعلات (`Reactions`)** | غير موجودة | غير موجودة | لا يوجد نموذج أو واجهة للتفاعلات |
| **الإشارات (`Mentions`)** | غير موجودة | جزئية | توجد تعبيرات Regex في الواجهة (`[[uid:id\|name]]`) لكن دون منتقي مستخدمين أو تنبيهات Mentions بالخادم |
| **تثبيت الرسائل (`Pin`)** | غير موجودة | موجودة | `GroupPost.isPinned` موجودة للمنشورات فقط |
| **البحث داخل المحادثات** | غير موجودة | غير موجودة | لا يوجد Endpoint للبحث النصي في الرسائل أو المنشورات |
| **الرسائل غير المقروءة (`Unread Count`)** | غير موجودة | موجودة | تحسب في `listGroups` عبر `lastReadAt` (`attachUnreadCounts`)؛ غائبة عن `listConversations` |
| **مؤشرات الكتابة (`Typing`) وحالة الاتصال (`Presence`)** | غير موجودة | غير موجودة | لا توجد أحداث WebSocket للكتابة أو Online/Last Seen |
| **إيصالات التسليم والقراءة (`Delivered / Read`)** | غير موجودة | جزئية | لا يوجد تتبع per-message؛ `ConversationParticipant.lastReadAt` يحدث عند فتح الرسائل دون بثه للطرف الآخر |
| **كتم إشعارات المحادثة / الأرشفة / الحظر والإبلاغ** | أرشفة فردية فقط (`archivedAt`) | توجد حقول `archivedAt` و`clearedAt` في `ConversationParticipant` تُضبط عند `deleteConversation` وتُلغى عند إعادة فتح المحادثة، لكن **لا يوجد كتم لإشعارات المحادثة** (بخلاف `GroupMember.isMuted` المخصص لكتم مشاركة/تعليق العضو)، ولا يوجد حظر أو إبلاغ. |

---

## 2. تتبع دورة حياة الرسالة من الإرسال إلى الاستلام (13 خطوة)

1. **إنشاء الرسالة في الواجهة:** يكتب المستخدم النص في `ChatScreen.tsx` أو `CommunicationPanel.tsx` (لا توجد حالة `Pending` متفائلة قبل رد الخادم).
2. **التحقق في الواجهة:** التحقق من عدم فراغ النص فقط.
3. **المصادقة (`Auth`):** إرفاق `Authorization: Bearer <JWT>` و`x-school-id` (في الويب) أو التوكن في الهيدر.
4. **التحقق في الخادم (`Guards`):** يفحص `JwtAuthGuard` و`ModuleAccessGuard` (`COMMUNICATION`) و`RolesGuard`.
5. **إرسال الطلب:** يتم الإرسال عبر **HTTP POST** (`/api/communication/conversations/:id/messages`) وليس عبر WebSocket.
6. **التحقق من المدخلات والعضوية:** يتحقق `ValidationPipe` من `SendMessageDto`، ثم يتأكد `sendMessage` أن المرسل مشارك في `ConversationParticipant` وأن المحادثة تتبع `schoolId`.
7. **تخزين الرسالة:** ينشئ `prisma.directMessage.create` السجل ويحدث `conversation.lastMessageAt` و`lastReadAt` للمرسل.
8. **تأكيد الحفظ:** يعيد الخادم كائن الرسالة + `outsideWorkHoursNotice` (إن وُجد للمعلم خارج ساعات الدوام).
9. **إنشاء الإشعار:** ينشئ الخادم سجلاً في `Notification` (`type: 'MESSAGE'`) لكل مستلم.
10. **البث اللحظي (`Broadcast`):** يستدعي `CommunicationService` دوال `gateway.emitNewMessage` و`gateway.emitNotification`.
11. **إعادة التحقق في البوابة:** تتحقق البوابة من صلاحية كل متصل في غرفة `conversation:{id}` و`user:{id}` قبل تسليمه الحدث.
12. **استقبال الطرف الآخر:** يلتقط المستمع في الجوال/الويب الحدث `new_message` ويضيفه لقائمة الرسائل (أو يظهر في الاستطلاع الدوري كل 8 ثوانٍ).
13. **تحديث القراءة:** عند استدعاء الطرف الآخر `GET /conversations/:id/messages`، يتحدث `lastReadAt` الخاص به في DB بصمت دون إرسال إيصال قراءة (`Read Receipt`) للمرسل.

---

## 3. مخطط التسلسل: المسار الطبيعي وسيناريو الفشل

```mermaid
sequenceDiagram
    autonumber
    actor Sender as "المرسل (الجوال / الويب)"
    participant API as "CommunicationController / Service"
    participant DB as "MySQL (Prisma)"
    participant GW as "CommunicationGateway (Socket.IO)"
    actor Receiver as "المستلم"

    rect rgb(235, 248, 240)
        Note over Sender,Receiver: المسار الطبيعي (Happy Path)
        Sender->>API: POST /communication/conversations/:id/messages
        API->>DB: التحقق من ConversationParticipant + حفظ DirectMessage
        DB-->>API: تم الحفظ (Persisted)
        API->>DB: إنشاء Notification للمستلم
        API->>GW: emitNewMessage(schoolId, conversationId, msg)
        GW->>DB: إعادة التحقق من المستخدم والعضوية لكل Socket
        GW-->>Receiver: event: "new_message" + "notification"
        API-->>Sender: 201 Created (+ outsideWorkHoursNotice إن وُجد)
    end

    rect rgb(253, 237, 237)
        Note over Sender,Receiver: سيناريو الفشل (انقطاع الإنترنت أو انتهاء الجلسة)
        Sender-xAPI: فشل الشبكة أو 401 Unauthorized
        Note over Sender: لا يوجد Outbox محلي أو إعادة إرسال تلقائية\nتظهر رسالة خطأ ويفقد النص ما لم يعد المستخدم المحاولة يدوياً
    end
```

**شرح المخطط:**  
يُظهر المخطط غياب الحالات المتوسطة للرسالة (`Pending` و`Delivered` و`Read`). الرسالة في النظام الحالي تكون إما غير محفوظة (فشل الطلب في العميل) أو محفوظة بالخادم (`Persisted`). إذا انقطع الإنترنت لحظة الضغط على إرسال، لا يوجد طابور محلي (`Offline Queue`) لإعادة الإرسال تلقائياً.

**مثال تشغيلي واقعي:**  
يكتب ولي أمر رسالة لمدير المدرسة من حافلة فيها تغطية متقطعة ويضغط إرسال. يفشل طلب `POST` بسبب انقطاع الاتصال؛ لا يحفظ تطبيق الجوال المسودة في طابور محلي، ويضطر ولي الأمر لإعادة كتابة الرسالة أو محاولة الإرسال يدوياً بعد عودة الشبكة.
