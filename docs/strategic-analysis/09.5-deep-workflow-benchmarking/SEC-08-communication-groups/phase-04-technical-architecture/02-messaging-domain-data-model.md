# 02 — نموذج مجال المراسلة والبيانات (`Messaging Domain & Data Model`)

> **تنبيه:** تدرس هذه الوثيقة المفاهيم المنطقية دون اعتماد أسماء جداول نهائية؛ كما لا تحوّل كل مفهوم تلقائياً إلى جدول مستقل إلا عند الحاجة الهندسية.

## 1. مقارنة بدائل نموذج البيانات الثلاثة

1. **البديل 1 — النموذج الموحد (`Unified Conversation Model`):** تمثيل المحادثة الفردية، المجموعة، والقناة في كيان `Conversation` واحد بتمييز `type` (`DIRECT`, `GROUP`, `CHANNEL`)، مع `Topic` اختياري و`Message` موحدة.
   - *المزايا:* قائمة موحدة سريعة بلا `UNION` معقد، `Sync Cursor` واحد، `Offline Outbox` موحد، ودعم `Topics` مستقبلاً بسهولة.
   - *العيوب:* يتطلب ترحيل `Group` و`GroupPost` و`PostComment` الحالية.
2. **البديل 2 — إبقاء الفصل (`Separate Group & Direct Message Models`):** الإبقاء على `Group/GroupPost` منفصلة عن `Conversation/DirectMessage`.
   - *المزايا:* أقل تعديل في `Prisma` حالياً.
   - *العيوب:* تكرار منطق المرفقات، البحث، الـ `Outbox`، العدادات، وصعوبة تقديم قائمة موحدة (`FR-08-001`).
3. **البديل 3 — النموذج الهجين (`Hybrid Domain Model`):** توحيد المحادثات والرسائل في `Conversation + Message` للمستقبل، مع الإبقاء مؤقتاً على واجهة توافق (`Compatibility View/Adapter`) لـ `GroupPost` أثناء الترحيل التدريجي.

---

## 2. تجميع المفاهيم الـ 18 في كيانات منطقية متماسكة

| المفهوم | هل يحتاج جدولاً مستقلاً أم يُدمج؟ | الملكية والعزل (`schoolId`) |
| :--- | :--- | :--- |
| `Conversation` و`Channel` | **يدمجان** في كيان `Conversation` (بحقل `type`: `DIRECT/GROUP/CHANNEL` + `channelScope`) | معزول بـ `schoolId` (أو `organizationId` للوزارة) |
| `Topic` | كيان مستقل خفيف مرتبط بـ `Conversation` (`conversationId`, `isClosed`) | موروث من المحادثة الأم |
| `ConversationParticipant` & `UserConversationPreferences` | **يدمجان** (أو جدول تفضيلات عند التوسع): `role`, `canPost`, `isRestricted`, `notifyMuteUntil`, `pinnedAt`, `archivedAt`, `lastReadSeq` | مفتاح فريد `(conversationId, userId)` |
| `MembershipSource` | كيان مستقل (`sourceType`: `ACADEMIC/PARENT_LINK/BUS/MANUAL`, `sourceRefId`, `validUntil`) | يمنع حذف العضو عند انتهاء مصدر واحد (`FR-08-002`) |
| `Message` | كيان أساسي (`conversationId`, `schoolId`, `topicId?`, `senderId`, `clientMessageId`, `msgSeq`, `syncSeq`, `replyToId?`, `deletedAt?`) | مفتاح فريد `(conversationId, senderId, clientMessageId)` + فهرس `(conversationId, msgSeq)`؛ **فصل `msgSeq` (ترتيب داخل المحادثة) عن `syncSeq` (ترتيب التغييرات للمزامنة التفاضلية)**؛ ولمنع العلاقات العابرة للمدارس على مستوى DB يمكن استخدام مفاتيح أجنبية مركبة `(conversationId, schoolId)` |
| `MessageRevision` | جدول خفيف لتاريخ التعديلات (`messageId`, `previousContent`, `editedAt`) — أو يُفعل عند تفعيل التدقيق | يتبع سياسة الاحتفاظ |
| `MessageAttachment` | كيان مستقل (`messageId`, `objectKey`, `mimeType`, `sizeBytes`, `thumbnailKey`, `scanStatus`) | رابط غير عام؛ وصول مصرح به عبر `conversationId` |
| `MessageReaction` | كيان مستقل خفيف (`messageId`, `userId`, `emoji`) | مفتاح فريد `(messageId, userId, emoji)` |
| `ReadCursor` & `DeliveryReceipt` | `ReadCursor` يُخزن كـ `lastReadSeq` في المشارك؛ و`DeliveryReceipt` كسجل خفيف للـ `DM` والمجموعات الصغيرة فقط | لتفادي تضخم ملايين الصفوف في القنوات الكبيرة |
| `Notification` & `DeviceSession` | `Notification` (مع `schoolId` إلزامي!) و`DeviceSession/DeviceToken` | عزل `schoolId` في الاستعلام (`GAP-059`) |
| `ModerationReport`, `AuditEvent`, `OutboxEvent`, `PolicyVersion` | كيانات مستقلة لحوكمة الشكاوى، التدقيق، الموثوقية (`Transactional Outbox`)، وإصدارات السياسات | مرتبطة بـ `schoolId` و`actorId` |

---

## 3. مخططات `ER` للبديلين الرئيسيين

```mermaid
erDiagram
    CONVERSATION ||--o{ CONVERSATION_PARTICIPANT : has
    CONVERSATION ||--o{ TOPIC : organizes
    CONVERSATION ||--o{ MESSAGE : contains
    CONVERSATION_PARTICIPANT ||--o{ MEMBERSHIP_SOURCE : derived_from
    MESSAGE ||--o{ MESSAGE_ATTACHMENT : attaches
    MESSAGE ||--o{ MESSAGE_REACTION : receives
    MESSAGE ||--o{ MESSAGE_REVISION : tracks
    MESSAGE ||--o{ MODERATION_REPORT : reported_in
```
**شرح المخطط (النموذج الموحد المقترح):** يجمع `Conversation` بين الدردشة الفردية والمجموعات والقنوات، ويربط العضوية بـ `MembershipSource` لحماية تعدد المصادر، ويدعم `Topic` و`MessageAttachment` و`ModerationReport` في نموذج متماسك.

```mermaid
erDiagram
    GROUP ||--o{ GROUP_MEMBER : has
    GROUP ||--o{ GROUP_POST : publishes
    GROUP_POST ||--o{ POST_COMMENT : discusses
    CONVERSATION ||--o{ CONVERSATION_PARTICIPANT : has
    CONVERSATION ||--o{ DIRECT_MESSAGE : sends
```
**شرح المخطط (النموذج المنفصل الحالي):** يفصل كلياً بين `Group/GroupPost/PostComment` و`Conversation/DirectMessage`، ما يضاعف جداول المرفقات والتفضيلات والـ Outbox عند توسيع النظام.
