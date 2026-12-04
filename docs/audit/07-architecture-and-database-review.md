# 07 — Architecture and Database Review

## 1. Architectural Assessment

### Strengths
- **Clean Modular Monorepo:** Separation into `@school-saas/api`, `@school-saas/admin-web`, `@school-saas/app`, and `@school-saas/shared` avoids duplicate domain enums (`ModuleKey`, `SchoolRole`, `GroupType`).
- **Declarative Tenant & Feature Gating:** `@UseGuards(JwtAuthGuard, ModuleAccessGuard, RolesGuard)` + `@RequireModule(...)` + `@Roles(...)` provides consistent route-level enforcement scaffolding across controllers.
- **Relational Schema Clarity:** `prisma/schema.prisma` cleanly separates global user identity (`User`) from tenant participation (`SchoolMembership`, `SchoolMembershipRole`, `SupervisorScope`) and family links (`ParentStudentLink`).

### Key Architectural Findings

#### ARCH-01 — Oversized Monolithic Services & UI Page Components
- **Finding ID:** `ARCH-01` | **Module:** Core / UI | **Priority:** `P2` | **Classification:** `Improvement` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `school-admin.service.ts` is **1,282 lines** handling overview KPIs, smart alerts, academic years, rollover, grades, classrooms, staff, parents, students, bulk import, subjects, and timetables in one class. Similarly, `apps/admin-web/src/app/dashboard/page.tsx` is **1,211 lines** (including dead/unused state `yearName`, `gradeName`, `handleCreateStudent`, `handleCreateGroup` at lines 225–250, 364–481), and `apps/app/src/screens/GroupsScreen.tsx` is **1,377 lines**. Reply parsing (`splitReplyMessage`, `stripReplyPrefix`) is copy-pasted across 4 separate files (`CommunicationPanel.tsx`, `GroupsPanel.tsx`, `ChatScreen.tsx`, `GroupsScreen.tsx`).
- **Expected Behavior:** Split `school-admin` into cohesive services (`AcademicService`, `StudentsService`, `StaffService`, `TimetableService`, `OverviewService`), remove dead code in `dashboard/page.tsx`, and extract shared reply/date helpers into `@school-saas/shared`.
- **Evidence:** `apps/api/src/core/school-admin/school-admin.service.ts`, `apps/admin-web/src/app/dashboard/page.tsx#L225-L250, L364-L481`, `apps/app/src/screens/GroupsScreen.tsx`.
- **Business Impact:** Slower onboarding for team developers, higher merge-conflict rate, and drift between duplicated helper functions (e.g. `rawQuote` behavior diverging between mobile and web).
- **Recommended Solution:** Refactor `SchoolAdminService` into domain sub-services and move `splitReplyMessage` / `stripReplyPrefix` to `@school-saas/shared`.
- **Complexity:** Medium | **Dependencies:** None.

#### ARCH-02 — Aggressive 8-Second Mobile Polling Instead of Socket-Driven Refresh
- **Finding ID:** `ARCH-02` | **Module:** `@school-saas/app` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `App.tsx:273-279` runs `setInterval(() => refreshData(), 8000)`, firing up to **9 HTTP requests every 8 seconds** per active mobile client regardless of whether Socket.IO is connected, whether the tab/app is backgrounded, or whether anything changed. Meanwhile, `App.tsx` does NOT listen to `notification` Socket.IO events at root level.
- **Expected Behavior:** Subscribe to Socket.IO `notification` and `new_message` events at app level (and use `AppState` focus listeners + pull-to-refresh) rather than continuous 8s polling of all endpoints.
- **Evidence:** `apps/app/App.tsx#L175-L279`.
- **Business Impact:** Severe battery/data drain on mobile devices and unnecessary DB load (`9 reqs / 8s × N users` = ~1,125 RPS for just 1,000 concurrent users).
- **Recommended Solution:** Add a single Socket.IO connection in `App.tsx` (or a Socket context provider) listening for `notification` and `new_message`, refresh on foreground resume (`AppState`), and remove the 8-second blanket interval.
- **Complexity:** Medium | **Dependencies:** WebSocket room authorization fix (`SEC-02`).

#### ARCH-03 — Unbounded Queries & Missing Server-Side Pagination
- **Finding ID:** `ARCH-03` | **Module:** All API Modules | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** List endpoints (`listStudents`, `listParents`, `listStaff`, `listSchoolInvoices`, `getClassroomAttendance`, `getMessages`, `getPosts`, `listComments`, `listTimetable`) perform unbounded `findMany()` queries without `take`/`skip` or cursor pagination (`communication.service.ts:339` has `take: 50` on notifications and `transport.service.ts:169` has `take: 30` on bus events, while all others are unbounded).
- **Expected Behavior:** Cursor or page-based pagination (`page`, `limit`, `search` filters) on list endpoints, especially messages, posts, attendance history, students, and invoices.
- **Evidence:** `apps/api/src/core/school-admin/school-admin.service.ts#L754-L781`, `apps/api/src/modules/finance/finance.service.ts#L103-L118`, `apps/api/src/modules/attendance/attendance.service.ts#L87-L100`, `apps/api/src/modules/communication/communication.service.ts#L146-L152`.
- **Business Impact:** Multi-megabyte payloads and slow MySQL queries once a school accumulates a few terms of attendance, chat, or fee records.
- **Recommended Solution:** Add standard `PaginationQueryDto` (`limit` capped e.g. 100, `cursor`/`page`) and filter parameters (`dateFrom`, `dateTo`, `status`, `search`).
- **Complexity:** Medium | **Dependencies:** Frontend pagination/infinite-scroll updates.

#### ARCH-04 — Lack of Centralized Logging, Health Checks, Rate Limiting & Error Monitoring
- **Finding ID:** `ARCH-04` | **Module:** `@school-saas/api` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `main.ts` uses default Nest console logging only (`console.log` at startup). There is no `/api/health` endpoint (for load balancers/Docker/k8s), no structured JSON logger (e.g., Pino/Winston), no global HTTP exception filter with correlation IDs, and no `@nestjs/throttler` rate limiting.
- **Expected Behavior:** Structured request/error logging (redacting tokens/passwords), `/api/health` checking DB connectivity (`SELECT 1`), and rate limiting on auth and messaging endpoints.
- **Evidence:** `apps/api/src/main.ts#L1-L28`, `apps/api/package.json#L14-L34`.
- **Business Impact:** Zero visibility into production errors, slow queries, or brute-force/DoS spikes.
- **Recommended Solution:** Add `@nestjs/throttler`, a `HealthController` (`prisma.$queryRaw`), structured logging, and a global exception filter.
- **Complexity:** Low–Medium | **Dependencies:** None.

---

## 2. Database Design & Data Integrity Review (`schema.prisma`)

### Strengths
- Proper `onDelete: Cascade` / `SetNull` relations preventing orphaned records when deleting schools, conversations, or posts.
- Well-placed composite unique keys on core join tables (`SchoolMembership [userId, schoolId]`, `StudentProfile [schoolId, academicCode]`, `StudentEnrollment [studentProfileId, academicYearId]`, `AttendanceRecord [studentProfileId, date]`, `HomeworkSubmission [homeworkId, studentProfileId]`, `BusAssignment [busId, studentProfileId]`).
- Appropriate `Decimal(10, 2)` / `Decimal(5, 2)` money and score types (avoiding floating-point rounding drift in DB).

### Key Database Findings

#### DB-01 — Plaintext Passwords Persisted in `User` and `StudentProfile`
- **Finding ID:** `DB-01` | **Module:** Schema / `school-admin` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** Both `User.initialPassword` (`schema.prisma:100`) and `StudentProfile.initialPassword` (`schema.prisma:255`) store plaintext passwords, and admin password resets overwrite `initialPassword` with the new plaintext password (`school-admin.service.ts:740, 972, 1106`).
- **Expected Behavior:** Never store plaintext passwords in the database. Display a temporary generated password **once** in the creation/reset HTTP response (or printable slip immediately after generation) and force `mustChangePassword: true` on next login.
- **Evidence:** `apps/api/prisma/schema.prisma#L100, L255`; `apps/api/src/core/school-admin/school-admin.service.ts#L614, L740, L819, L847, L972, L1106`.
- **Business Impact:** Any DB backup leak, SQL exposure, or compromised admin account reveals reusable user passwords in plaintext.
- **Recommended Solution:** Remove `initialPassword` columns (via Prisma migration) after shifting to one-time reset display + `mustChangePassword = true`.
- **Complexity:** Medium | **Dependencies:** Forced password-change modal/screen in `admin-web` and `app`.

#### DB-02 — Missing Uniqueness Constraints & Foreign Keys
- **Finding ID:** `DB-02` | **Module:** Schema | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:**
  1. `ExamGrade` lacks `@@unique([schoolId, studentProfileId, subjectName, term])`, relying on non-atomic `findFirst` (`homework.service.ts:178`).
  2. `ExamGrade` and `TeacherChatSettings` lack `@relation` to `School` (unlike every other school-scoped table) — so deleting a `School` leaves orphaned `TeacherChatSettings` (`schema.prisma:400-412`, `569-583`)!
  3. `TimetableSlot.teacherUserId`, `Classroom.homeroomTeacherId`, `Homework.teacherId`, `AttendanceRecord.recordedById`, `BehaviorNote.recordedById`, `ExamGrade.recordedById`, `FeePayment.recordedById`, and `Bus.supervisorUserId` are plain `String` columns without foreign-key `@relation`s to `User` (`schema.prisma:200, 235, 504, 522, 539, 577, 595, 669`).
  4. `AcademicYear` (`[schoolId, name]`), `Subject` (`[schoolId, name]`), and `Bus` (`[schoolId, plateNumber]`) lack uniqueness constraints.
  5. `DirectMessage` lacks composite index `@@index([conversationId, createdAt])` and `GroupPost` lacks `@@index([groupId, createdAt])` for chronological pagination.
- **Expected Behavior:** Foreign keys with `onDelete: SetNull`/`Restrict` where user IDs are referenced, tenant-scoped unique constraints, and composite chronological indexes.
- **Evidence:** `apps/api/prisma/schema.prisma#L166-L673`.
- **Business Impact:** Orphaned references on user/school deletion, duplicate grades/years/buses under concurrent requests, and slower sorting on large feeds.
- **Recommended Solution:** Add Prisma migrations for missing relations, unique constraints, and composite indexes.
- **Complexity:** Medium | **Dependencies:** Clean up any duplicate demo rows before adding unique indexes.

#### DB-03 — Non-Atomic Reads Before Writes in Financial & Invite Flows
- **Finding ID:** `DB-03` | **Module:** `finance`, `auth` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `FinanceService.recordPayment` sums existing payments *before* entering `$transaction` (`finance.service.ts:134-156`), and `AuthService` checks `inviteUsesCount` *before* entering `$transaction` (`auth.service.ts:70, 144`). Also `FinanceService.createBulkClassroomInvoices` passes an array of `create` promises into `$transaction([...])`, whereas `createMany` is single-query atomic.
- **Expected Behavior:** Perform validation sums/checks inside interactive `$transaction` (or `SELECT ... FOR UPDATE` / conditional `updateMany`) so concurrent requests cannot corrupt totals or limits.
- **Evidence:** `apps/api/src/modules/finance/finance.service.ts#L134-L174`; `apps/api/src/core/auth/auth.service.ts#L70-L116, L144-L203`.
- **Business Impact:** Double-charging or exceeding invite limits under simultaneous clicks/requests.
- **Recommended Solution:** Move payment aggregation inside `prisma.$transaction` and enforce `newTotalPaid <= invoiceAmount`.
- **Complexity:** Low | **Dependencies:** None.
