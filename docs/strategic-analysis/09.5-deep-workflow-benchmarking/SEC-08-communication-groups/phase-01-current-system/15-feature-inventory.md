# 15 — الجرد الشامل لوظائف قطاع التواصل والمجموعات (AS-IS)

> **معيار الحالات المستخدمة في الجدول:** `Implemented` | `Partial` | `Missing` | `Unverified` | `Not Applicable`

| Feature ID | Feature | Backend | Admin Web | Mobile | Tests | Evidence | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- | :---: |
| `SEC08-F01` | إنشاء وإدارة المجموعات (`CLASS/SUBJECT/ACTIVITY/BUS`) | موجود | جزئي (إنشاء فقط) | عرض فقط | غير موجود | [groups.service.ts](../../../../../apps/api/src/modules/groups/groups.service.ts#L19-L83), `GroupsPanel.tsx` | `Partial` |
| `SEC08-F02` | التسكين التلقائي لطلاب الفصل عند إنشاء المجموعة | موجود (إنشاء فقط) | موجود | غير منطبق | غير موجود | [groups.service.ts](../../../../../apps/api/src/modules/groups/groups.service.ts#L60-L76) | `Partial` |
| `SEC08-F03` | مزامنة العضويات التلقائية عند نقل/تسجيل/تخرج/ترحيل | غير موجود | غير موجود | غير موجود | غير موجود | غياب الأحداث والربط في `GroupsService` | `Missing` |
| `SEC08-F04` | إدارة الأعضاء (`إضافة / إزالة / canPost`) | موجود | جزئي (إضافة فقط) | غير موجود | غير موجود | [groups.controller.ts](../../../../../apps/api/src/modules/groups/groups.controller.ts#L78-L139) | `Partial` |
| `SEC08-F05` | كتم عضو داخل المجموعة (`isMuted`) | جزئي (فحص فقط) | غير موجود | غير موجود | غير موجود | `schema.prisma:455`, `groups.service.ts:499` | `Partial` |
| `SEC08-F06` | أرشفة المجموعات وصورة المجموعة | غير موجود | غير موجود | غير موجود | غير موجود | `schema.prisma:431-449` | `Missing` |
| `SEC08-F07` | منشورات المجموعات وتثبيتها وقفل التعليقات | موجود | موجود | موجود | غير موجود | [groups.service.ts](../../../../../apps/api/src/modules/groups/groups.service.ts#L229-L307) | `Implemented` |
| `SEC08-F08` | التعليقات على منشورات المجموعات | موجود | موجود | موجود | غير موجود | [groups.service.ts](../../../../../apps/api/src/modules/groups/groups.service.ts#L451-L558) | `Implemented` |
| `SEC08-F09` | حساب وقراءة غير المقروء في المجموعات (`lastReadAt`) | موجود (`N+1`) | جزئي (لا يستدعي `read`) | موجود | غير موجود | `groups.service.ts:193-227`, `GroupsPanel.tsx` | `Partial` |
| `SEC08-F10` | المحادثات الفردية (1-on-1 DMs) ودليل جهات الاتصال | موجود | موجود | موجود | غير موجود | [communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts#L41-L162) | `Implemented` |
| `SEC08-F11` | حماية القُصّر (منع DM بين طالب وطالب / ولي أمر) | موجود | مطبق عبر API | مطبق عبر API | غير موجود | [communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts#L118-L122) | `Implemented` |
| `SEC08-F12` | تعديل وحذف الرسائل الفردية (`Soft Delete`) | موجود | موجود | موجود | غير موجود | [communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts#L202-L263) | `Implemented` |
| `SEC08-F13` | الرد بالاقتباس والإشارات (`Reply / Mentions`) | غير موجود (نص مدمج) | جزئي (نصي) | جزئي (نصي) | غير موجود | `ChatScreen.tsx`, `CommunicationPanel.tsx` | `Partial` |
| `SEC08-F14` | المرفقات والوسائط (صور / ملفات / صوت / فيديو) | سقالة DB فقط | غير موجود | غير موجود | غير موجود | `schema.prisma:466,542`, DTOs بدون مرفقات | `Missing` |
| `SEC08-F15` | حالات الرسالة (`Pending / Delivered / Read`) و`Typing` | غير موجود | غير موجود | غير موجود | غير موجود | — | `Missing` |
| `SEC08-F16` | البث اللحظي (`Socket.IO`) وإعادة التحقق الأمني | موجود (بدون Redis) | موجود | موجود | جزئي (E2E) | [communication.gateway.ts](../../../../../apps/api/src/modules/communication/communication.gateway.ts), `phase2-dynamic-fields.spec.ts` | `Partial` |
| `SEC08-F17` | إعدادات ساعات عمل المعلم (`TeacherChatSettings`) | موجود | غير موجود (تنبيه فقط) | غير موجود (تنبيه فقط) | غير موجود | `communication.service.ts:361-401` (`GAP-026`) | `Partial` |
| `SEC08-F18` | إشعارات داخل التطبيق (`MESSAGE / ABSENCE / PLEDGE_DUE`) | موجود | جزئي | موجود (بدون `Read All`) | جزئي (E2E) | `communication.service.ts`, `finance.service.ts` | `Partial` |
| `SEC08-F19` | إشعارات الدفع الحقيقية (`Push: Expo / FCM / APNs`) | جدول `DeviceToken` فقط | غير منطبق | غير موجود | غير موجود | `schema.prisma:576-588` (`GAP-025`) | `Missing` |
| `SEC08-F20` | إشعارات أحداث الحافلة (`bus.trip_event`) | مصدر بدون مستمع | غير موجود | غير موجود | غير موجود | `transport.service.ts:206` (`GAP-031`) | `Missing` |
| `SEC08-F21` | العمل دون اتصال (`Offline Queue / Cache`) | غير منطبق | غير موجود | غير موجود | غير موجود | `App.tsx` (Polling 8s, Token بالذاكرة) | `Missing` |
| `SEC08-F22` | قنوات البث الوزارية ومجموعات المعلمين/الإدارة | غير موجود | غير موجود | غير موجود | غير موجود | `GroupType` (4 أنواع فقط) | `Missing` |
| `SEC08-F23` | منصة البوتات (`Bots & Bot Platform`) | غير موجود | غير موجود | غير موجود | غير موجود | مستبعد بقرار نطاق المنتج | `Not Applicable` |
