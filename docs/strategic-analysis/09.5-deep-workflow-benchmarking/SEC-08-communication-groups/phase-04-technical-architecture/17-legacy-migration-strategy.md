# 17 — استراتيجية ترحيل النظام الحالي (`Legacy Migration Strategy`)

> **مبدأ نزاهة البيانات:** لا يجوز اختراع حالات تسليم أو قراءة تاريخية لم يسجلها النظام السابق؛ الرسائل القديمة تُرحّل بحالة `Persisted` مع حفظ `lastReadAt` الموجودة فقط دون تزوير `Delivered/Read` لكل رسالة.

## 1. مقارنة استراتيجيات الترحيل

- **التوصية المبدئية (`Incremental / Compatibility Layer`):** إنشاء البنية الموحدة الجديدة (`Conversation / Message`) بالتوازي أو عبر ترحيل تدريجي مع طبقة توافق تضمن عدم توقف الويب والجوال، وتفعيلها عبر `Feature Flags` لمدرسة واحدة أولاً.

## 2. خريطة ترحيل الكيانات العشرة

| الكيان الحالي (`AS-IS`) | الوجهة المقترحة في النموذج الموحد | الضوابط والحفاظ على البيانات |
| :--- | :--- | :--- |
| `Group` | `Conversation (type=GROUP)` | الحفاظ على `id`، `schoolId`، `name`، `classroomId`، `parentsVisible`، `createdAt` |
| `GroupMember` | `ConversationParticipant` + `MembershipSource` | الحفاظ على `userId`، `canPost`، `isMuted -> isRestricted`، `lastReadAt`، `joinedAt` |
| `GroupPost` + `PostComment` | `Message` (مع `replyToId` للتعليقات أو نمط منشور/رد) | الحفاظ على `id`، `authorId`، `content`، `isPinned`، `createdAt/updatedAt`، تسلسل `seq` زمني |
| `Conversation` + `ConversationParticipant` + `DirectMessage` | `Conversation (type=DIRECT)` + `Participant` + `Message` | الحفاظ على `id`، `archivedAt`، `clearedAt`، `isEdited`، `deletedAt`، `lastReadAt` |
| `Notification` + `DeviceToken` + `TeacherChatSettings` | الإبقاء مع إضافة `schoolId` الإلزامي للاستعلام والتحقق | ملء أي حقول ناقصة دون فقدان التنبيهات السابقة |

## 3. التحقق والتراجع (`Validation & Rollback`)

- **`Data Reconciliation`:** سكربت تحقق يطابق أعداد الصفوف (`COUNT`) والمؤلفين والتواريخ بين الجداول القديمة والجديدة قبل التبديل.
- **`Rollback` (شامل للرسائل الجديدة بعد `Cutover`):** الإبقاء على الجداول القديمة للقراءة فقط مع **كتابة مزدوجة (`Dual-Write`) مؤقتة أو دالة تصدير عكسي (`Reverse Sync`)**؛ لأن التراجع البسيط عبر `Feature Flag` دون ترحيل الرسائل الجديدة التي أُرسلت بعد `Cutover` سيؤدي لاختفائها عن المستخدمين.
