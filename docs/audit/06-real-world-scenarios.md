# 06 — Real-World Scenario Simulation

Below are 8 realistic end-to-end daily operational scenarios across all user roles, traced directly against the actual codebase.

---

## Scenario 1: School Admin Onboards a New School & Runs Daily Setup
- **Role:** `SCHOOL_ADMIN` | **Modules:** `tenants`, `school-admin`, `academic`, `timetable`
- **Objective:** Receive newly provisioned school, create academic year `2026-2027`, grades, classrooms, subjects, timetable, and staff/students.
- **Trace & Expected Outputs:**
  1. Super Admin creates school via `/super-admin` (`POST /tenants/schools`). Admin user is created with `mustChangePassword: true` (`tenants.service.ts:77`).
  2. Admin signs in at `/login` (`admin-web`).
  3. **Gap 1 (Onboarding Friction):** `createSchool` does not create a default `AcademicYear` or `Grade`s. When Admin opens `AcademicStructurePanel`, `Add Classroom` is **disabled** (`grades.length === 0 || academicYears.length === 0`), and there is **NO button anywhere in `AcademicStructurePanel` to create the first `AcademicYear`!** (The backend has `POST /school-admin/academic-years`, but the web UI only exposes `Year Rollover`, which is ALSO disabled when `academicYears.length === 0` at `AcademicStructurePanel.tsx:287`!)
  4. **Gap 2 (Password Hygiene):** `mustChangePassword: true` is ignored; Admin is never prompted to replace their initial password.
- **Outcome:** **BLOCKED on fresh school provisioning** unless an `AcademicYear` was seeded externally (`seed.ts`) or created via raw API call! *(Critical onboarding bug confirmed in `AcademicStructurePanel.tsx:264-292`!)*

---

## Scenario 2: Parent Activates Account & Monitors Multiple Children
- **Role:** `PARENT` | **Modules:** `auth`, `app`, `groups`, `communication`, `finance`, `transport`
- **Objective:** Register using child's invite code `PAR-1010`, link a second child `PAR-1020`, message child's math teacher, track bus boarding, and check tuition balance.
- **Trace & Expected Outputs:**
  1. Opens Expo app (`LoginScreen.tsx`) → switches to `تفعيل ولي أمر بكود` → enters `PAR-1010` → calls `POST /auth/activate-parent` → succeeds.
  2. Taps `+ ربط ابن` (`App.tsx:441`) → enters `PAR-1020` → succeeds.
  3. Switches to `المحادثات` → taps `+ محادثة جديدة` → selects `أ. خالد العتيبي`.
     - **Failure Point A (`P0`):** `ChatScreen.tsx:223` sends `{ targetUserId: contact.id }`, which is `undefined` because the API returns `userId`. Chat creation **fails with HTTP 400**!
     - **Failure Point B (`P0`):** Even before clicking, `listContacts` shows ALL students and parents in the school alongside teachers (`communication.service.ts:24-43`).
  4. Parent sends message to teacher after 14:30 (assuming chat existed):
     - **Failure Point C (`P1`):** `ChatScreen.tsx:277` checks `res.outsideWorkingHours` instead of `res.outsideWorkHoursReply` — parent receives **no auto-reply notice**.
  5. Bus supervisor marks child `BOARDED`:
     - **Failure Point D (`P0`):** `transport.service.ts:149` emits `bus.trip_event`, but no listener exists — parent gets **no notification**.
  6. Parent closes app and reopens later:
     - **Failure Point E (`P1`):** `App.tsx:56` stores token only in memory — parent must re-enter username and password on every launch.
- **Outcome:** **FAILS** on initiating chat, teacher quiet-hour feedback, bus alerts, and session persistence.

---

## Scenario 3: Teacher Marks Attendance & Makes a Mistake
- **Role:** `TEACHER` | **Modules:** `ATTENDANCE`, `COMMUNICATION`
- **Objective:** Mark classroom `1-أ` attendance at 08:15; accidentally mark `أحمد` as `ABSENT`, save, then immediately correct `أحمد` to `PRESENT` (or `LATE`) and save again.
- **Trace & Expected Outputs:**
  1. Teacher opens `الحضور والسلوك` (`AttendancePanel.tsx`), marks `أحمد` `ABSENT` and `عمر` `ABSENT`, clicks `حفظ التحضير`.
  2. `AttendanceService.recordAttendance` upserts all students and emits `student.absent` for both `أحمد` and `عمر` → both parents receive absence notifications.
  3. Teacher realizes `أحمد` just walked in late, changes `أحمد` to `LATE`, and clicks `حفظ التحضير` again.
  4. **Failure Point A (Duplicate & False Notifications):** `recordAttendance` loops over **all** submitted records (`attendance.service.ts:37-77`) and emits `student.absent` again for `عمر` (duplicate alert!), while `أحمد`'s parent was told he was absent and receives **no correction notice** that he arrived late!
  5. **Failure Point B (Wrong School Week):** On a Sun–Thu school calendar, Thursday (`الخميس`) does not exist in `AttendancePanel` or `TimetablePanel`, while Saturday (`السبت`) is shown as a school day (`AttendancePanel.tsx:62`).
- **Outcome:** Completes technically, but causes **duplicate/false parent alerts** and wrong weekday mapping.

---

## Scenario 4: Student Submits Homework & Checks Profile
- **Role:** `STUDENT` | **Modules:** `HOMEWORK`, `ATTENDANCE`, `FINANCE`, `GROUPS`
- **Objective:** Open mobile app, submit homework before deadline, check grades/timetable, view channels, and review profile.
- **Trace & Expected Outputs:**
  1. Student logs in via `LoginScreen.tsx`.
  2. Opens `الأكاديمي` → submits homework (`POST /homework/:id/submit`).
     - **Edge Case:** If the student edits the answer *after* the teacher graded it (`1 — ممتاز`) or *after* `dueDate`, the API allows overwriting `content` while keeping the old `grade` (`homework.service.ts:123-139`), misleading the teacher on audit.
  3. Opens `ملفي` (`StudentSummaryScreen.tsx`):
     - **Failure Point:** `App.tsx:216` calls `/finance/invoices/student/:id` if `FINANCE` is active → API rejects `STUDENT` with `403`, swallowed silently by `.catch(() => {})` (`App.tsx:222`), and `StudentSummaryScreen` displays an empty `الرسوم والفواتير: لا توجد فواتير.` section even when the student's account has an active tuition balance.
  4. **Edge Case (Channel Feed Order):** Student opens `قناة فصل 1-أ`, where `getPosts` returns newest first (`desc`) while `GroupsScreen.tsx` auto-scrolls to the bottom and appends incoming socket posts at the bottom.
- **Outcome:** Partially works, with broken post chronological ordering, unguarded re-submissions, and misleading empty finance state.

---

## Scenario 5: School Accountant Records & Corrects a Fee Payment
- **Role:** `SCHOOL_ADMIN` / Accountant | **Modules:** `FINANCE`
- **Objective:** Issue term tuition of `2,500`, record a partial `1,500` bank transfer, handle a data-entry mistake (entered `1,500` instead of `500` or wrong student), and check overdue invoices.
- **Trace & Expected Outputs:**
  1. Accountant issues invoice and records `1,500` (`POST /finance/invoices/:id/payments`). Invoice status becomes `PARTIAL`.
  2. Accountant notices the payment should have been `500` (or was recorded on the wrong student):
     - **Failure Point A (No Payment Reversal):** `FinancePanel` and `FinanceController` have **no edit, void, or refund action** for `FeePayment`! The only way to remove the mistaken payment is clicking the `Trash2` icon on the *entire invoice* (`FinancePanel.tsx:547-554`), which immediately executes `DELETE /finance/invoices/:id` **with zero confirmation dialog**, permanently wiping the invoice and any valid earlier installments!
  3. **Failure Point B (Concurrent Payments):** If two cashiers record `1,500` simultaneously against a `2,500` invoice, neither fails—total paid becomes `3,000` on a `2,500` invoice because `totalPaidBefore` is read outside `$transaction` and no overpayment check exists (`finance.service.ts:134-174`).
- **Outcome:** **FAILS operational accounting standards** (no safe error recovery without destructive data loss).

---

## Scenario 6: Bus Supervisor Manages Daily School Bus Boarding
- **Role:** `SUPERVISOR` (Bus Supervisor) | **Modules:** `TRANSPORT`
- **Objective:** Log into web portal, view assigned bus, assign a new student, and record `BOARDED` / `DROPPED_OFF` events.
- **Trace & Expected Outputs:**
  1. Bus Supervisor logs into `admin-web` (`/dashboard`).
  2. **Failure Point A:** `dashboard/page.tsx:624` renders the `Transport` nav item **only if `canManageSchool` (`SCHOOL_ADMIN` or `VICE_PRINCIPAL`)**, completely hiding `TransportPanel` from `SUPERVISOR` despite `TransportController` permitting `SUPERVISOR`!
  3. Even when an Admin uses `TransportPanel`:
     - No bus supervisor (`supervisorUserId`) selector exists in the Bus form (`TransportPanel.tsx:453-502`).
     - No trip event log list exists—double-clicking `صعود` (`Board`) logs duplicate `BOARDED` rows (`transport.service.ts:141-147`) with no parent alert sent.
- **Outcome:** **BLOCKED for `SUPERVISOR` in web UI** and incomplete for daily bus tracking.

---

## Scenario 7: End-of-Year Academic Rollover
- **Role:** `SCHOOL_ADMIN` | **Modules:** `school-admin`, `groups`, `academic`
- **Objective:** Transition from `2026-2027` to `2027-2028`, copy classrooms, keep 2 students repeating Grade 1, promote remaining Grade 1 to Grade 2, and graduate final-grade students.
- **Trace & Expected Outputs:**
  1. Admin runs Rollover Wizard (`POST /school-admin/academic-years/rollover`).
  2. `2027-2028` becomes current; new classrooms are created; Grade 1 students move to `2-أ`, repeaters stay in new `1-أ`, Grade 2 students become `GRADUATED` (`school-admin.service.ts:315-496`).
  3. **Failure Point A:** Channel `قناة فصل 1-أ — العام` (`Group.classroomId`) still references **last year's** `1-أ` classroom ID, and graduated students remain members of last year's channels while promoted students are NOT added to their new Grade 2 channels!
  4. **Failure Point B:** Timetable slots (`TimetableSlot`) are not copied/templated, and `SupervisorScope.classroomId` entries still point to old-year classrooms.
  5. **Failure Point C (Duplicate Click / Rollback):** Clicking rollover again with the same `newYearName` creates a duplicate `AcademicYear` because there is no uniqueness check or rollover undo.
- **Outcome:** Core promotion works, but **breaks class channels and supervisor scopes** for the new year.

---

## Scenario 8: Curious/Malicious Student Tests Data Access Boundaries
- **Role:** `STUDENT` | **Modules:** `attendance`, `homework`, `finance`, `transport`, `communication`, `groups`
- **Objective:** Attempt to view classmates' grades, other students' home addresses/phone numbers, private channels, or delete a teacher's chat message.
- **Trace:**
  - `GET /api/homework/grades/classroom/:classroomId` → **Returns ALL classmates' grades (`200 OK`)** (`homework.controller.ts:149`).
  - `GET /api/transport/buses` → **Returns ALL bus riders' districts, home addresses, and guardian phone numbers (`200 OK`)** (`transport.controller.ts:29`).
  - `POST /api/groups/:privateGroupId/read` → **Enrolls student into `GroupMember` (`200 OK`)**, unlocking `GET /groups/:privateGroupId/posts` (`groups.service.ts:213-228`).
  - `DELETE /api/communication/messages/:teacherMessageId` → **Deletes the teacher's message from the shared thread (`200 OK`)** (`communication.service.ts:177-193`).
  - Socket.IO `join_conversation` / `join_group` with arbitrary IDs → **Streams real-time messages from other conversations/schools** (`communication.gateway.ts:46-58`).
- **Outcome:** **Critical security failure** across multiple modules.
