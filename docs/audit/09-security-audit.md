# 09 — Security and Data Integrity Audit

All findings below are based on static inspection of source code and schema (zero destructive exploitation performed).

---

## 1. Critical Authorization & Access Control Vulnerabilities (`P0`)

### SEC-01 — Horizontal IDOR on Student Attendance, Grades, Invoices & Transport
- **Finding ID:** `SEC-01` | **Affected Modules:** `ATTENDANCE`, `HOMEWORK`, `FINANCE`, `TRANSPORT` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** Controllers grant class-level access to `PARENT` and/or `STUDENT`, then pass `:studentProfileId` or `:classroomId` directly into Prisma queries scoped only by `schoolId`, **without verifying that the logged-in student owns `studentProfileId` or that the logged-in parent is linked via `ParentStudentLink`:**
  1. `GET /api/attendance/student/:studentProfileId` (`attendance.controller.ts:72-81`) — returns any student's attendance & behavior notes to any `STUDENT` or `PARENT` in the school.
  2. `GET /api/homework/grades/student/:studentProfileId` (`homework.controller.ts:141-147`) — returns any student's exam grades to any `STUDENT` or `PARENT` in the school.
  3. `GET /api/homework/grades/classroom/:classroomId` (`homework.controller.ts:149-155`) & `GET /api/homework/classroom/:classroomId` (`58-64`) — `STUDENT` and `PARENT` can list **every student's exam grades and homework submissions** across any classroom in the school!
  4. `GET /api/finance/invoices/student/:studentProfileId` (`finance.controller.ts:64-70`) — any `PARENT` in the school can view any student's tuition invoices and payment history.
  5. `GET /api/transport/buses` (`transport.controller.ts:29-32`, `transport.service.ts:18-42`) & `GET /api/transport/student/:studentProfileId/events` (`transport.controller.ts:90-96`) — any `STUDENT` or `PARENT` can dump **all bus riders' names, home districts, street addresses, and guardian phone numbers**, plus view any student's boarding/drop-off timestamps!
- **Expected Behavior:**
  - `STUDENT` callers must only access records matching their own `StudentProfile.id` / `classroomId` (and never other students' submissions or grades).
  - `PARENT` callers must only access `studentProfileId` (or bus/classroom records) for children linked via `ParentStudentLink` (`parentUserId === user.userId`).
  - `TEACHER` / `SUPERVISOR` callers should be restricted to their `SupervisorScope` / assigned classrooms, and `GET /transport/buses` should redact other students' PII for non-staff callers.
- **Supporting Evidence:** `apps/api/src/modules/attendance/attendance.controller.ts#L26-L81`, `homework.controller.ts#L31-L64, L141-L155`, `finance.controller.ts#L19, L64-L70`, `transport.controller.ts#L18-L32, L90-L96`, `transport.service.ts#L23-L39`.
- **Business Impact:** Severe student/minor PII exposure (home addresses, parent phone numbers, disciplinary behavior notes, grades, fee balances), violating K-12 privacy laws and enabling trivial enumeration inside any school.
- **Recommended Solution:** Create a centralized `AccessScopeService` (e.g., `assertCanAccessStudent(schoolId, userId, roles, studentProfileId)` and `assertCanAccessClassroom(...)`) and enforce it at the start of every student/classroom service method.
- **Complexity:** Medium | **Dependencies:** None.

### SEC-02 — Unauthenticated Room Authorization in WebSocket Gateway
- **Finding ID:** `SEC-02` | **Affected Modules:** `COMMUNICATION`, `GROUPS` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `CommunicationGateway.handleJoinConversation` (`communication.gateway.ts:46-51`) and `handleJoinGroup` (`53-58`) verify neither `ConversationParticipant`, `GroupMember`/`ParentStudentLink`, nor `schoolId` before executing `client.join(...)`.
- **Expected Behavior:** Validate conversation participation (`ConversationParticipant`) and group access (`GroupsService.ensureGroupAccess` or membership/parent link check + active `SchoolModule`) inside `handleJoinConversation` and `handleJoinGroup`, and reject unauthorized joins.
- **Supporting Evidence:** `apps/api/src/modules/communication/communication.gateway.ts#L46-L58`.
- **Business Impact:** Any authenticated user on the SaaS platform (even in a completely different school!) can subscribe to any `conv:<id>` or `group:<id>` Socket.IO room and eavesdrop on live private messages, posts, and comments across tenants.
- **Recommended Solution:** Inject `PrismaService` into `CommunicationGateway`, validate `client.data.userId` membership before `client.join`, and return an error acknowledgment on failure.
- **Complexity:** Low | **Dependencies:** None.

### SEC-03 — Cross-User Message Deletion & Auto-Join on `POST /groups/:groupId/read`
- **Finding ID:** `SEC-03` | **Affected Modules:** `COMMUNICATION`, `GROUPS` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:**
  - `CommunicationService.deleteMessage` (`communication.service.ts:177-193`) allows **any conversation participant** to hard-delete messages sent by the other participant (`msg.senderId !== userId` is checked in `updateMessage`, omitted in `deleteMessage`).
  - `GroupsService.markGroupRead` (`groups.service.ts:213-228`) skips `ensureGroupAccess` and runs `groupMember.upsert(... create: { groupId, userId, canPost: false })` — allowing any school user to join any private group in their school simply by calling `/read`.
  - `GroupsService.listMembers` (`groups.service.ts:352-366`) skips `ensureGroupAccess`.
- **Expected Behavior:** Only the message sender may delete (or soft-delete) their own direct message; `markGroupRead` and `listMembers` must enforce `ensureGroupAccess` and never auto-create group memberships.
- **Supporting Evidence:** `apps/api/src/modules/communication/communication.service.ts#L177-L193`; `apps/api/src/modules/groups/groups.service.ts#L213-L228, L352-L366`.
- **Business Impact:** Unauthorized entry into restricted groups and tampering/destruction of school communication records.
- **Recommended Solution:** Enforce `msg.senderId === userId` in `deleteMessage` and call `ensureGroupAccess` before `markGroupRead` / `listMembers`.
- **Complexity:** Low | **Dependencies:** None.

### SEC-04 — Safeguarding Breach: Unrestricted School-Wide Contact Discovery
- **Finding ID:** `SEC-04` | **Affected Modules:** `COMMUNICATION` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `CommunicationService.listContacts` (`communication.service.ts:24-43`) returns all active users in the school (admins, teachers, parents, students) to everyone, and `startOrGetConversation` permits any user to DM any other user in the school.
- **Expected Behavior:** Students and parents should only discover/message authorized contacts (e.g., school administration and their/their child's teachers), not arbitrary students or other families.
- **Supporting Evidence:** `apps/api/src/modules/communication/communication.service.ts#L24-L43, L77-L92`.
- **Business Impact:** Child safety/harassment exposure and violation of school communication policies.
- **Recommended Solution:** Implement role-aware contact filtering in `listContacts` and policy validation in `startOrGetConversation`.
- **Complexity:** Medium | **Dependencies:** None.

---

## 2. Authentication, Session & Credential Security (`P0`–`P1`)

### SEC-05 — Hardcoded Fallback JWT Secrets & No User-Status Re-Verification
- **Finding ID:** `SEC-05` | **Affected Modules:** `auth`, `CommunicationGateway` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:**
  1. `auth.module.ts:12`, `jwt.strategy.ts:12`, and `communication.gateway.ts:33` all fall back to `'dev-school-saas-super-secret-key'` if `process.env.JWT_SECRET` is unset.
  2. `JwtStrategy.validate` (`jwt.strategy.ts:16-28`) blindly trusts the decoded JWT without checking `User.isActive` in DB. Combined with 7-day tokens (`JWT_EXPIRES_IN="7d"`), suspended/fired staff or deactivated students retain API and WebSocket access for up to 7 days.
- **Expected Behavior:** Fail fast at application startup if `JWT_SECRET` is missing in production; verify active user status (via DB or short-lived access tokens + refresh token rotation + revocation check).
- **Supporting Evidence:** `apps/api/src/core/auth/auth.module.ts#L12`, `apps/api/src/core/auth/jwt.strategy.ts#L12-L28`, `apps/api/src/modules/communication/communication.gateway.ts#L33`, `apps/api/.env.example#L2`.
- **Business Impact:** Token forgery if `JWT_SECRET` is misconfigured in production; fired/suspended staff retain access up to 7 days.
- **Recommended Solution:** Throw on missing `JWT_SECRET` when `NODE_ENV=production`, reduce access token TTL (e.g. `15m`–`1h` with refresh tokens), and check `user.isActive` (cached or DB lookup) in `JwtStrategy.validate`.
- **Complexity:** Medium | **Dependencies:** Refresh token endpoint + client interceptor.

### SEC-06 — Plaintext Password Storage, API Exposure & CSV Injection
- **Finding ID:** `SEC-06` | **Affected Modules:** `school-admin`, `admin-web` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:**
  1. `User.initialPassword` and `StudentProfile.initialPassword` store plaintext passwords in MySQL and are overwritten with new plaintext passwords on reset (`school-admin.service.ts:614, 740, 819, 847, 972, 1106`).
  2. `listStaff`, `listParents`, and `listStudents` send `initialPassword` to the browser, and `dashboard/page.tsx:541` + `StaffPanel.tsx:72` export plaintext passwords into CSV files.
  3. `exportToCsv` (`apps/admin-web/src/lib/csv.ts:4-11`) wraps values in quotes without neutralizing spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) — allowing CSV Formula Injection when admins open exported student/staff/homework/finance CSVs in Excel!
  4. `login/page.tsx` and `LoginScreen.tsx` expose hardcoded demo accounts/passwords unconditionally.
- **Expected Behavior:** Never store plaintext passwords (`initialPassword` removed); show temporary passwords once on creation/reset with mandatory `mustChangePassword: true`; sanitize CSV cells starting with `=`, `+`, `-`, `@`; gate demo login buttons strictly behind dev flags.
- **Supporting Evidence:** `apps/api/prisma/schema.prisma#L100, L255`; `apps/admin-web/src/lib/csv.ts#L4-L11`; `apps/admin-web/src/app/dashboard/page.tsx#L541`; `apps/admin-web/src/components/features/staff/StaffPanel.tsx#L72`.
- **Business Impact:** Credential compromise via DB/API/CSV exposure, and potential client-side Excel execution via malicious student names/homework answers.
- **Recommended Solution:** Remove `initialPassword` columns, enforce `mustChangePassword` flows, prefix dangerous CSV leading characters with `'`, and gate demo quick-fill buttons.
- **Complexity:** Medium | **Dependencies:** Onboarding UX adjustment for printable slip right at creation time.

### SEC-07 — Missing Brute-Force Protection, Input Validation Gaps & CORS/Storage Hardening
- **Finding ID:** `SEC-07` | **Affected Modules:** `main.ts`, `auth`, `communication`, `groups`, `admin-web` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:**
  1. **No rate limiting:** `/auth/login`, `/auth/activate-parent`, and `/auth/link-child` allow unlimited guesses (especially critical since invite codes like `PAR-1010` or 6-hex-char `PAR-XXXXXX` are brute-forceable if unthrottled).
  2. **ValidationPipe bypasses via inline DTO types:** `CommunicationController.updateMessage` (`@Body() dto: { content: string }`), `GroupsController.updateMemberPermission` (`{ canPost: boolean }`), `GroupsController.updateGroup`, and `GroupsController.updatePost` lack DTO classes with `class-validator` decorators — e.g., sending `{}` to `PATCH /communication/messages/:id` triggers `Cannot read properties of undefined (reading 'trim')` (`500`).
  3. **Permissive CORS & localStorage JWT:** `main.ts:10-13` sets `origin: true, credentials: true`, while `admin-web` stores JWTs in `localStorage` (exposed to any XSS script).
  4. **XSS Risk Check (`print.ts`):** Reviewed `apps/admin-web/src/lib/print.ts` — confirmed `escapeHtml()` is properly used for printed HTML fields (`Positive security note`).
- **Expected Behavior:** Rate limit auth endpoints (`@nestjs/throttler`), replace all inline `@Body()` types with validated DTO classes, restrict `CORS` origins via `CORS_ORIGINS` env var, and add security headers (Helmet).
- **Supporting Evidence:** `apps/api/src/main.ts#L10-L21`, `apps/api/src/modules/communication/communication.controller.ts#L104`, `apps/api/src/modules/groups/groups.controller.ts#L107, L168, L200`, `apps/admin-web/src/lib/api.ts#L25-L41`.
- **Business Impact:** Automated credential/invite-code guessing, 500 crashes from malformed bodies, and overly broad cross-origin access.
- **Recommended Solution:** Add `@nestjs/throttler` + `helmet`, create `UpdateMessageDto` / `UpdateGroupDto` / `UpdatePostDto` / `UpdateMemberPermissionDto`, and configure `CORS_ORIGINS` env var.
- **Complexity:** Low–Medium | **Dependencies:** None.
