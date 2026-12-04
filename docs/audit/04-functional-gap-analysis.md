# 04 — Functional Gap Analysis

This document evaluates missing validations, incomplete cross-module links, dead schema fields, broken API-to-UI contracts, and unhandled operational edge cases across the interconnected system.

---

## 1. Cross-Module Integration & Dead-End Flows

| Gap ID | Integration Path | Current Behavior | Expected Behavior | Evidence | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **GAP-01** | **Transport → Notifications** | `TransportService.recordTripEvent` emits `bus.trip_event` via `EventEmitter2`, but **zero listeners exist** anywhere in the codebase. Parents never receive boarding/drop-off notifications. | `CommunicationService` (or a dedicated notification dispatcher) should listen for `bus.trip_event` and create `Notification` rows + push alerts for linked parents. | `apps/api/src/modules/transport/transport.service.ts#L149-L156`; grep across `apps/api/src` finds only `student.absent` in `communication.service.ts#L363`. | **P0 (Critical)** |
| **GAP-02** | **Device Tokens → Push Notifications** | `POST /communication/device-tokens` stores `DeviceToken` (`ANDROID`, `IOS`, `WEB`), yet no service queries `DeviceToken` or sends via Expo Push / FCM / APNs. Furthermore, the mobile app never calls `/device-tokens`. | Register Expo/FCM tokens on mobile login and dispatch push notifications when `Notification` records are created (messages, absences, bus events, urgent announcements). | `apps/api/prisma/schema.prisma#L475-L483`; `apps/api/src/modules/communication/communication.service.ts#L351-L357`; `apps/app/` never references `device-tokens`. | **P1 (Essential)** |
| **GAP-03** | **Module Gating vs. Core Notifications** | `GET /communication/notifications`, `PATCH /communication/notifications/:id/read`, and `POST /communication/device-tokens` live under `CommunicationController`, which requires `@RequireModule(ModuleKey.COMMUNICATION)`. | Notifications are platform infrastructure needed when `ATTENDANCE`, `TRANSPORT`, `HOMEWORK`, or `FINANCE` are active even if `COMMUNICATION` chat is disabled. | `apps/api/src/modules/communication/communication.controller.ts#L28-L38, L163-L179`. | **P1 (Essential)** |
| **GAP-04** | **Bus ↔ Bus Channel (`Group.bus`)** | `Bus.groupId` exists (`schema.prisma:596`) with a 1-to-1 relation to `Group` (`GroupType.BUS`), yet `TransportService` never creates or syncs a bus group when buses or riders are added/removed. | Optionally auto-create a `BUS` channel per bus and keep rider + parent + bus supervisor membership synced. | `apps/api/prisma/schema.prisma#L589-L600`; `apps/api/src/modules/transport/transport.service.ts#L44-L122`. | **P2 (Improvement)** |
| **GAP-05** | **Academic Rollover ↔ Groups & Supervisor Scopes** | `rolloverAcademicYear` copies classrooms to new IDs and moves active students into those new classrooms, while `Group.classroomId` and `SupervisorScope.classroomId` remain attached to old-year classrooms. | New year classrooms should optionally clone class groups (auto-enrolling promoted/repeated students) and update/copy classroom-level `SupervisorScope` entries. | `apps/api/src/core/school-admin/school-admin.service.ts#L343-L487`. | **P1 (Essential)** |
| **GAP-06** | **Timetable ↔ Teacher Scoping** | `TimetablePanel` saves only `teacherName` string (omitting `teacherUserId`). `SchoolAdminService.getScopedClassroomIds` matches teachers via `teacherName: membership.user.fullName`. | Save `teacherUserId` on `TimetableSlot` and resolve teacher scoping by `teacherUserId` (with fallback), preventing broken permissions when a teacher's name is edited or typed differently. | `apps/admin-web/src/components/features/timetable/TimetablePanel.tsx#L232-L248`; `apps/api/src/core/school-admin/school-admin.service.ts#L83-L86`. | **P1 (Essential)** |
| **GAP-07** | **Mobile Chat Contact ID Contract Mismatch** | `CommunicationService.listContacts` returns `{ userId, fullName, username, roles }`, whereas mobile `ChatScreen.tsx` expects `ContactItem.id` and sends `targetUserId: contact.id` (`undefined`). Starting new chats on mobile always fails. | Align `ContactItem` in `ChatScreen.tsx` to use `userId` (or return `id` alias consistently). | `apps/api/src/modules/communication/communication.service.ts#L37-L42`; `apps/app/src/screens/ChatScreen.tsx#L65-L69, L223, L526`. | **P0 (Critical)** |
| **GAP-08** | **Mobile Auto-Reply Field Name Mismatch** | `CommunicationService.sendMessage` returns `{ message, outsideWorkHoursReply }`. Mobile `ChatScreen.tsx` checks `res.outsideWorkingHours` and `res.autoReply`, so teachers' out-of-hours notices never show in the mobile app. | Read `res.outsideWorkHoursReply` in `ChatScreen.tsx` (matching `CommunicationPanel.tsx`). | `apps/api/src/modules/communication/communication.service.ts#L287-L290`; `apps/app/src/screens/ChatScreen.tsx#L266-L282`. | **P1 (Essential)** |
| **GAP-09** | **Mobile Student Finance 403 Mismatch** | `App.tsx` calls `GET /finance/invoices/student/:id` for logged-in `STUDENT` users when `FINANCE` is active, even though `FinanceController` rejects `STUDENT` with `403`. `StudentSummaryScreen` still renders the empty `الرسوم والفواتير` block. | Either hide the Finance call/section for `STUDENT` role or explicitly permit students to view read-only fee status if desired by school policy. | `apps/app/App.tsx#L216-L223`; `apps/api/src/modules/finance/finance.controller.ts#L19`; `apps/app/src/screens/StudentSummaryScreen.tsx#L178-L208`. | **P1 (Essential)** |

---

## 2. Schema-to-Implementation Dead Fields Inventory

Inspecting `schema.prisma` vs. services/controllers revealed multiple columns defined in the database that are never populated, validated, or surfaced:

| Model.Field | Location | Current Status | Risk / Impact |
| :--- | :--- | :--- | :--- |
| `School.logoUrl` | `schema.prisma:43` | Never read or written in `TenantsService` or `SchoolAdminService` | No school branding on portals or printable receipts/report cards |
| `SchoolModule.expiresAt` | `schema.prisma:83` | Checked in `ModuleAccessGuard` & `AuthService`, but **never writable** via `ToggleSchoolModuleDto` or UI | Subscriptions cannot have trial/renewal end dates |
| `AcademicYear.startDate` / `endDate` | `schema.prisma:171-172` | Never populated in `CreateAcademicYearDto` or `RolloverAcademicYearDto` | No date validation for attendance/invoices within year bounds |
| `User.mustChangePassword` | `schema.prisma:104` | Returned on login, **ignored** by both `admin-web` and `app`; reset endpoints set it to `false` | Users continue indefinitely with admin-assigned weak passwords |
| `GroupPost.attachments` | `schema.prisma:369` | Never accepted in `CreateGroupPostDto` or rendered in UI | Teachers cannot share PDFs, worksheets, or images in channels |
| `DirectMessage.attachments` | `schema.prisma:444` | Never accepted in `SendMessageDto` or rendered in UI | No file/image sharing in 1-on-1 chat |
| `Homework.attachments` / `HomeworkSubmission.attachments` | `schema.prisma:542, 558` | Never accepted in DTOs or UI | Students can only submit plain text; cannot upload photos/PDFs of written homework |
| `ConversationParticipant.lastReadAt` | `schema.prisma:431` | Updated on `getMessages`, never queried or counted | No unread message badges on 1-on-1 conversations |
| `GroupMember.isMuted` | `schema.prisma:353` | Checked in `addComment`, **no endpoint or UI exists** to mute/unmute members | Moderators cannot mute disruptive commenters |
| `InvoiceStatus.OVERDUE` | `schema.prisma:644` | Never written by `FinanceService`; only computed visually on `FinancePanel` (and missing on mobile) | API consumers & alerts cannot filter/query `status = OVERDUE` directly |

---

## 3. Missing Core Validations, Approvals & Status Transitions

1. **Duplicate / Unbounded Operations:**
   - `AcademicYear` names are not unique per school (`rolloverAcademicYear` can create duplicate `"2027-2028"` years).
   - `Classroom` names are not unique per `(academicYearId, gradeId, name)`.
   - `Subject` names are not unique per `(schoolId, name)`.
   - `Bus.plateNumber` has no uniqueness constraint per school.
   - `TimetableSlot` backend allows overlapping times in the same classroom or double-booking the same teacher simultaneously (`school-admin.service.ts:1173-1245`).
   - `ExamGrade` uses `findFirst` instead of a unique constraint `(schoolId, studentProfileId, subjectName, term)`, allowing duplicates under concurrency (`homework.service.ts:178-196`).
   - `ExamGrade` (`CreateExamGradeDto` / `UpdateExamGradeDto`) allows `score < 0`, `maxScore <= 0`, or `score > maxScore`.
   - `GradeSubmissionDto` allows negative grades or arbitrary numbers without a max bound.
   - `FeeInvoice` (`recordPayment`) allows `totalPaid > invoice.amount` at the API level (`finance.service.ts:146-154`).
2. **Missing Status Transitions & Reversals:**
   - **Students:** Cannot unlink a `ParentStudentLink` once created (`ParentsPanel` & `StudentDetailDrawer` have no unlink/remove parent action, and no API endpoint exists!).
   - **Finance:** No `CANCELLED` / `REFUNDED` / `VOID` invoice or payment states.
   - **Homework:** Students can overwrite submissions *after* a teacher already graded them or *after* `dueDate` (`homework.service.ts:123-139`), with no `LATE` or `LOCKED` status.
   - **Communication:** Inline DTOs in `CommunicationController.updateMessage` and `GroupsController.updateMemberPermission` / `updateGroup` / `updatePost` bypass `class-validator` rules.
3. **Missing Pagination & Search Endpoints:**
   - Almost every list endpoint (`listStudents`, `listStaff`, `listParents`, `listSchoolInvoices`, `getClassroomAttendance`, `getMessages`, `getPosts`, `listComments`) returns **unbounded arrays** (`findMany` without `take`/`skip`). Filtering and search happen entirely client-side. At real school scale (e.g., 1,500 students, 180 days of attendance = 270,000 rows, or 5,000+ invoices), `getClassroomAttendance` and `listSchoolInvoices` will degrade severely.
