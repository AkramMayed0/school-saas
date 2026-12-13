# 20 — حزمة التأسيس لقطاع التواصل (`SEC-08 Foundation Blueprint`)

> **الأولوية القصوى:** تحدد هذه الوثيقة الحد الأدنى اللازم لبدء تطوير قطاع التواصل والمجموعات (`SEC-08`) فوراً دون انتظار اكتمال `SEC-11`، مع **الحفاظ التام على جميع بوابات الأمان `R0`** وعدم بدء التنفيذ البرمجي الآن.

---

## 1. مراحل التأسيس (`F0` – `F3`) وبوابات الأمان على مستوى الميزة (`Feature-level Security Gates`)

> **قاعدة أمنية صارمة:** **لا يُعد `F2` أول موعد لمعالجة الثغرات الأمنية**؛ بل تُفرض كل بوابة أمنية بمجرد تشغيل الوظيفة المعتمدة عليها، مع إغلاق واختبار جميع بوابات `R0` قبل `Pilot A`.

| البوابة | الشرط الزمني على مستوى الميزة (`Feature-level Gate`) |
| :--- | :--- |
| **`GAP-004`** | **قبل** تطوير النواة المعتمدة على الصلاحيات (`F0`) |
| **`GAP-006`** | **قبل** أي عملية تحتاج تدقيقاً (`F0`) |
| **`GAP-007`** | **قبل** استخدام المصادقة والجلسات في الوظائف الجديدة |
| **`GAP-027`** | **أثناء** بناء `APIs` وقبل تشغيلها |
| **`GAP-058`** | اختبارات مستمرة عبر **جميع المراحل** |
| **`GAP-059`** | **قبل** تشغيل الإشعارات |
| **`GAP-060`** | **قبل** تشغيل إدارة المجموعات والعضويات |
| **`GAP-061`** | **قبل** تشغيل المحادثات الخاصة |

| المرحلة | النطاق المطلوب | الملاحظات |
| :--- | :--- | :--- |
| **`F0` — قبل التطوير الأساسي لـ `SEC-08`** | عقد `SEC-08 Manifest`، `Deny-by-default`، `GAP-004/006`، `Typed Config`، و`Resolver (Fail-closed)` باتساق فوري | **شرط بدء النواة** |
| **`F1` — بالتوازي مع تطوير `SEC-08`** | `UserPreference`، عقود الأحداث الاختيارية مع `SEC-04/05` (`GAP-050`)، وتحديث `SchoolModule` | لا يعطّل تطوير النواة |
| **`F2` — قبل الإطلاق التجريبي (`Pilot A`)** | التحقق النهائي من إغلاق واختبار جميع بوابات `R0` الثمانية، `Foundation UX`، اتساق Cache متعدد الخوادم، واختبارات العزل | **إلزامي قبل `Pilot A`** |
| **`F3` — مؤجل لما بعد الإطلاق الأول** | `Full Form Builder`، `Generic Workflow Customization`، `Advanced Report Customization`، `Ministry Governance Engine`، `Runtime Plugins` | خارج نطاق التأسيس |

> **تعارضات مرصودة مع خارطة تنفيذ `SEC-08` *(تُسجل دون تعديل خارطة القطاع الآخر تلقائياً)*:** ضرورة مواءمة أي إشارة في خارطة `SEC-08` إلى الاكتفاء بـ `TTL` في إبطال الصلاحيات لتشمل التحقق من `AuthorizationVersion`، وتضمين `Organization Context` في العقود.

---

## 2. تغطية معرفات `CFG-08` الـ `34` بالكامل (`Configuration Coverage`)

> **تنبيه حوكمة:** تسجيل تعريف إعداد مستقبلي في السجل لا يعني تنفيذ وظيفته الآن؛ ولا تُعد السياسات المعلقة (مثل `CFG-08-005` منع تواصل الطلاب) قرارات `Accepted`، كما **لا تجعل التحسينات الاختيارية (`CFG-08-016B Chat Folders`, `016C UI Theme`) عائقاً أمام `Pilot A`**.

| المعرف | `Configuration Key` | المالك | المرحلة والأولوية | `Allowed Scopes` | `Governance` | `Enforcement Point` | `Required UI` | الأثر الأمني | الاعتماديات | معيار القبول |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| `CFG-08-001` | `sec08.groups.enabledTypes` | `SEC-08` | `F0/F2` (`R0`) | `Platform, School` | `Bounded` | `GroupsService` | شاشة التفعيل | متوسط | `SEC-11` | `AC-11-16` |
| `CFG-08-002` | `sec08.subjects.topicModel` | `SEC-08` | `F1/F2` (`R0/P1`) | `School` | `Default` | `Topics/Groups` | إعداد المجموعات | منخفض | `SEC-04` (اختياري) | `AC-11-10` |
| `CFG-08-003A` | `sec08.autoGroup.classroom` | `SEC-08` | `F1` (`R0`) | `School` | `Default` | `SyncWorker` | إعداد المجموعات | منخفض | `SEC-04` (اختياري) | `AC-11-37` |
| `CFG-08-003B` | `sec08.autoGroup.bus` | `SEC-08` | `F3` *(مؤجل)* | `School` | `Default` | `SyncWorker` | مؤجل | منخفض | `SEC-10` (اختياري) | `AC-11-37` |
| `CFG-08-004` | `sec08.membership.syncPolicy` | `SEC-08` | `F0` (`R0`) | `Platform` | `Locked` (للسلامة) | `MembershipGuard` | **بلا واجهة** | **عالٍ** (`GAP-050`) | `SEC-04/05` (اختياري) | `AC-11-36/37` |
| `CFG-08-005` | `sec08.dm.restrictStudentToStudent` | `SEC-08` | `F0` (`R0` — *قيد المراجعة*) | `Platform, School` | `Locked/Bounded` | `ChatGuard/Service` | سياسات الأمان | **عالٍ** | `SEC-02` | `AC-11-14` |
| `CFG-08-006` | `sec08.dm.restrictTeacherToAssigned` | `SEC-08` | `F0` (`R0` — *قيد المراجعة*) | `Platform, School` | `Default/Bounded` | `ChatGuard` (`GAP-061`) | سياسات الأمان | **عالٍ** | `SEC-04` (اختياري) | `AC-11-14` |
| `CFG-08-007A` | `sec08.topics.enabled` | `SEC-08` | `F3` *(مؤجل `P1`)* | `School` | `Default` | `TopicsModule` | مؤجل | منخفض | `CFG-08-002` | `AC-11-16` |
| `CFG-08-007B` | `sec08.channels.discussions` | `SEC-08` | `F3` *(مؤجل `P1`)* | `School` | `Default` | `ChannelsService` | مؤجل | منخفض | `CFG-08-007A` | `AC-11-16` |
| `CFG-08-008A` | `sec08.channels.institutionalEnabled` | `SEC-08/03` | `F3` *(مؤجل `UNK-39`)* | `Platform, Ministry` | `Locked` | `ChannelGuard` | مؤجل | **عالٍ** | `SEC-03` | `AC-11-31` |
| `CFG-08-008B` | `sec08.announcements.officialAck` | `SEC-08/03` | `F3` *(مؤجل `UNK-40`)* | `School, Ministry` | `Default` | `AckService` (`Snapshot`) | مؤجل | متوسط | `CFG-08-008A` | `AC-11-14` |
| `CFG-08-009A` | `sec08.parents.classroomGroup` | `SEC-08` | `F0/F2` | `School` | `Default` | `GroupMembership` | إعداد المجموعات | متوسط | `SEC-05` | `AC-11-10` |
| `CFG-08-009B` | `sec08.parents.readWriteMode` | `SEC-08` | `F0/F2` | `School, Group` | `Bounded` | `MessageGuard` | صلاحيات المراسلة | متوسط | `CFG-08-009A` | `AC-11-10` |
| `CFG-08-010A` | `sec08.teacher.workingHours` | `SEC-08` | `F1/F2` | `School, User` | `Local/Bounded` | `ChatPolicyService` | ساعات المعلم | منخفض | `GAP-026` | `AC-11-10` |
| `CFG-08-010B` | `sec08.user.quietHours` | `SEC-11/08` | `F1` | `User` | `Local` | `NotificationWorker` | تفضيلات المستخدم | منخفض | `FR-11-17` | `AC-11-17` |
| `CFG-08-010C` | `sec08.teacher.afterHoursPolicy` | `SEC-08` | `F1/F2` | `School` | `Default` | `MessageService` | ساعات المعلم | منخفض | `CFG-08-010A` | `AC-11-10` |
| `CFG-08-011A` | `sec08.media.allowedTypes` | `SEC-11/01` | `F0/F2` | `Platform, School` | `Bounded` | `UploadValidator` | حدود المرفقات | **عالٍ** (`GAP-051`) | `SEC-01` | `AC-11-10` |
| `CFG-08-011B` | `sec08.media.maxFileSizeMb` | `SEC-11/01` | `F0/F2` | `Platform, School` | `Bounded` | `UploadValidator` | حدود المرفقات | متوسط (`UNK-36`) | `SEC-01` | `AC-11-10` |
| `CFG-08-011C` | `sec08.storage.schoolQuotaGb` | `SEC-01/11` | `F2` | `Platform` | `Locked` | `StorageQuotaGuard` | حدود المرفقات | متوسط | `SEC-01` | `AC-11-10` |
| `CFG-08-012` | `sec08.notifications.lockScreenPrivacy` | `SEC-08/11` | `F2` | `Platform, School` | `Default/Locked` | `PushPayloadBuilder` | الخصوصية | **عالٍ** | `SEC-02` | `AC-11-14` |
| `CFG-08-013A` | `sec08.moderation.voluntaryReport` | `SEC-08` | `F0/F2` | `Platform` | `Locked` | `ReportController` | سياسات الأمان | **عالٍ** (`GAP-057A`) | `SEC-02` | `AC-11-14` |
| `CFG-08-013B` | `sec08.audit.communicationLogging` | `SEC-02/11` | `F0` | `Platform` | `Locked` | `AuditInterceptor` | سجل التغييرات | **عالٍ** (`GAP-006`) | `SEC-02` | `AC-11-26` |
| `CFG-08-013C` | `sec08.groups.slowModeSeconds` | `SEC-08` | `F3` *(مؤجل `P1`)* | `School, Group` | `Bounded` | `RateLimiter` | مؤجل | منخفض | `SEC-08` | `AC-11-10` |
| `CFG-08-014A` | `sec08.groups.annualArchive` | `SEC-08/04` | `F2/F3` | `School` | `Default` | `RolloverJob` | إعداد المجموعات | متوسط (`GAP-057B`) | `SEC-04` | `AC-11-04` |
| `CFG-08-014B` | `sec08.retention.days` | `SEC-11` | `F2` | `Platform, School` | `Bounded` | `RetentionJob` | الخصوصية (`UNK-36`) | **عالٍ** | `SEC-01/02` | `AC-11-39` |
| `CFG-08-015` | `sec08.groups.newMemberHistory` | `SEC-08` | `F0/F2` | `School, Group` | `Default` | `MessageQueryService` | إعداد المجموعات | **عالٍ** | `SEC-02` | `AC-11-10` |
| `CFG-08-016A` | `sec08.user.muteConversation` | `SEC-08` | `F1` | `User` | `Local` | `NotificationFilter` | تفضيلات المستخدم | منخفض | `FR-11-17` | `AC-11-17` |
| `CFG-08-016B` | `sec08.user.chatFolders` | `SEC-08` | `F3` *(اختياري — لا يعطل `Pilot A`)* | `User` | `Local` | `ConversationUI` | مؤجل / اختياري | منخفض | `FR-11-17` | `AC-11-17` |
| `CFG-08-016C` | `sec08.user.uiTheme` | `SEC-11` | `F1/F3` *(اختياري — لا يعطل `Pilot A`)* | `User` | `Local` | `Web/Mobile UI` | تفضيلات المستخدم | منخفض | `FR-11-17` | `AC-11-28` |
| `CFG-08-017` | `sec08.groups.allowComments` | `SEC-08` | `F0/F2` | `School, Group` | `Default` | `MessageGuard` | إعداد المجموعات | متوسط | `SEC-08` | `AC-11-10` |
| `CFG-08-018` | `sec08.messages.reactionsEnabled` | `SEC-08` | `F3` *(مؤجل `P1`)* | `School` | `Default` | `ReactionsService` | مؤجل | منخفض | `SEC-08` | `AC-11-16` |
| `CFG-08-019` | `sec08.groups.defaultPostPermission` | `SEC-08` | `F0/F2` | `School, Group` | `Default` | `GroupPostGuard` | صلاحيات المراسلة | **عالٍ** | `SEC-02` | `AC-11-02` |
| `CFG-08-020` | `sec08.groups.manualMembersManage` | `SEC-08` | `F0/F2` | `School` | `Bounded` | `GroupMemberGuard` | صلاحيات المراسلة | **عالٍ** (`GAP-060`) | `SEC-02` | `AC-11-15` |
| `CFG-08-021` | `sec08.dm.nonMinorCommunication` | `SEC-08` | `F0/F2` | `Platform, School` | `Default/Bounded` | `ChatGuard` | سياسات الأمان | **عالٍ** | `SEC-02` | `AC-11-14` |

- **الإعدادات المؤجلة صراحة وأسبابها:** `CFG-08-003B` (اعتمادية النقل `SEC-10`)، `CFG-08-007A/B` و`013C` و`018` (تحسينات `P1` غير حرجة لـ `Pilot A`)، و`CFG-08-008A/B` (معلقة على التحقق من نطاق الوزارة `UNK-39/40`).

---

## 3. استقلال التواصل (`Communication Independence` — 5 سيناريوهات وفصل العضوية)

- **فصل مستويات العضوية الخمسة (لضمان عدم تعارض `CFG-08-004` مع استقلال التواصل):**
  1. **`Membership Integrity`** *(إلزامية دائماً)*: منع تكرار العضوية أو بقاء عضو غير موجود.
  2. **`Membership Authorization`** *(إلزامية دائماً)*: التحقق من صلاحية الانضمام والوصول.
  3. **`Manual Membership Management`**: إدارة يدوية للمجموعات عندما يكون التكامل الأكاديمي غائباً/معطلاً.
  4. **`Academic Automatic Membership Synchronization`** *(اختيارية)*: مزامنة تلقائية مع `SEC-04/05`.
  5. **`External Membership Synchronization`** *(مستقبلية)*: استيراد عضويات من أنظمة خارجية.
- **عند غياب أو تعطل التكامل الأكاديمي:** لا تُمنح صلاحيات واسعة تلقائياً للمستخدمين، وتبقى المجموعات والعضويات الحالية محفوظة ومُدارة وفق `Membership Integrity` والإدارة اليدوية حتى عودة المزامنة.

| السيناريو | الحد الأدنى المطلوب لتشغيل التواصل | الإطلاق المدرسي vs المؤسسي المستقبلي |
| :--- | :--- | :--- |
| **1. مدرسة تستخدم ERP كاملاً** | `SEC-01/02/11(F0)` + تكامل اختياري مع `SEC-04/05` لمجموعات الفصول | **نطاق `Pilot A` الحالي** |
| **2. مدرسة تستخدم التواصل فقط** | `SEC-01` (كيان المدرسة) + `SEC-02` (المستخدمون/الأدوار) + `SEC-11(F0)` + إنشاء مجموعات يدوي/استيراد عضوية | مدعوم بدون `SEC-04/09` |
| **3. مدرسة تستخدم ERP خارجياً** | مثل (2) + واجهة/استيراد مزامنة عضويات عبر عقد قياسي | *قدرة مستقبلية* (لا تشترط لـ `Pilot A`) |
| **4. وزارة تستخدم التواصل المؤسسي فقط** | `Organization Context` + `Institutional Entitlement(SEC-08)` + قنوات مؤسسية | *قدرة مستقبلية (`UNK-39/41`)* |
| **5. وزارة تستخدم التواصل وقطاعات مختارة** | استحقاق مستقل لكل قطاع مختار + `Deny-by-default` على بقية القطاعات | *قدرة مستقبلية (`AC-11-31..35`)* |

---

## 4. جدول تسليم الفريق (`Team Handoff Table`)

| المخرج (`Foundation Deliverable`) | المالك | الاعتماديات | يعطّل بدء `SEC-08`؟ | متوازٍ؟ | قبل `Pilot`؟ | تعريف الإنجاز (`Definition of Done`) |
| :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| **1. عقد `SEC-08 Manifest` + `Deny-by-default`** | `SEC-11/02` | `SEC-02` | **نعم (`F0`)** | لا | نعم | فحص `CI` ناجح + `0` منح تلقائي للصلاحيات الجديدة |
| **2. إغلاق `GAP-004` و`GAP-006` (`@RequirePermission` + `Audit`)** | `SEC-02` | — | **نعم (`F0`)** | لا | نعم | تغطية المسارات + `AuditLog Redaction` مختبر |
| **3. `Typed Config` لـ `CFG-08-*` + `Resolver (Fail-closed)`** | `SEC-11` | `SEC-01` | **نعم (`F0`)** | لا | نعم | اختبارات `false/0` + رفض فشل الأمان + `AuthorizationVersion` |
| **4. `UserPreference` (`CFG-08-010B, 016A/B/C`)** | `SEC-11` | `SEC-02` | لا | **نعم (`F1`)** | نعم | حفظ فوري معزول للمستخدم دون دورة نشر |
| **5. عقود أحداث `SEC-04/05` الاختيارية (`GAP-050`)** | `SEC-04/05` | `SEC-11` | لا | **نعم (`F1`)** | نعم | مزامنة `Idempotent` + استمرار التواصل عند غيابها |
| **6. `SEC-08 Foundation UX` (`8` شاشات) + بوابات `R0`** | `SEC-11/08` | `F0` | لا | جزئياً | **نعم (`F2`)** | اجتياز جميع بوابات `GAP-007/027/058/059/060/061` |
