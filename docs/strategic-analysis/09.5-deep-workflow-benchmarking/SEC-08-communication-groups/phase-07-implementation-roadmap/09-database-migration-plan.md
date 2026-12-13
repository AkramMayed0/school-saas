# 09 — خطة تطوّر قاعدة البيانات والترحيل (`Database Migration Plan`)

> **تنبيه:** لا يتم تعديل `schema.prisma` أو إنشاء أي ملف `Migration` فعلي في هذه المرحلة التخطيطية.

## ترتيب الـ `Additive Migrations` المقترحة واعتمادياتها

1. **`Migration 01 (الأمان والتصحيحات الفورية — `R0`):** إضافة فهرس `(userId, schoolId, isRead, createdAt)` لـ `Notification` لدعم عزل المدارس (`GAP-059`) دون كسر البيانات القديمة.
2. **`Migration 02 (النواة الموحدة والموثوقية — `R1`):** إنشاء جداول/كيانات `Messaging` الجديدة بشكل **إضافي (`Additive` دون حذف أو تعديل الجداول القديمة)**: `Conversation` (الموحدة/أو الموسعة), `ConversationParticipant`, `MembershipSource`, `Message` (مع قيد فريد `(conversationId, senderId, clientMessageId)` و`(conversationId, msgSeq)`), `SyncEvent`, `OutboxEvent`.
3. **`Migration 03 (الوسائط، المواضيع، القنوات، والحوكمة — `R2/R3/R4`):** إضافة `Attachment`, `Topic`, `Announcement`, `AnnouncementVersion`, `Acknowledgment`, `ModerationReport`, `PolicySnapshot`, و`contentNormalized` مع فهرس `FULLTEXT` (بناءً على نتائج `PoC #5`).
4. **`Migration 04 (`Backfill` والترحيل — `R4`):** تشغيل سكربت `Backfill` من `Group/GroupPost/PostComment/DirectMessage` مع ترتيب حتمي `ORDER BY createdAt ASC, id ASC` والتحقق من عدم تصادم المعرفات (`legacy_id_map` عند اللزوم).
5. **`Migration 05 (التحقق والقطع — `R4/R5`):** تشغيل `Reconciliation` (محتوى، مؤلفون، صلاحيات)، تفعيل `Compatibility Layer`، التحقق المظلي (`Shadow Verification`)، ثم `Cutover`، وتجهيز خطة **`Forward Recovery`** قبل `Legacy Retirement`.
