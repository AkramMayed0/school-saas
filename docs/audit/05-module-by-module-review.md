# 05 — Module-by-Module Review

Each module is evaluated across backend API, database design, admin web UI, and mobile/user app integration.

---

## 1. Core Auth, Onboarding & Tenancy (`auth`, `tenants`, `school-admin`)

### Strengths
- Clean multi-school `SchoolMembership` + multi-role `SchoolMembershipRole` design (`schema.prisma:121-146`).
- `activateParentWithCode` and `linkChildWithCode` run inside `$transaction`, allowing one parent to link multiple children even across different schools (`auth.service.ts:52-206`).
- `rolloverAcademicYear` handles classroom copying, `StudentEnrollment` history, grade promotion, graduation, and repeat exclusions transactionally (`school-admin.service.ts:303-496`).

### Key Findings

#### MOD-AUTH-01 — Invite Code Consumption Race Condition & Lack of Expiry
- **Finding ID:** `MOD-AUTH-01` | **Module:** `auth` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `activateParentWithCode` (`auth.service.ts:70-113`) and `linkChildWithCode` (`auth.service.ts:144-202`) check `inviteUsesCount >= inviteMaxUses` *outside* the Prisma transaction, then perform an unconditional `{ increment: 1 }` inside it. Invite codes also never expire.
- **Expected Behavior:** Perform an atomic conditional update inside `$transaction` (`updateMany` where `id = studentProfile.id` and `inviteUsesCount < inviteMaxUses`, verifying `count === 1`), and add optional `inviteExpiresAt`.
- **Evidence:** `apps/api/src/core/auth/auth.service.ts#L70-L114, L144-L203`.
- **Business Impact:** Concurrent activations can exceed `inviteMaxUses`, allowing unauthorized extra parent links.
- **Recommended Solution:** Replace read-then-increment with atomic `updateMany` using `lt: studentProfile.inviteMaxUses` (or raw `inviteUsesCount < inviteMaxUses` check under row lock) inside `$transaction`.
- **Complexity:** Low | **Dependencies:** None.

#### MOD-ADM-01 — Missing Grade/Year Management, Parent Unlinking & Classroom Scope in `updateStaff`
- **Finding ID:** `MOD-ADM-01` | **Module:** `school-admin` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:**
  1. `SchoolAdminController` has no endpoints to edit/delete `Grade`, edit/delete `AcademicYear`, or trigger `createAcademicYear` / `activateAcademicYear` from `AcademicStructurePanel.tsx`.
  2. `updateStaff` (`school-admin.service.ts:1038-1084`) updates `fullName`, `isActive`, and `roles`, **but cannot update `SupervisorScope`** after staff creation!
  3. There is no endpoint to remove/unlink a `ParentStudentLink` (`parents` or `students`).
  4. `createStudent` (`school-admin.service.ts:804-812`) does not check username/academicCode collision before inserting when `dto.academicCode` is omitted or duplicated, and `bulkImportStudents` swallows *any* DB error as `'اسم المستخدم مسجل مسبقاً'` (`line 1025`).
- **Expected Behavior:** Complete CRUD lifecycle for academic years/grades, editable `SupervisorScope` in `StaffDetailDrawer`, parent-student unlink endpoint, and accurate duplicate/error reporting in bulk import.
- **Evidence:** `apps/api/src/core/school-admin/school-admin.controller.ts#L72-L121, L200-L207`; `apps/api/src/core/school-admin/school-admin.service.ts#L982-L1084`; `apps/admin-web/src/components/features/staff/StaffDetailDrawer.tsx#L332-L349`.
- **Business Impact:** Admins must recreate a supervisor account if assigned classrooms change, cannot switch academic years or fix grade names, and cannot unlink a mistaken parent link.
- **Recommended Solution:** Add `updateSupervisorScope` to `UpdateStaffDto`/`updateStaff`, add `DELETE /school-admin/parent-links/:linkId`, add year/grade edit/activate UI, and surface exact Prisma `P2002` error messages in `bulkImportStudents`.
- **Complexity:** Medium | **Dependencies:** None.

---

## 2. Groups & Channels (`GROUPS`)

### Strengths
- Real-time Socket.IO posting and commenting (`emitGroupPost`, `emitGroupComment`).
- Rich client UX on both web (`GroupsPanel`) and mobile (`GroupsScreen`): reply quoting with `"أنت"` resolution, pinned banner cycling/scroll-to, comment locking, per-member `canPost`, swipe-to-reply, and `BlurView` action sheet.

### Key Findings

#### MOD-GRP-01 — Post Ordering Inversion Between Web, API & Mobile Channel Feed
- **Finding ID:** `MOD-GRP-01` | **Module:** `GROUPS` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `GroupsService.getPosts` (`groups.service.ts:244`) returns posts ordered newest-first (`desc`). On mobile (`GroupsScreen.tsx:160, 175, 744`), initial load places the newest post at the **top**, `onContentSizeChange` scrolls to the **bottom**, and live `group_post` socket events append new posts to the **bottom** (`[...prev, payload.post]`).
- **Expected Behavior:** Telegram-style chat feeds must render consistently chronologically (`oldest -> newest` with bottom anchor) on mobile, or `newest -> oldest` if feed-style, without mixing directions on live updates.
- **Evidence:** `apps/api/src/modules/groups/groups.service.ts#L244`; `apps/app/src/screens/GroupsScreen.tsx#L157-L184, L744`.
- **Business Impact:** New posts appear at the bottom while older existing posts appear backwards above them, disorienting students and parents when scrolling.
- **Recommended Solution:** Reverse/sort `posts` chronologically (`asc`) in `GroupsScreen.tsx` (matching `ChatScreen.tsx`) while keeping `GroupsPanel.tsx` web feed explicitly sorted as desired.
- **Complexity:** Low | **Dependencies:** None.

#### MOD-GRP-02 — `markGroupRead` Auto-Enrolls Unauthorized Users & `listMembers` Lacks Access Check
- **Finding ID:** `MOD-GRP-02` | **Module:** `GROUPS` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `markGroupRead` (`groups.service.ts:213-228`) calls `groupMember.upsert(... create: { groupId, userId, canPost: false })` without calling `ensureGroupAccess`. `listMembers` (`groups.service.ts:352-366`) also skips `ensureGroupAccess`.
- **Expected Behavior:** Only authorized group members/admins/parents (for `parentsVisible` groups) can view members or mark read, and `markGroupRead` must never auto-create `GroupMember` membership for non-members.
- **Evidence:** `apps/api/src/modules/groups/groups.service.ts#L213-L228, L352-L366`.
- **Business Impact:** Any student/parent in a school can enroll themselves into restricted groups simply by hitting `POST /groups/:groupId/read`.
- **Recommended Solution:** Call `ensureGroupAccess` in both `markGroupRead` and `listMembers`; for parents viewing via `parentsVisible`, store read markers only for actual members or a separate read-cursor.
- **Complexity:** Low | **Dependencies:** None.

#### MOD-GRP-03 — Missing Member Muting UI, Real-Time Edits/Deletes & Comment/Post Notifications
- **Finding ID:** `MOD-GRP-03` | **Module:** `GROUPS` | **Priority:** `P2` | **Classification:** `Improvement` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `GroupMember.isMuted` is enforced on comment creation (`groups.service.ts:494`) but has no mute/unmute API or UI. Post/comment edits and deletes do not emit Socket.IO events. New posts do not generate `Notification` rows or push alerts. `GroupsPanel.tsx` comment edit stores already-localized `quote` (`"أنت: ..."`), corrupting the quoted author name for other readers (`GroupsPanel.tsx:858-860, 966-968`).
- **Expected Behavior:** Mute toggle endpoint + UI in `GroupsPanel`, WebSocket events for edits/deletes, optional channel post notifications, and preserving original `rawQuote` during comment edits on web.
- **Evidence:** `apps/api/src/modules/groups/groups.service.ts#L402-L567`; `apps/admin-web/src/components/features/groups/GroupsPanel.tsx#L855-L860, L965-L968`.
- **Business Impact:** Moderation is incomplete and edited quotes misattribute authors.
- **Recommended Solution:** Add `PATCH /groups/:groupId/members/:userId` validation for `isMuted`, emit `group_post_updated`/`deleted` & `group_comment_updated`/`deleted`, and return `{ rawQuote, quote, body }` in `splitReplyMessage`.
- **Complexity:** Medium | **Dependencies:** None.

---

## 3. Direct Communication & Notifications (`COMMUNICATION`)

### Key Findings

#### MOD-COM-01 — Broken Mobile Contact Picker & Auto-Reply Field Mismatch
- **Finding ID:** `MOD-COM-01` | **Module:** `COMMUNICATION` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** Mobile `ChatScreen.tsx` expects `ContactItem.id`, while API returns `userId` (`communication.service.ts:38`). Starting a new conversation from mobile sends `targetUserId: undefined` and fails. Additionally, `ChatScreen.tsx:277` checks `res.outsideWorkingHours` while the API returns `res.outsideWorkHoursReply` (`communication.service.ts:289`).
- **Expected Behavior:** Users on mobile can start new chats cleanly and see teacher out-of-hours auto-reply banners.
- **Evidence:** `apps/app/src/screens/ChatScreen.tsx#L65-L69, L223, L266-L282, L526`; `apps/api/src/modules/communication/communication.service.ts#L37-L42, L287-L290`.
- **Business Impact:** Mobile users cannot initiate any new 1-on-1 conversations and never receive out-of-hours feedback.
- **Recommended Solution:** Update `ChatScreen.tsx` to read `contact.userId` and `res.outsideWorkHoursReply`.
- **Complexity:** Low | **Dependencies:** None.

#### MOD-COM-02 — Any Participant Can Delete the Other User's Messages & Wipe Shared Conversation
- **Finding ID:** `MOD-COM-02` | **Module:** `COMMUNICATION` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `deleteMessage` (`communication.service.ts:177-193`) checks only if the user is a participant in the conversation—not whether `msg.senderId === userId`. `deleteConversation` (`195-212`) hard-deletes the entire `Conversation` and all `DirectMessage`s for *both* participants.
- **Expected Behavior:** Users may delete only their own messages (`msg.senderId === userId`, or soft-delete with tombstone `"تم حذف الرسالة"` for auditability); deleting a conversation should hide/archive it per participant (`deletedAt` on `ConversationParticipant`), never erase the school/teacher's record.
- **Evidence:** `apps/api/src/modules/communication/communication.service.ts#L177-L212`.
- **Business Impact:** A student or parent can erase evidence of inappropriate or important teacher/admin messages from the teacher's history.
- **Recommended Solution:** Enforce `msg.senderId === userId` (or admin moderation policy) on delete, switch to soft delete, and add `archivedAt`/`clearedAt` on `ConversationParticipant`.
- **Complexity:** Medium | **Dependencies:** Migration.

#### MOD-COM-03 — Teacher Chat Work Hours Unconfigurable in UI & Timezone-Broken
- **Finding ID:** `MOD-COM-03` | **Module:** `COMMUNICATION` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `GET/PUT /communication/teacher-settings` endpoints exist (`communication.controller.ts:140-161`), yet **neither `admin-web` nor `app` has any UI** calling them! Furthermore, `isOutsideWorkHours` (`communication.service.ts:400-414`) uses server local time (`new Date()`) instead of school timezone.
- **Expected Behavior:** Teachers can configure their work days, hours, and custom auto-reply message in Settings, evaluated against the school's configured timezone.
- **Evidence:** `apps/api/src/modules/communication/communication.controller.ts#L140-L161`; `apps/api/src/modules/communication/communication.service.ts#L400-L414`; grep across `apps/admin-web` and `apps/app` shows zero references to `teacher-settings`.
- **Business Impact:** Teachers cannot customize quiet hours, and cloud deployments running in UTC evaluate Saudi/MENA hours off by 3+ hours.
- **Recommended Solution:** Add Teacher Chat Hours card in `admin-web` Settings (and mobile) + store IANA `timezone` on `School`.
- **Complexity:** Low–Medium | **Dependencies:** School timezone setting.

---

## 4. Attendance & Behavior (`ATTENDANCE`)

### Key Findings
- **`MOD-ATT-01` (`P0` / Critical):** `GET /attendance/student/:studentProfileId` lacks student/parent ownership checks (horizontal IDOR).
- **`MOD-ATT-02` (`P1` / Essential):** `recordAttendance` emits `student.absent` unconditionally on every bulk save (`attendance.service.ts:69-76`). Saving a classroom's roll call twice to update one student sends duplicate absence alerts to all already-absent students' parents!
- **`MOD-ATT-03` (`P1` / Essential):** Classroom scoping (`getScopedClassroomIds`) is not enforced in `AttendanceController` (`recordAttendance`, `getClassroomAttendance`), nor is `BehaviorNote` scoped/editable/listable in `AttendancePanel`.
- **`MOD-ATT-04` (`P1` / Essential):** `getClassroomAttendance` returns unbounded history when `date` is omitted (`attendance.service.ts:82-100`).
- **Evidence:** `apps/api/src/modules/attendance/attendance.controller.ts#L38-L100`; `apps/api/src/modules/attendance/attendance.service.ts#L36-L146`; `apps/admin-web/src/components/features/modules/AttendancePanel.tsx#L147-L225`.

---

## 5. Homework & Grades (`HOMEWORK`)

### Key Findings
- **`MOD-HW-01` (`P0` / Critical):** `GET /homework/grades/classroom/:classroomId`, `GET /homework/grades/student/:studentProfileId`, and `GET /homework/classroom/:classroomId` have no role/ownership scoping—any student or parent can read all classmates' exam grades and homework submissions (`homework.controller.ts:58-64, 141-155`).
- **`MOD-HW-02` (`P1` / Essential):** `submitHomework` (`homework.service.ts:105-140`) does not check `studentProfile.classroomId === homework.classroomId`, `dueDate` deadlines, or whether the submission was already graded (`grade !== null`).
- **`MOD-HW-03` (`P1` / Essential):** `CreateExamGradeDto` and `GradeSubmissionDto` lack `@Min(0)` and `score <= maxScore` checks; `ExamGrade` uses non-atomic `findFirst` instead of a unique key; `HomeworkPanel` uses hardcoded subjects/terms instead of `Subject` catalog and sends N parallel HTTP requests for bulk grading.
- **Evidence:** `apps/api/src/modules/homework/homework.controller.ts#L58-L184`; `apps/api/src/modules/homework/homework.service.ts#L105-L216`; `apps/admin-web/src/components/features/modules/HomeworkPanel.tsx#L71-L86, L363-L377`.

---

## 6. Transport (`TRANSPORT`)

### Key Findings
- **`MOD-TRN-01` (`P0` / Critical):** `GET /transport/buses` exposes every bus rider's `district`, `address`, and `guardianPhone` to `PARENT` and `STUDENT` callers (`transport.controller.ts:18-32`; `transport.service.ts:18-42`), and `GET /transport/student/:id/events` lacks ownership checks.
- **`MOD-TRN-02` (`P0` / Critical):** `TransportService.recordTripEvent` emits `bus.trip_event`, which has zero listeners—parents never receive boarding/drop-off notifications (`transport.service.ts:149-156`).
- **`MOD-TRN-03` (`P1` / Essential):** `dashboard/page.tsx:624` hides the Transport tab from `SUPERVISOR` even though `TransportController` grants `SUPERVISOR` access to assign riders and log trip events. `TransportPanel` also lacks `supervisorUserId` assignment and trip history log display.
- **`MOD-TRN-04` (`P1` / Essential):** `recordTripEvent` does not verify `BusAssignment`, has no duplicate-tap protection, and lacks morning/afternoon trip session context.
- **Evidence:** `apps/api/src/modules/transport/transport.controller.ts#L16-L96`; `apps/api/src/modules/transport/transport.service.ts#L18-L171`; `apps/admin-web/src/app/dashboard/page.tsx#L624`.

---

## 7. Finance (`FINANCE`)

### Key Findings
- **`MOD-FIN-01` (`P0` / Critical):** `GET /finance/invoices/student/:studentProfileId` allows any `PARENT` in the school to read any student's invoices and payments without checking `ParentStudentLink` (`finance.controller.ts:19, 64-70`).
- **`MOD-FIN-02` (`P1` / Essential):** `recordPayment` (`finance.service.ts:128-174`) computes `totalPaidBefore` outside `$transaction` (concurrent payment race condition), lacks overpayment validation (`newTotalPaid > invoiceAmount`), lacks payment void/refund/reversal endpoints, and never sets `InvoiceStatus.OVERDUE` in the DB.
- **`MOD-FIN-03` (`P1` / Essential):** Hard-deleting an invoice (`DELETE /finance/invoices/:id`) deletes all child `FeePayment` rows silently with no confirmation modal in `FinancePanel.tsx:547-554` and no audit trail.
- **`MOD-FIN-04` (`P2` / Improvement):** RTL currency negative display renders trailing minus signs (`350-`, `1,000-`) on `localhost:3000` Finance ledger (`FinancePanel.tsx:510`).
- **Evidence:** `apps/api/src/modules/finance/finance.controller.ts#L17-L86`; `apps/api/src/modules/finance/finance.service.ts#L62-L174`; `apps/admin-web/src/components/features/modules/FinancePanel.tsx#L509-L554`.
