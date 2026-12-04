# 03 — Business and Domain Analysis

## 1. Industry Context & Positioning

`school-saas` targets **private and semi-private K-12 schools** (specifically aligned with MENA/Arabic private school workflows: tuition billing, school bus supervision, parent privacy via invite codes without phone number exposure, and Telegram/WhatsApp-familiar messaging).

In the K-12 software landscape, established solutions fall into two archetypes:
- **Enterprise SIS Platforms** (e.g., **PowerSchool**, **Infinite Campus**, **Noor/Classera** regionally): excel at multi-year student records, transcript calculation, master scheduling, attendance codes, fee ledgers, regulatory compliance, and strict RBAC.
- **Family Engagement Platforms** (e.g., **ClassDojo**, **Remind**, **Seesaw**): excel at low-friction parent onboarding, positive behavior reinforcement, translated/guarded teacher-parent messaging with quiet hours, and push notifications.

`school-saas` attempts to combine **both** in one lightweight modular SaaS. Currently, its **engagement shell** is ahead of its **administrative/SIS core**, creating friction wherever real school operations require auditability, policy controls, exceptions, or reversals.

---

## 2. Verified Strengths vs. Industry Expectations

| Capability | Codebase Reality (Verified) | Industry Benchmark |
| :--- | :--- | :--- |
| **Privacy-First Parent Onboarding** | `parentInviteCode` (`PAR-xxxx`) lets parents create accounts and link siblings across schools without exposing teacher/parent phone numbers (`auth.service.ts:52-206`). | Matches ClassDojo's parent-code model; strong differentiator in MENA schools. |
| **Teacher Quiet Hours** | `TeacherChatSettings` stores work days, hours, and custom auto-reply (`communication.service.ts:275-285`). | Aligned with Remind / ClassDojo quiet-hours expectations (though mobile display & timezone handling have bugs). |
| **Telegram-Style Channels** | Broadcast-only posts by default (`canPost`), pinned banner, comment locking, reply quotes. | Well suited to how regional schools already communicate via Telegram/WhatsApp. |
| **Academic Rollover Wizard** | Copies classrooms, promotes active students by `Grade.order`, graduates final grade, records `StudentEnrollment`, supports repeater exclusions (`school-admin.service.ts:303-496`). | Rare in early MVPs and genuinely valuable, though missing timetable/group/supervisor carryover and rollback. |

---

## 3. Domain Gaps, Incorrect Assumptions & Adoption Blockers

### DOM-01 — Fixed School Week Conflict (Sat–Wed vs. Sun–Thu vs. Mon–Fri)
- **Finding ID:** `DOM-01` | **Module:** Academic, Attendance, Communication | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `TimetablePanel.tsx:31`, `AttendancePanel.tsx:62`, `AcademicScreen.tsx:46`, and `StudentSummaryScreen.tsx:5` hardcode a **Saturday–Wednesday** 5-day school week (`0=Sat..4=Wed`). Meanwhile, `TeacherChatSettings` (`schema.prisma:404`, `communication.service.ts:301`) defaults `workDays` to `[0, 1, 2, 3, 4]` using JavaScript `Date.getDay()` where `0=Sunday..4=Thursday`.
- **Expected Behavior:** Each `School` tenant should configure its weekend/working days (e.g., Sun–Thu for Saudi/Gulf schools, Sat–Wed for some MENA schools, Mon–Fri for international schools) and timezone (`Asia/Riyadh`, etc.).
- **Evidence:** `apps/admin-web/src/components/features/timetable/TimetablePanel.tsx#L31-L32`, `apps/admin-web/src/components/features/modules/AttendancePanel.tsx#L62-L73`, `apps/api/prisma/schema.prisma#L237`, `apps/api/prisma/schema.prisma#L404`.
- **Business Impact:** In Saudi/Gulf schools (the primary target reflected in `seed.ts` names/districts), Thursday classes cannot be scheduled or marked in Attendance/Timetable, while Saturday (a weekend day) appears as the first school day!
- **Recommended Solution:** Add `workingDaysJson` and `timezone` on `School`; standardize all `dayOfWeek` values on JS `0=Sun..6=Sat` and render day headers dynamically from school settings.
- **Complexity:** Medium | **Dependencies:** Database migration + timetable/attendance UI refactor.

### DOM-02 — Daily-Only Attendance Cannot Support Subject/Period Tracking or Excuse Workflows
- **Finding ID:** `DOM-02` | **Module:** `ATTENDANCE` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `AttendanceRecord` enforces `@@unique([studentProfileId, date])` (`schema.prisma:511`). Only one daily status can exist per student per day; parents cannot submit absence excuses or medical attachments; staff cannot view/manage a school-wide daily absence report across all classrooms in one view.
- **Expected Behavior:** Support optional per-period/subject attendance (especially for middle/high school where skipping a single class happens), a parent-submitted excuse request (`PENDING -> APPROVED/REJECTED`) that automatically updates `AttendanceRecord` to `EXCUSED`, and a cross-school daily absence dashboard for Vice Principals/Supervisors.
- **Evidence:** `apps/api/prisma/schema.prisma#L496-L513`, `apps/api/src/modules/attendance/attendance.service.ts#L44-L66`.
- **Business Impact:** Middle and high schools require period-level attendance, and administrative staff spend significant daily time collecting paper/WhatsApp absence excuses from parents.
- **Recommended Solution:** Introduce `ExcuseRequest` model linked to `AttendanceRecord`, add nullable `timetableSlotId` to `AttendanceRecord` (changing uniqueness to conditional/composite), and add a school-wide daily absence summary endpoint.
- **Complexity:** High | **Dependencies:** `TimetableSlot` linkage, file attachment support.

### DOM-03 — Finance Ledger Lacks Accounting Controls, Refunds, Discounts & Fee Plans
- **Finding ID:** `DOM-03` | **Module:** `FINANCE` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `FeeInvoice` is a flat single-line bill (`title`, `amount`, `dueDate`). There is no invoice numbering sequence, no academic year link, no fee categories (tuition, bus, books, uniform), no sibling/scholarship discounts, no tax/VAT field, no refund or payment void/cancellation workflow (`FeePayment` has no `DELETE` or `VOID` status), and `InvoiceStatus.OVERDUE` is never persisted by the backend (`finance.service.ts:73-78, 149-154`).
- **Expected Behavior:** Immutable financial ledger rules: sequential receipt/invoice numbers, void/credit-note/refund entries instead of hard-deleting invoices (`DELETE /finance/invoices/:id` currently cascades and wipes payment history!), discount/waiver support, automated overdue status transitions + parent reminders, and academic-year scoping.
- **Evidence:** `apps/api/prisma/schema.prisma#L640-L673`, `apps/api/src/modules/finance/finance.service.ts#L62-L174`.
- **Business Impact:** Private school accountants cannot reconcile cash drawers, reverse a cashier typo without deleting the whole invoice and losing prior payment receipts, apply sibling discounts, or export tax-compliant statements.
- **Recommended Solution:** Replace hard `DELETE` on paid/partially paid invoices with `CANCELLED`/`VOID` statuses, add `FeePayment.status` (`POSTED`, `VOIDED`, `REFUNDED`) + reversal reasons, add `discountAmount` and `academicYearId` on `FeeInvoice`, and add a scheduled/computed `OVERDUE` check + reminder trigger.
- **Complexity:** High | **Dependencies:** Audit logging (`AuditLog`), notification triggers.

### DOM-04 — Grading & Homework Are Disconnected from Academic Structure & Report Cards
- **Finding ID:** `DOM-04` | **Module:** `HOMEWORK` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `ExamGrade.subjectName` and `ExamGrade.term` are free-text strings (`schema.prisma:573-574`) decoupled from the `Subject` and `AcademicYear` tables. `Homework` has no `subjectId` at all (`schema.prisma:535-551`), and `HomeworkPanel.tsx:71-86` hardcodes 7 Arabic subjects (`SUBJECT_PRESETS_AR`) and 4 terms (`TERM_PRESETS_AR`), ignoring the school's actual `Subject` catalog created in `TimetablePanel`.
- **Expected Behavior:** Link `Homework` and `ExamGrade` to `Subject` and `AcademicYear` (plus configurable `AssessmentTerm` / grading weights), aggregate weighted final grades, and support official term report card generation per `AcademicYear`.
- **Evidence:** `apps/api/prisma/schema.prisma#L218-L228, L535-L583`, `apps/admin-web/src/components/features/modules/HomeworkPanel.tsx#L71-L86`.
- **Business Impact:** Schools with custom subjects (e.g., French, Physics, Robotics) cannot select them in Homework/Gradebook without code changes or string mismatches; averages in `AcademicScreen.tsx:81-86` naively sum raw points across all terms and subjects regardless of weight.
- **Recommended Solution:** Add `subjectId` and `academicYearId` foreign keys to `Homework` and `ExamGrade`; create `GradingTerm` / weight configuration per school; populate Homework/Gradebook dropdowns dynamically from `/school-admin/subjects`.
- **Complexity:** Medium | **Dependencies:** DB migration, `StudentDetailDrawer` printable report card update.

### DOM-05 — Uncontrolled Contact Directory Violates School Safeguarding Policies
- **Finding ID:** `DOM-05` | **Module:** `COMMUNICATION` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `CommunicationService.listContacts` (`communication.service.ts:24-43`) returns **every active member of the school**—admins, teachers, parents, and students—and `startOrGetConversation` allows any member to start a 1-on-1 chat with any other member.
- **Expected Behavior:** Industry-standard school communication tools (ClassDojo, Remind) enforce **role-based messaging policies**: students cannot privately DM other students or unrelated parents; parents cannot DM other parents or random teachers outside their child's classrooms/administration unless explicitly permitted by school policy; staff-to-student/parent chats are auditable.
- **Evidence:** `apps/api/src/modules/communication/communication.service.ts#L24-L43, L77-L92`.
- **Business Impact:** Major student safeguarding and harassment risk (student-to-student unmonitored private chat, parent-to-parent or parent-to-other-student contact), which will cause schools and regulators to reject adoption immediately.
- **Recommended Solution:** Enforce server-side contact visibility matrix in `listContacts` and `startOrGetConversation` (e.g., `PARENT` -> child's homeroom/timetable teachers + school admin/VP/scoped supervisor; `STUDENT` -> school admin/teachers in their classroom if allowed; configurable per-school messaging policy).
- **Complexity:** Medium | **Dependencies:** `TimetableSlot.teacherUserId` cleanup.

### DOM-06 — Missing SaaS Billing, Subscription Enforcement & Tenant Lifecycle Management
- **Finding ID:** `DOM-06` | **Module:** Core Tenants (`super-admin`) | **Priority:** `P2` | **Classification:** `Improvement` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** `ModuleDefinition.monthlyPrice` and `SchoolModule.expiresAt` exist in `schema.prisma:72,83`, but `TenantsController` only supports listing schools, creating schools, and flipping `isActive` (`tenants.controller.ts:18-37`). There is no UI or API to suspend/reactivate a school (`School.isActive`), edit school details, set `expiresAt` trial/renewal dates, track platform invoices, or show MRR/usage analytics to the Super Admin.
- **Expected Behavior:** SaaS owner needs tenant suspension, trial/subscription expiration controls, module price editing, and revenue/activity dashboards.
- **Evidence:** `apps/api/src/core/tenants/tenants.controller.ts#L18-L37`, `apps/api/src/core/tenants/tenants.service.ts#L107-L129`, `apps/admin-web/src/app/super-admin/page.tsx#L347-L446`.
- **Business Impact:** Platform operator cannot suspend non-paying schools or manage subscription renewals through the UI.
- **Recommended Solution:** Add `PATCH /tenants/schools/:schoolId` (name, active status, logo) and `expiresAt` input on `ToggleSchoolModuleDto`, plus a platform revenue/expiry summary on `/super-admin`.
- **Complexity:** Medium | **Dependencies:** None.

### DOM-07 — Missing Automated Parent/Admin Reporting, Audit Logs & Export Controls
- **Finding ID:** `DOM-07` | **Module:** Cross-Cutting | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** No `AuditLog` model exists anywhere in `schema.prisma`. Operations like editing grades, deleting invoices, resetting passwords, changing roles, deleting messages/posts, or modifying attendance leave zero trace of *who* changed *what* and *when* (only `recordedById` on creation of attendance/behavior/grades/payments).
- **Expected Behavior:** Regulatory and administrative accountability in schools requires an immutable audit trail for grade modifications, financial actions, attendance overrides, and permission/password changes.
- **Evidence:** Full scan of `apps/api/prisma/schema.prisma` (lines 1–673) and all `apps/api/src/**` controllers/services.
- **Business Impact:** Impossible to investigate grade tampering, deleted fee records, or unauthorized admin changes.
- **Recommended Solution:** Add an `AuditLog` table (`schoolId`, `actorUserId`, `action`, `entityType`, `entityId`, `beforeJson`, `afterJson`, `ipAddress`, `createdAt`) invoked inside Prisma transactions for sensitive mutations.
- **Complexity:** Medium | **Dependencies:** None.
