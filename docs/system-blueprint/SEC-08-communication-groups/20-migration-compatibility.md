# 20 — استراتيجية الترحيل والتوافق (`Migration & Compatibility Strategy`)

> **مبادئ نزاهة الترحيل:**
> 1. **لا يكفي تطابق عدد الصفوف وحده لإثبات نجاح الترحيل**؛ يجب التحقق من سلامة المحتوى، المؤلفين، التواريخ، العضويات، الصلاحيات، والعلاقات.
> 2. **لا تُخترع حالات تسليم أو قراءة تاريخية**؛ تُرحّل الرسائل بحالة `Persisted` مع حفظ `lastReadAt` المتاحة فقط.
> 3. **لا تُحوّل العضوية اليدوية تلقائياً إلى مصدر أكاديمي** دون دليل من `SEC-04/05`.
> 4. **لا تُحوّل المجموعة إلى قناة اعتماداً على نسبة `canPost=false` وحدها**؛ بل يُراجع `GroupType` وإعدادات التعليقات وقرار المدرسة.
> 5. **لا يُحوّل `isMuted` إلى `isRestricted` دون التحقق** (في الكود الحالي `groups.service.ts:499` يمنع التعليق، ويجب فحص استخدامه الفعلي قبل الترحيل).
> 6. **لم يُنفذ أي ترحيل في هذه المرحلة.**

## 1. جرد الكيانات الحالية، تصادم المعرفات، والترتيب الحتمي

- **الكيانات الحالية في `schema.prisma`:** `Group` (`L431`), `GroupMember` (`L450`), `GroupPost` (`L465`), `PostComment` (`L485`), `TeacherChatSettings` (`L498`), `Conversation` (`L511`), `ConversationParticipant` (`L523`), `DirectMessage` (`L537`), `Notification` (`L555`), `DeviceToken` (`L576`), و`Bus.groupId` (`L701`).
- **تصادم المعرفات (`ID Collisions`):** عند دمج `Group` + `Conversation` في كيان واحد، أو `GroupPost` + `DirectMessage`، رغم استخدام `cuid()` الذي يقلل احتمال التصادم، يجب فحص تفرد المعرفات مسبقاً في `Pre-Migration Audit` (أو استخدام جدول ربط `legacy_id_map` عند أي تعارض).
- **الترتيب الحتمي للرسائل القديمة (`Deterministic Ordering`):** عند تساوي `createdAt` بين رسالتين قديمتين، يُفرض الترتيب الحتمي عبر `ORDER BY createdAt ASC, id ASC` قبل منح `msgSeq`.

| الكيان الحالي | الوجهة المقترحة | التحويل، الملكية، التواريخ، والصلاحيات | البيانات المفقودة و`Rollback` |
| :--- | :--- | :--- | :--- |
| `Group` + `Bus.groupId` | `Conversation` (`GROUP`/`CHANNEL`) | فحص نوع المجموعة لاختيار `GROUP` أو `CHANNEL`؛ حفظ `id` و`createdAt` و`schoolId` | حفظ سجل الربط؛ التحقق من `Bus.groupId` |
| `GroupMember` | `ConversationParticipant` + `MembershipSource` | تسجيل مصدر `MANUAL` ما لم يثبت القيد الأكاديمي؛ التحقق من `isMuted` قبل تعيين `isRestricted` | حفظ `joinedAt`, `lastReadAt`, `canPost` |
| `GroupPost` + `PostComment` | `Message` (+ `replyToId`) | حفظ `id`, `authorId`, `content`, `isPinned`, `createdAt/updatedAt`، ومنح `msgSeq` حتمياً | معالجة `attachments Json?` الفارغة |
| `Conversation` + `Participant` + `DirectMessage` | نفس الكيانات موحدة | حفظ `id`, `archivedAt`, `clearedAt`, `isEdited`, `deletedAt`, `lastReadAt` | توليد `clientMessageId` أرشيفي للسجلات القديمة |
| `Notification` + `DeviceToken` + `TeacherChatSettings` | الإبقاء مع عزل `schoolId` | إسناد `schoolId` في `Notification` عبر مصدر الحدث أو ربطه بالمحادثة | معالجة الإشعارات القديمة متعددة المدارس |

---

## 2. مراحل الترحيل العشر والمقارنة

- **المراحل:** `1. Pre-Migration Audit` -> `2. Data Backup` -> `3. Dry Run` -> `4. Backfill` -> `5. Validation` (محتوى + مؤلفون + صلاحيات + علاقات، وليس `COUNT` فقط) -> `6. Compatibility Layer` -> `7. Shadow Verification` -> `8. Cutover` -> `9. Post-Cutover Monitoring` -> `10. Legacy Retirement`.
- **المقارنة:** `Phased Migration` (مدرسة تجريبية بـ `Feature Flags`) تتفوق على `Big Bang`؛ و`Parallel Operation` تتطلب حذراً من مخاطر **`Dual Write` و`Data Divergence`** (لا يُعتمد `Dual Write` أو `Reverse Sync` دون التحقق من سلامة البيانات وتوحيد المعاملات).

---

## 3. التراجع (`Rollback`)، مصير الميزات الجديدة، و`Forward Recovery`

- **قبل `Cutover`:** إيقاف `Feature Flag` دون أثر.
- **بعد `Cutover`:** لا تكفي استعادة نسخة احتياطية قديمة لأنها تمحو البيانات الجديدة؛ كما أن خصائص مثل **`Reactions`, `Topics`, `Acknowledgment`, `Attachments`** لا يدعمها النظام القديم (فستُفقد أو تبقى مجمدة في الجداول الجديدة عند التراجع). لذلك، عند تعذر التراجع الكامل بسلامة تامة، يُفضل **`Forward Recovery`** (إصلاح الخلل للأمام عبر تحديث سريع مع إبقاء البيانات الجديدة سليمة).
- **معايير `Go / No-Go`:** نجاح `Dry Run`، مطابقة `100%` للمحتوى والمؤلفين والصلاحيات في `Validation`، وصفر تسريب بين المدارس.
