# 12 — Prioritized Implementation Roadmap

A realistic, phased roadmap moving `school-saas` from **Prototype / Early MVP** to a **Secure, Reliable, Production-Ready SaaS Product**.

---

## Phase A — Critical Fixes (Must Complete Before Any Real Users / Pilot) — `P0`

| # | Work Item | Ref IDs | Est. Effort |
| :---: | :--- | :--- | :---: |
| 1 | **Enforce ownership & `ParentStudentLink` scoping** across `attendance`, `homework`, `finance`, and `transport` endpoints (`AccessScopeService`). Redact other riders' PII from `GET /transport/buses`. | `SEC-01`, `MOD-ATT-01`, `MOD-HW-01`, `MOD-FIN-01`, `MOD-TRN-01` | 2–3 days |
| 2 | **Lock down WebSocket room joins** (`handleJoinConversation`, `handleJoinGroup`) with DB membership & `schoolId` verification. | `SEC-02` | 0.5 day |
| 3 | **Fix `COMMUNICATION` & `GROUPS` authorization flaws:** restrict `deleteMessage` to `senderId === userId`, require `ensureGroupAccess` in `markGroupRead` and `listMembers`, stop auto-enrolling callers on `/read`, and enforce contact-policy matrix in `listContacts` / `startOrGetConversation`. | `SEC-03`, `SEC-04`, `DOM-05`, `MOD-GRP-02`, `MOD-COM-02` | 2 days |
| 4 | **Eliminate hardcoded JWT fallback secrets & verify `User.isActive`**, add rate limiting (`@nestjs/throttler`), restrict `CORS_ORIGINS`, remove demo quick-fill accounts from prod builds, and neutralize CSV formula injection (`csv.ts`). | `SEC-05`, `SEC-06`, `SEC-07`, `UX-MOB-03` | 1.5 days |
| 5 | **Remove plaintext `initialPassword` storage & exports**, enforce `mustChangePassword` flow on web and mobile, and add Change Password UI in mobile app. | `DB-01`, `SEC-06`, `UX-MOB-01` | 2 days |
| 6 | **Fix broken mobile chat & bus flows:** fix `contact.userId` in `ChatScreen.tsx`, fix `res.outsideWorkHoursReply`, add `Academic Year` creation UI in `AcademicStructurePanel`, and wire `bus.trip_event` listener in `CommunicationService`. | `GAP-01`, `GAP-07`, `GAP-08`, `MOD-COM-01`, `MOD-TRN-02`, `UX-WEB-02` | 1.5 days |

---

## Phase B — Essential Missing Features (Required for Pilot School Adoption) — `P1`

| # | Work Item | Ref IDs | Est. Effort |
| :---: | :--- | :--- | :---: |
| 7 | **Automated API Security & Regression Test Suite:** add Jest + Supertest suite covering IDOR checks, WebSocket auth, finance invariants, rollover, and run in CI against MySQL. | `Production Readiness` | 3–4 days |
| 8 | **Mobile Session Persistence, Notification Read/Routing & Push Delivery:** persist JWT with `expo-secure-store`, replace 8s polling with root Socket.IO listener + `AppState`, add tap-to-mark-read on `NotificationsScreen`, wire `DeviceToken` + Expo Push / FCM, and decouple core notifications from `COMMUNICATION` module gate. | `GAP-02`, `GAP-03`, `ARCH-02`, `UX-MOB-01`, `UX-MOB-02` | 3–4 days |
| 9 | **Finance Ledger Hardening:** move payment sum inside `$transaction`, block overpayments, add payment void/refund + invoice cancel statuses (replace destructive delete), persist `OVERDUE` status, and fix RTL minus formatting (`350-`). | `DOM-03`, `DB-03`, `MOD-FIN-02`, `MOD-FIN-03`, `UX-WEB-03` | 2–3 days |
| 10 | **Configurable School Week & Timezone:** move hardcoded Sat–Wed arrays (`TimetablePanel`, `AttendancePanel`, `AcademicScreen`, `StudentSummaryScreen`) to per-school `workingDaysJson` + `timezone`, fixing `isOutsideWorkHours` UTC/local drift. | `DOM-01`, `MOD-COM-03` | 2 days |
| 11 | **Attendance & Homework Correctness:** stop duplicate `student.absent` alerts on roll-call re-save, enforce teacher/supervisor classroom scoping, validate `score <= maxScore` and homework classroom/deadline/graded locks, and link `Homework`/`ExamGrade` to `Subject` + `AcademicYear`. | `DOM-04`, `MOD-ATT-02`, `MOD-ATT-03`, `MOD-HW-02`, `MOD-HW-03` | 2–3 days |
| 12 | **Admin & Role Completeness:** expose Transport tab to `SUPERVISOR` + add `supervisorUserId` selector & trip logs; allow editing `SupervisorScope` and unlinking parents; sync `Group.classroomId` / `SupervisorScope` during year rollover; add Teacher Chat Settings UI; fix mobile `App.tsx` Finance 403 / `GroupsScreen` post order; add `ConfirmDialog` to all delete buttons. | `GAP-05`, `GAP-06`, `GAP-09`, `MOD-ADM-01`, `MOD-GRP-01`, `MOD-TRN-03`, `UX-WEB-04` | 3 days |

---

## Phase C — Workflow & Usability Improvements — `P1`–`P2`

| # | Work Item | Ref IDs | Est. Effort |
| :---: | :--- | :--- | :---: |
| 13 | **Responsive Web Polish & Accessibility:** fix `862px` sidebar/timetable squeezing and double scrollbars (`AppShell`, `TimetablePanel`), fix `document.dir` + button semantics on Expo Web, add bottom padding above tab bar. | `UX-WEB-01`, `UX-MOB-02` | 1.5 days |
| 14 | **Real-Time Consistency & Richer Messaging:** emit WebSocket events for message/post/comment edits & deletes, preserve `rawQuote` on web edits, add member mute/unmute UI, add unread conversation counters (`lastReadAt`), and preserve quotes when editing 1-on-1 messages on mobile. | `MOD-GRP-03`, `GAP` list | 2 days |
| 15 | **Parent Excuse Requests & RFC-4180 CSV Parser:** allow parents to submit absence excuses for admin approval, and fix comma-quoted CSV parsing in `BulkImportStudentsPanel`. | `DOM-02`, `REC-02` | 2 days |
| 16 | **Audit Trail (`AuditLog`):** record immutable audit events for grade changes, financial mutations, attendance edits, role/password resets, and message/post deletions. | `DOM-07` | 2 days |

---

## Phase D — Technical & Scalability Improvements — `P1`–`P2`

| # | Work Item | Ref IDs | Est. Effort |
| :---: | :--- | :--- | :---: |
| 17 | **Database Integrity & Pagination:** add missing FKs (`ExamGrade -> School`, `recordedById -> User`, etc.), unique keys (`AcademicYear`, `Subject`, `Bus`, `ExamGrade`), composite message/post indexes, and server-side pagination across list endpoints. | `ARCH-03`, `DB-02` | 3 days |
| 18 | **Refactor Monoliths & Shared Logic:** split `school-admin.service.ts` and `dashboard/page.tsx` (remove dead code), extract shared `splitReplyMessage` / `stripReplyPrefix` into `@school-saas/shared`, and replace inline controller `@Body()` types with DTO classes. | `ARCH-01`, `SEC-07` | 2 days |
| 19 | **Observability, Backups & Multi-School Switcher:** add `/api/health`, structured logging (Pino), automated encrypted MySQL backups, and a school switcher in `admin-web` & `app` for multi-school staff. | `ARCH-04`, `11-production-readiness` | 2 days |

---

## Phase E — Advanced Competitive Features — `P2`

| # | Work Item | Ref IDs | Est. Effort |
| :---: | :--- | :--- | :---: |
| 20 | **Object Storage & File Attachments:** S3/Cloudflare R2 presigned uploads for homework instructions, student photo/PDF submissions, channel media, and direct-chat documents. | `REC-03` | 3–4 days |
| 21 | **Mobile Teacher & Bus Supervisor Modes:** mobile quick roll-call screen for teachers and route boarding checklist for bus supervisors. | `REC-06` | 3–4 days |
| 22 | **Per-Period Attendance & Timetable Constraints:** optional slot-based attendance tied to `TimetableSlot` + backend teacher/room conflict enforcement. | `DOM-02` | 3 days |

---

## Phase F — Long-Term Product Development — `P3`

| # | Work Item | Ref IDs | Est. Effort |
| :---: | :--- | :--- | :---: |
| 23 | **Full Tuition Engine & Payment Gateway:** fee plans, installment auto-generation, sibling discounts, VAT/invoicing compliance, and regional payment gateway integration (Moyasar/HyperPay/Stripe). | `DOM-03`, `REC-04` | 1–2 weeks |
| 24 | **SaaS Billing & Tenant Governance:** `School.isActive` suspension UI, trial `expiresAt` automation, Super Admin MRR/usage analytics, and Redis Socket.IO adapter for horizontal scaling. | `DOM-06`, `REC-07`, `11-production-readiness` | 1 week |
| 25 | **Weighted Gradebooks, Official Transcripts & Admissions CRM:** weighted grading formulas, multi-term transcripts/certificates, and online admissions/registration forms. | `DOM-04`, `03-business-and-domain-analysis` | 2+ weeks |
