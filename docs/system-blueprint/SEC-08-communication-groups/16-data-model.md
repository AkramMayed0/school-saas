# 16 — نموذج البيانات (`Data Model: Current, Conceptual & Logical`)

> **تنبيه:** لا يُعتمد نموذج التخزين الموحد نهائياً بعد (`ADR-08-002` `Proposed`)؛ ولا يتم تعديل `Prisma Schema` في هذه المرحلة.

## 1. النماذج الثلاثة المستقلة (`Current ER`، `Conceptual`، `Logical`)

```mermaid
erDiagram
    SCHOOL ||--o{ GROUP : owns
    GROUP ||--o{ GROUP_MEMBER : has
    GROUP ||--o{ GROUP_POST : contains
    GROUP_POST ||--o{ POST_COMMENT : has
    BUS ||--o| GROUP : links
    SCHOOL ||--o{ TEACHER_CHAT_SETTINGS : configures
    SCHOOL ||--o{ CONVERSATION : owns
    CONVERSATION ||--o{ CONVERSATION_PARTICIPANT : has
    CONVERSATION ||--o{ DIRECT_MESSAGE : contains
    SCHOOL ||--o{ NOTIFICATION : scopes
    USER ||--o{ DEVICE_TOKEN : registers
```
**1) `Current ER Model` (`AS-IS` الكامل في `schema.prisma`):** يشمل جميع الكيانات الـ `11` الموجودة فعلياً (`Group`, `GroupMember`, `GroupPost`, `PostComment`, `Bus.groupId`, `TeacherChatSettings`, `Conversation`, `ConversationParticipant`, `DirectMessage`, `Notification`, `DeviceToken`).

```mermaid
flowchart LR
    Conv["Conversation / Channel"] --> Part["Participant + MembershipSource"]
    Conv --> Topic["Topic"]
    Conv --> Msg["Message + Attachment + Reaction + Revision"]
    Conv --> Ann["Announcement -> Version -> Acknowledgment"]
    Msg --> Mod["ModerationReport + LegalHold"]
    Sync["SyncEvent (syncSeq)"] --- Conv & Msg & Part
```
**2) `Proposed Conceptual Model`:** يوضح تدفق المفاهيم دون إلزام جدول لكل مفهوم.

```mermaid
erDiagram
    CONVERSATION ||--o{ CONVERSATION_PARTICIPANT : has
    CONVERSATION ||--o{ TOPIC : organizes
    CONVERSATION ||--o{ MESSAGE : stores
    CONVERSATION_PARTICIPANT ||--o{ MEMBERSHIP_SOURCE : derived_from
    CONVERSATION_PARTICIPANT ||--o{ FOLDER_MEMBERSHIP : grouped_in
    MESSAGE ||--o{ ATTACHMENT : links
    MESSAGE ||--o{ REACTION : reacts
    MESSAGE ||--o{ MESSAGE_REVISION : revises
    CONVERSATION ||--o{ ANNOUNCEMENT : publishes
    ANNOUNCEMENT ||--o{ ANNOUNCEMENT_VERSION : versions
    ANNOUNCEMENT_VERSION ||--o{ ACKNOWLEDGMENT : confirms
    MODERATION_REPORT ||--o{ AUDIT_EVENT : logs
```
**3) `Proposed Logical Model`:** يبرز الكيانات المنطقية وعلاقاتها ومفاتيحها المرشحة.

---

## 2. مواصفات المفاهيم الـ `22` والقيود المركبة (`Non-FK Constraints`)

- **العزل وملكية البيانات:** تملك `Conversation` حقل `schoolId` (أو `orgUnitId` + `scopeType=INSTITUTIONAL` للقنوات العابرة للمدارس دون خلط جداول المدارس؛ وتُربط `Notification` بـ `schoolId` للمدرسة أو `orgUnitId` للقنوات العابرة). وتُحكم ملكية `AuditEvent` في **`SEC-02`** و`PolicyVersion` في **`SEC-11`** بينما يحتفظ **`SEC-08`** بـ `PolicySnapshot` وبلاغات المحتوى.
- **توليد `msgSeq` و`syncSeq`:**
  - `msgSeq` فريد لكل `(conversationId, msgSeq)`. يُولّد داخل معاملة عبر `SELECT lastMsgSeq ... FOR UPDATE`؛ **التأثير في القنوات عالية النشاط:** قد يسبب انتظار أقفال الصف عند تزامن مئات الإرسالات، والبديل المستقبلي (دون اعتماده الآن) هو عداد ذري بـ Redis أو تقسيم الطابور (`PoC #12`).
  - `syncSeq` لا يُخزن كمرجع وحيد داخل `Message`؛ بل يُسجل في **`SyncEvent`** (بالتوازي مع الحفظ) ليشمل إنشاء الرسائل والتعديلات والحذف وسحب العضويات.
- **قيود لا تمثلها `FK` بسيطة (تُفرض بالتطبيق أو مفاتيح مركبة):** منع ربط `Topic` أو `Attachment` أو `replyToId` برسالة أو محادثة أخرى عبر التأكد من تطابق `conversationId` و`schoolId` في نفس المعاملة؛ وفصل **`ConversationPreferences`** (كتم/تثبيت/أرشفة المحادثة) عن **`GlobalUserPreferences`** (`Quiet Hours` والمظهر) و**`FolderMembership`** و**`Drafts`** و**`PinnedMessages`**.
- **الاحتفاظ والتعاميم:** فصل `Retention` عن `LegalHold`؛ **لا تُحفظ التعاميم والإقرارات للأبد عشوائياً** بل تخضع لـ `CFG-08-014B`، وتُثبت قائمة مستلمي التعميم في **`AudienceSnapshot`**؛ ويقتصر `DeliveryReceipt` على `DM` والمجموعات الصغيرة مقارنة بـ `ReadCursor` لتجنب تضخم التخزين.
