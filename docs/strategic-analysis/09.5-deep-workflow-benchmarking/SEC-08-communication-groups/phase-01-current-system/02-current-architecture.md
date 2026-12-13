# 02 — البنية المعمارية الحالية لقطاع التواصل والمجموعات (AS-IS)

## 1. نظرة معمارية شاملة

يتوزع قطاع `SEC-08` في المستودع الحالي عبر ثلاث طبقات رئيسية: طبقة الخادم (`NestJS` + `Prisma` + `Socket.IO`)، وطبقة لوحة الإدارة (`React` + `Vite`)، وطبقة تطبيق الجوال (`React Native / Expo`).

```mermaid
flowchart TB
    subgraph Clients["العملاء (Clients)"]
        AW["لوحة الإدارة (Admin Web)\nGroupsPanel + CommunicationPanel"]
        MB["تطبيق الجوال (Mobile App)\nGroupsScreen + ChatScreen + NotificationsScreen"]
    end

    subgraph Realtime["طبقة الاتصال اللحظي"]
        GW["CommunicationGateway\nSocket.IO /ws/communication\n(In-Memory Adapter فقط)"]
    end

    subgraph API["طبقة الـ REST API (NestJS /api)"]
        GC["GroupsController\n/api/groups/*"]
        CC["CommunicationController\n/api/communication/*"]
        GS["GroupsService"]
        CS["CommunicationService"]
        EV["EventEmitter2\n(student.absent فقط)"]
    end

    subgraph DB["قاعدة البيانات (MySQL + Prisma)"]
        GT["Group / GroupMember\nGroupPost / PostComment"]
        CT["Conversation / ConversationParticipant\nDirectMessage / TeacherChatSettings"]
        NT["Notification / DeviceToken"]
    end

    AW -->|HTTP + JWT| GC
    AW -->|HTTP + JWT| CC
    AW <-->|WebSocket + JWT| GW

    MB -->|HTTP + JWT + Polling 8s| GC
    MB -->|HTTP + JWT + Polling 8s| CC
    MB <-->|WebSocket + JWT| GW

    GC --> GS
    CC --> CS
    EV -->|@OnEvent| CS

    GS -->|emitGroupPost / emitGroupComment| GW
    CS -->|emitNewMessage / emitNotification| GW

    GS --> GT
    CS --> CT
    CS --> NT
```

**شرح المخطط:**  
يستقبل الخادم الطلبات عبر مسارين منفصلين: مسار HTTP REST تحت البادئة العالمية `/api` (المُعرّفة في [main.ts](../../../../../apps/api/src/main.ts)) ومسار WebSocket عبر مساحة الاسم `/ws/communication`. تنادي خدمات `GroupsService` و`CommunicationService` بوابة `CommunicationGateway` مباشرة لدفع الأحداث للمتصلين، بينما يعتمد تطبيق الجوال أيضاً على استطلاع دوري (`Polling`) كل 8 ثوانٍ لعدم وجود إشعارات دفع حقيقية (`Push`).

**مثال تشغيلي واقعي:**  
عندما يرسل معلم رسالة لولي أمر من الجوال، يرسل التطبيق طلب `POST /api/communication/conversations/:id/messages`، فيحفظ `CommunicationService` الرسالة وينشئ سجلاً في `Notification`، ثم يستدعي `gateway.emitNewMessage` و`gateway.emitNotification`. إذا كان ولي الأمر فاتحاً للتطبيق، تصله الرسالة لحظياً عبر `Socket.IO`؛ أما إذا كان التطبيق مغلقاً، فلا يصله أي تنبيه على الهاتف.

---

## 2. جرد الملفات والمسؤوليات

| الطبقة | المسار النسبي | المسؤولية الأساسية | الأسطر |
| :--- | :--- | :--- | :---: |
| **Schema** | [schema.prisma](../../../../../apps/api/prisma/schema.prisma) | نماذج المجموعات (`L420-496`) والتواصل والإشعارات (`L498-588`) والحافلة (`L701`) | 896 |
| **Backend Config** | [main.ts](../../../../../apps/api/src/main.ts) | البادئة `/api`، و`ValidationPipe` (`whitelist`, `forbidNonWhitelisted`)، وCORS | 30 |
| **Backend Config** | [app.module.ts](../../../../../apps/api/src/app.module.ts) | تسجيل `EventEmitterModule.forRoot()` وربط وحدات النظام | 21+ |
| **Env** | [.env.example](../../../../../apps/api/.env.example) | متغيرات البيئة (`DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `PORT`) | 4 |
| **Groups API** | [groups.controller.ts](../../../../../apps/api/src/modules/groups/groups.controller.ts) | 18 نقطة نهاية للمجموعات والأعضاء والمنشورات والتعليقات | 298 |
| **Groups Service** | [groups.service.ts](../../../../../apps/api/src/modules/groups/groups.service.ts) | منطق المجموعات، التسكين الأولي عند الإنشاء، حساب غير المقروء، صلاحيات النشر | 615 |
| **Groups DTO** | [groups.dto.ts](../../../../../apps/api/src/modules/groups/dto/groups.dto.ts) | DTOs للإنشاء وإضافة الأعضاء والمنشورات والتعليقات وإعدادات المنشور | 75 |
| **Comm API** | [communication.controller.ts](../../../../../apps/api/src/modules/communication/communication.controller.ts) | 13 نقطة نهاية للمحادثات، جهات الاتصال، إعدادات المعلم، الإشعارات، التوكنات | 185 |
| **Comm Service** | [communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts) | منطق الدردشة 1-on-1، حماية القصر، ساعات العمل، الإشعارات، `@OnEvent('student.absent')` | 483 |
| **Comm Gateway** | [communication.gateway.ts](../../../../../apps/api/src/modules/communication/communication.gateway.ts) | خادم `Socket.IO` (`/ws/communication`) والمصادقة وإعادة التحقق عند البث | 513 |
| **Comm DTO** | [communication.dto.ts](../../../../../apps/api/src/modules/communication/dto/communication.dto.ts) | DTOs لبدء محادثة، إرسال رسالة، إعدادات المعلم، تسجيل توكن الجهاز | 53 |
| **Admin Web** | [GroupsPanel.tsx](../../../../../apps/admin-web/src/components/features/groups/GroupsPanel.tsx) | واجهة إدارة المجموعات، المنشورات، التعليقات، والأعضاء في الويب | — |
| **Admin Web** | [CommunicationPanel.tsx](../../../../../apps/admin-web/src/components/features/modules/CommunicationPanel.tsx) | واجهة المحادثات الفردية وجهات الاتصال في لوحة الإدارة | — |
| **Admin Web WS** | [socket.ts (admin-web)](../../../../../apps/admin-web/src/lib/socket.ts) | عميل `Socket.IO` للوحة الإدارة | — |
| **Mobile App** | [App.tsx](../../../../../apps/app/App.tsx) | حاوية الجوال، التخزين المؤقت للتوكن بالذاكرة، والاستطلاع كل `8000ms` | — |
| **Mobile App** | [GroupsScreen.tsx](../../../../../apps/app/src/screens/GroupsScreen.tsx) | شاشة المجموعات والمنشورات والتعليقات في الجوال | — |
| **Mobile App** | [ChatScreen.tsx](../../../../../apps/app/src/screens/ChatScreen.tsx) | شاشة المحادثات الفردية في الجوال | — |
| **Mobile App** | [NotificationsScreen.tsx](../../../../../apps/app/src/screens/NotificationsScreen.tsx) | شاشة عرض الإشعارات وتحديدها كمقروءة | — |
| **Mobile WS** | [socket.ts (app)](../../../../../apps/app/src/socket.ts) | عميل `Socket.IO` لتطبيق الجوال | — |

---

## 3. نموذج البيانات الحالي في قاعدة البيانات (`Prisma Schema`)

### 3.1 كيانات المجموعات (`L420-496`)

| الكيان / الـ Enum | الحقول الرئيسية | العلاقات والقيود المثبتة |
| :--- | :--- | :--- |
| `GroupType` | `CLASS`, `SUBJECT`, `ACTIVITY`, `BUS` | تعداد ثابت يحدد نوع المجموعة |
| `Group` | `id`, `schoolId`, `name`, `description`, `type`, `classroomId?`, `parentsVisible (true)`, `createdAt` | فهرس `@@index([schoolId])`؛ علاقة اختيارية مع `Bus` عبر `Bus.groupId` (`L701`)؛ `onDelete: SetNull` مع `Classroom` و`Bus`، و`onDelete: Cascade` مع الأعضاء والمنشورات |
| `GroupMember` | `id`, `groupId`, `userId`, `canPost (false)`, `isMuted (false)`, `lastReadAt?`, `joinedAt` | قيد فريد `@@unique([groupId, userId])`؛ حذف تتابعي `onDelete: Cascade` مع المجموعة والمستخدم |
| `GroupPost` | `id`, `schoolId`, `groupId`, `authorId`, `content`, `attachments (Json?)`, `allowComments (true)`, `isPinned (false)` | فهرس `@@index([schoolId, groupId])`؛ `onDelete: Cascade` مع المجموعة والتعليقات |
| `PostComment` | `id`, `postId`, `authorId`, `content` | فهرس `@@index([postId])`؛ `onDelete: Cascade` مع المنشور والمستخدم |

### 3.2 كيانات المحادثات والإشعارات (`L498-588`)

| الكيان | الحقول الرئيسية | العلاقات والقيود المثبتة |
| :--- | :--- | :--- |
| `TeacherChatSettings` | `id`, `schoolId`, `teacherUserId`, `workDaysJson`, `workStartTime`, `workEndTime`, `outsideWorkHoursReply?` | قيد فريد `@@unique([schoolId, teacherUserId])` |
| `Conversation` | `id`, `schoolId`, `lastMessageAt?` | فهرس `@@index([schoolId, lastMessageAt])` |
| `ConversationParticipant` | `id`, `conversationId`, `userId`, `lastReadAt?`, `archivedAt?`, `clearedAt?` | قيد فريد `@@unique([conversationId, userId])`؛ `onDelete: Cascade` |
| `DirectMessage` | `id`, `conversationId`, `senderUserId`, `content`, `attachments (Json?)`, `isEdited (false)`, `deletedAt?` | فهرس `@@index([conversationId, createdAt])`؛ `onDelete: Cascade` |
| `Notification` | `id`, `schoolId`, `userId`, `title`, `body`, `type`, `isRead (false)` | فهرس `@@index([userId, isRead, createdAt])` |
| `DeviceToken` | `id`, `userId`, `token (@unique)`, `platform` | فهرس `@@index([userId])` |

---

## 4. خريطة نقاط النهاية (`REST API Endpoints`)

### 4.1 وحدة المجموعات (`/api/groups`) — [groups.controller.ts](../../../../../apps/api/src/modules/groups/groups.controller.ts)

تخضع الوحدة بالكامل للحراس `@UseGuards(JwtAuthGuard, ModuleAccessGuard, RolesGuard)` و`@RequireModule(ModuleKey.GROUPS)`.

| الطريقة | المسار | الأدوار المسموحة (`@Roles`) | التحقق (`DTO`) |
| :--- | :--- | :--- | :--- |
| `GET` | `/groups` | جميع أدوار المدرسة الستة (عدا `ACCOUNTANT`) | Query `studentProfileId?` |
| `POST` | `/groups` | `SCHOOL_ADMIN, VICE_PRINCIPAL, SUPERVISOR, TEACHER` | `CreateGroupDto` |
| `PATCH` | `/groups/:groupId` | `SCHOOL_ADMIN, VICE_PRINCIPAL, SUPERVISOR` | **مضمن `{ name?, description? }` (`GAP-027`)** |
| `DELETE` | `/groups/:groupId` | `SCHOOL_ADMIN, VICE_PRINCIPAL` | — |
| `POST` | `/groups/:groupId/members` | `SCHOOL_ADMIN, VICE_PRINCIPAL, SUPERVISOR, TEACHER` | `AddGroupMembersDto` |
| `GET` | `/groups/:groupId/members` | الأدوار الستة | — |
| `PATCH` | `/groups/:groupId/members/:userId` | `SCHOOL_ADMIN, VICE_PRINCIPAL, SUPERVISOR` | **مضمن `{ canPost: boolean }` (`GAP-027`)** |
| `DELETE` | `/groups/:groupId/members/:userId` | `SCHOOL_ADMIN, VICE_PRINCIPAL, SUPERVISOR` | — |
| `POST` | `/groups/:groupId/read` | الأدوار الستة | — |
| `GET` | `/groups/:groupId/posts` | الأدوار الستة | — |
| `POST` | `/groups/:groupId/posts` | `SCHOOL_ADMIN, VICE_PRINCIPAL, SUPERVISOR, TEACHER` | `CreateGroupPostDto` |
| `PATCH` | `/groups/posts/:postId/settings` | الأدوار الستة (التحقق بالخدمة) | `UpdatePostSettingsDto` |
| `PATCH` | `/groups/posts/:postId` | الأدوار الستة (التحقق بالخدمة) | **مضمن `{ content: string }` (`GAP-027`)** |
| `DELETE` | `/groups/posts/:postId` | الأدوار الستة (التحقق بالخدمة) | — |
| `GET` | `/groups/posts/:postId/comments` | الأدوار الستة | — |
| `POST` | `/groups/posts/:postId/comments` | الأدوار الستة | `CreatePostCommentDto` |
| `PATCH` | `/groups/comments/:commentId` | الأدوار الستة (التحقق بالخدمة) | `CreatePostCommentDto` |
| `DELETE` | `/groups/comments/:commentId` | الأدوار الستة (التحقق بالخدمة) | — |

### 4.2 وحدة التواصل (`/api/communication`) — [communication.controller.ts](../../../../../apps/api/src/modules/communication/communication.controller.ts)

تخضع الوحدة للحراس `@UseGuards(JwtAuthGuard, ModuleAccessGuard, RolesGuard)` و`@RequireModule(ModuleKey.COMMUNICATION)`.

| الطريقة | المسار | الأدوار المسموحة (`@Roles`) | التحقق (`DTO`) |
| :--- | :--- | :--- | :--- |
| `GET` | `/communication/contacts` | الأدوار الستة | — |
| `GET` | `/communication/conversations` | الأدوار الستة | — |
| `POST` | `/communication/conversations` | الأدوار الستة | `StartConversationDto` |
| `GET` | `/communication/conversations/:id/messages` | الأدوار الستة | — |
| `POST` | `/communication/conversations/:id/messages` | الأدوار الستة | `SendMessageDto` |
| `PATCH` | `/communication/messages/:messageId` | الأدوار الستة (المؤلف فقط في الخدمة) | **مضمن `{ content: string }` (`GAP-027`)** |
| `DELETE` | `/communication/messages/:messageId` | الأدوار الستة (المؤلف فقط في الخدمة) | — |
| `DELETE` | `/communication/conversations/:conversationId` | الأدوار الستة (مشارك في الخدمة) | — |
| `GET` | `/communication/teacher-settings` | `TEACHER` فقط | — |
| `PUT` | `/communication/teacher-settings` | `TEACHER` فقط | `UpdateTeacherChatSettingsDto` |
| `GET` | `/communication/notifications` | الأدوار الستة | — |
| `PATCH` | `/communication/notifications/:id/read` | الأدوار الستة | — |
| `POST` | `/communication/device-tokens` | الأدوار الستة | `RegisterDeviceTokenDto` |
