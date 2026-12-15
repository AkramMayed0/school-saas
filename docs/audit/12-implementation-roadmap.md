# 12 — Prioritized Implementation Roadmap

Actionable bug, security, and technical items from the system audit are tracked as **GitHub Issues** (`#1`–`#16`) under [Milestones](https://github.com/AkramMayed0/school-saas/milestones). When opening a Pull Request, reference the issue number (e.g., `Closes #1`) so GitHub closes it automatically on merge.

---

## Phase A — Critical Fixes (Must Complete Before Any Real Users / Pilot) — `P0`

| # | Work Item | Ref IDs | GitHub Issue | Est. Effort |
| :---: | :--- | :--- | :---: | :---: |
| 1 | **Enforce ownership & `ParentStudentLink` scoping** across `attendance`, `homework`, `finance`, and `transport` endpoints (`AccessScopeService`). Redact other riders' PII from `GET /transport/buses`. | `SEC-01`, `MOD-ATT-01`, `MOD-HW-01`, `MOD-FIN-01`, `MOD-TRN-01` | [#1](https://github.com/AkramMayed0/school-saas/issues/1) | 2–3 days |
| 2 | **Lock down WebSocket room joins** (`handleJoinConversation`, `handleJoinGroup`) with DB membership & `schoolId` verification. | `SEC-02` | [#2](https://github.com/AkramMayed0/school-saas/issues/2) | 0.5 day |
| 3 | **Fix `COMMUNICATION` & `GROUPS` authorization flaws:** restrict `deleteMessage` to `senderId === userId`, require `ensureGroupAccess` in `markGroupRead` and `listMembers`, stop auto-enrolling callers on `/read`, and enforce contact-policy matrix in `listContacts` / `startOrGetConversation`. | `SEC-03`, `SEC-04`, `DOM-05`, `MOD-GRP-02`, `MOD-COM-02` | [#3](https://github.com/AkramMayed0/school-saas/issues/3) | 2 days |
| 4 | **Eliminate hardcoded JWT fallback secrets & verify `User.isActive`**, add rate limiting (`@nestjs/throttler`), restrict `CORS_ORIGINS`, remove demo quick-fill accounts from prod builds, and neutralize CSV formula injection (`csv.ts`). | `SEC-05`, `SEC-06`, `SEC-07`, `UX-MOB-03` | [#4](https://github.com/AkramMayed0/school-saas/issues/4) | 1.5 days |
| 5 | **Remove plaintext `initialPassword` storage & exports**, enforce `mustChangePassword` flow on web and mobile, and add Change Password UI in mobile app. | `DB-01`, `SEC-06`, `UX-MOB-01` | [#5](https://github.com/AkramMayed0/school-saas/issues/5) | 2 days |
| 6 | **Fix broken mobile chat & bus/onboarding flows:** fix `contact.userId` in `ChatScreen.tsx`, fix `res.outsideWorkHoursReply`, and add `Academic Year` creation UI in `AcademicStructurePanel`. | `GAP-07`, `GAP-08`, `UX-WEB-02` | [#14](https://github.com/AkramMayed0/school-saas/issues/14) | 1.5 days |

---

## Phase B — Essential Missing Features (Required for Pilot School Adoption) — `P1`

| # | Work Item | Ref IDs | GitHub Issue | Est. Effort |
| :---: | :--- | :--- | :---: | :---: |
| 7 | **Wire `bus.trip_event` notifications, Expo/FCM push pipeline & decouple notification gate:** add `bus.trip_event` listener, implement push delivery via `DeviceToken`, and move `/notifications` & `/device-tokens` out of `COMMUNICATION` module gate. | `GAP-01`, `GAP-02`, `GAP-03` | [#6](https://github.com/AkramMayed0/school-saas/issues/6) | 2–3 days |
| 8 | **Automated API Security & Regression Test Suite:** add Jest + Supertest suite covering IDOR checks, WebSocket auth, finance invariants, rollover, and run in CI against PostgreSQL. | `QA` | [#7](https://github.com/AkramMayed0/school-saas/issues/7) | 3–4 days |
| 9 | **Mobile Session Persistence, Notification Read/Routing & Socket Root Listener:** persist JWT with `expo-secure-store`, replace 8s polling with root Socket.IO listener + `AppState`, add tap-to-mark-read on `NotificationsScreen`. | `ARCH-02`, `UX-MOB-01`, `UX-MOB-02` | [#15](https://github.com/AkramMayed0/school-saas/issues/15) | 2–3 days |
| 10 | **Finance Ledger Hardening:** move payment sum inside `$transaction`, block overpayments, add payment void/refund + invoice cancel statuses (replace destructive delete), persist `OVERDUE` status, and fix RTL minus formatting (`350-`). | `DOM-03`, `DB-03`, `MOD-FIN-02`, `MOD-FIN-03`, `UX-WEB-03` | [#8](https://github.com/AkramMayed0/school-saas/issues/8) | 2–3 days |
| 11 | **Configurable School Week & Timezone:** move hardcoded Sat–Wed arrays (`TimetablePanel`, `AttendancePanel`, `AcademicScreen`, `StudentSummaryScreen`) to per-school `workingDaysJson` + `timezone`, fixing `isOutsideWorkHours` UTC/local drift and adding Teacher Chat Hours UI. | `DOM-01`, `MOD-COM-03` | [#9](https://github.com/AkramMayed0/school-saas/issues/9) | 2 days |
| 12 | **Attendance & Homework Correctness:** stop duplicate `student.absent` alerts on roll-call re-save, enforce teacher/supervisor classroom scoping, validate `score <= maxScore` and homework classroom/deadline/graded locks, and link `Homework`/`ExamGrade` to `Subject` + `AcademicYear`. | `DOM-04`, `MOD-ATT-02`, `MOD-ATT-03`, `MOD-HW-02`, `MOD-HW-03` | [#10](https://github.com/AkramMayed0/school-saas/issues/10) | 2–3 days |
| 13 | **Admin & Role Completeness:** expose Transport tab to `SUPERVISOR` + add `supervisorUserId` selector & trip logs; allow editing `SupervisorScope` and unlinking parents; sync `Group.classroomId` / `SupervisorScope` during year rollover; fix mobile `App.tsx` Finance 403 / `GroupsScreen` post order; add `ConfirmDialog` to all delete buttons. | `GAP-05`, `GAP-06`, `GAP-09`, `MOD-ADM-01`, `MOD-GRP-01`, `MOD-TRN-03`, `UX-WEB-04` | [#11](https://github.com/AkramMayed0/school-saas/issues/11) | 3 days |

---

## Phase C — Workflow & Usability Improvements — `P1`–`P2`

| # | Work Item | Ref IDs | GitHub Issue | Est. Effort |
| :---: | :--- | :--- | :---: | :---: |
| 14 | **Responsive Web Polish & Accessibility:** fix `862px` sidebar/timetable squeezing and double scrollbars (`AppShell`, `TimetablePanel`), fix `document.dir` + button semantics on Expo Web, add bottom padding above tab bar. | `UX-WEB-01`, `UX-MOB-02` | [#12](https://github.com/AkramMayed0/school-saas/issues/12) | 1.5 days |
| 15 | **Real-Time Consistency & Richer Messaging:** emit WebSocket events for message/post/comment edits & deletes, preserve `rawQuote` on web edits, add member mute/unmute UI, add unread conversation counters (`lastReadAt`), and preserve quotes when editing 1-on-1 messages on mobile. | `MOD-GRP-03` | [#16](https://github.com/AkramMayed0/school-saas/issues/16) | 2 days |
| 16 | **Parent Excuse Requests & RFC-4180 CSV Parser:** allow parents to submit absence excuses for admin approval, and fix comma-quoted CSV parsing in `BulkImportStudentsPanel`. | `DOM-02`, `REC-02` | — | 2 days |

---

## Phase D — Technical & Scalability Improvements — `P1`–`P2`

| # | Work Item | Ref IDs | GitHub Issue | Est. Effort |
| :---: | :--- | :--- | :---: | :---: |
| 17 | **Database Integrity, AuditLog, Pagination, Healthcheck & Refactoring:** add `AuditLog`, missing FKs/uniques, chronological composite indexes, server-side pagination, `/api/health`, structured logging, split `SchoolAdminService` / `dashboard/page.tsx`, and share reply helpers in `@school-saas/shared`. | `DOM-07`, `ARCH-01`, `ARCH-03`, `ARCH-04`, `DB-02` | [#13](https://github.com/AkramMayed0/school-saas/issues/13) | 4–5 days |

---

## Phase E — Advanced Competitive Features — `P2`

| # | Work Item | Ref IDs | Est. Effort |
| :---: | :--- | :--- | :---: |
| 18 | **Object Storage & File Attachments:** S3/Cloudflare R2 presigned uploads for homework instructions, student photo/PDF submissions, channel media, and direct-chat documents. | `REC-03` | 3–4 days |
| 19 | **Mobile Teacher & Bus Supervisor Modes:** mobile quick roll-call screen for teachers and route boarding checklist for bus supervisors. | `REC-06` | 3–4 days |
| 20 | **Per-Period Attendance & Timetable Constraints:** optional slot-based attendance tied to `TimetableSlot` + backend teacher/room conflict enforcement. | `DOM-02` | 3 days |

---

## Phase F — Long-Term Product Development — `P3`

| # | Work Item | Ref IDs | Est. Effort |
| :---: | :--- | :--- | :---: |
| 21 | **Full Tuition Engine & Payment Gateway:** fee plans, installment auto-generation, sibling discounts, VAT/invoicing compliance, and regional payment gateway integration (Moyasar/HyperPay/Stripe). | `DOM-03`, `REC-04` | 1–2 weeks |
| 22 | **SaaS Billing & Tenant Governance:** `School.isActive` suspension UI, trial `expiresAt` automation, Super Admin MRR/usage analytics, and Redis Socket.IO adapter for horizontal scaling. | `DOM-06`, `REC-07` | 1 week |
| 23 | **Weighted Gradebooks, Official Transcripts & Admissions CRM:** weighted grading formulas, multi-term transcripts/certificates, and online admissions/registration forms. | `DOM-04` | 2+ weeks |
