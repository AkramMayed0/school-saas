# 01 — Executive Summary

**System:** School SaaS Platform (`school-saas`)  
**Audit Date:** 2026-12-05  
**Scope:** Full-stack audit of `@school-saas/api` (NestJS/Prisma/MySQL), `@school-saas/admin-web` (Next.js 15), `@school-saas/app` (Expo / React Native 0.88), `@school-saas/shared`, CI/CD configuration, and live read-only runtime verification (`localhost:3000`, `localhost:3001`, `localhost:8081`).  
**Verdict:** **Not Ready for Production Adoption (Strong Prototype / Early MVP)**

---

## 1. Overall Assessment

The `school-saas` platform demonstrates a well-structured modular monorepo with clear multi-tenant isolation (`School`, `SchoolModule`, `SchoolMembership`) and a genuinely thoughtful messaging/channel UX (Telegram-style groups, reply quoting, swipe-to-reply, pinned post banner, teacher work-hour auto-replies). Several core operational workflows—such as CSV student bulk onboarding, parent invite-code linking, academic year rollover, daily attendance roll call, and timetable drag-and-drop—have solid foundational pieces.

However, from a **real-world K-12 school operations, security, and reliability standpoint**, the system is **blocked from production deployment** by severe security vulnerabilities, broken client-API contracts, missing financial controls, unimplemented notification pipelines, and zero automated test coverage.

### Key Blockers Preventing Real-World Adoption
1. **Critical Authorization & Privacy Vulnerabilities (`P0` / Critical):**
   - **Horizontal IDOR across Attendance, Grades, Finance, and Transport:** Endpoints such as `GET /api/attendance/student/:studentProfileId`, `GET /api/homework/grades/student/:studentProfileId`, `GET /api/homework/grades/classroom/:classroomId`, `GET /api/finance/invoices/student/:studentProfileId`, `GET /api/transport/buses`, and `GET /api/transport/student/:studentProfileId/events` permit `PARENT` and/or `STUDENT` roles without verifying ownership or `ParentStudentLink` relationships. Any student or parent in a school can inspect other students' grades, attendance, behavior notes, invoices, home addresses, and guardian phone numbers.
   - **WebSocket Room Bypass:** `CommunicationGateway` allows any authenticated user (even from another school) to join any `conv:<id>` or `group:<id>` Socket.IO room without membership checks.
   - **Cross-User Message Deletion & Auto-Join Bug:** Any conversation participant can delete the *other* user's direct messages (`DELETE /communication/messages/:id`), and `POST /groups/:groupId/read` creates a `GroupMember` row for any caller in the school without checking group visibility.
   - **Plaintext Password Retention:** `User.initialPassword` and `StudentProfile.initialPassword` persist passwords in plaintext (and overwrite them on admin password resets), then expose them in staff/parent/student API responses and CSV exports.
2. **Broken End-to-End Flows in the Mobile/User App (`P0`–`P1` / Critical–Essential):**
   - **Starting New Direct Chats Is Broken on Mobile:** `ChatScreen.tsx` sends `contact.id` (`undefined`) instead of `contact.userId` returned by `GET /communication/contacts`.
   - **Teacher Out-of-Hours Auto-Reply Never Appears on Mobile:** `ChatScreen.tsx` checks `res.outsideWorkingHours` / `res.autoReply`, while the API returns `res.outsideWorkHoursReply`.
   - **Push Notifications & Bus Alerts Are Incomplete:** `DeviceToken` records are stored but no push provider (Expo Push / FCM / APNs) is wired up; `TransportService` emits `bus.trip_event`, but no listener exists to notify parents.
   - **No Mobile Session Persistence or Forced Password Change:** Mobile tokens live only in React state (reloading logs the user out), and `mustChangePassword` is ignored in both web and mobile apps.
3. **Domain & Operational Gaps (`P1` / Essential):**
   - **Finance Module Lacks Accounting Rigor:** No payment void/reversal/refund flow, no overpayment protection at the service layer, no automated `OVERDUE` status transitions, no payment notifications, and no fee categories/discounts/tax/fiscal-year isolation.
   - **School Calendar & Day-of-Week Mismatch:** Timetable and weekly attendance hardcode **Saturday–Wednesday** (`0=Sat..4=Wed`), while `TeacherChatSettings` assumes **Sunday–Thursday** (`0=Sun..4=Thu`). Schools operating Sun–Thu (like Saudi Arabia) or Mon–Fri cannot configure their work week.
   - **Zero Automated Tests & Missing Operational Safeguards:** `0` unit, integration, or E2E test files exist across the monorepo.

---

## 2. Category Scorecard (Evidence-Based)

| Evaluation Category | Score (/10) | Classification | Summary Justification |
| :--- | :---: | :--- | :--- |
| **Domain Fit & Business Completeness** | **5.0 / 10** | Essential Gaps | Covers 6 core K-12 pillars at an MVP level, but lacks refunds/receipts/ledger controls, subject-linked homework, per-period attendance, excuse approvals, and configurable school days/terms. |
| **Functional Workflow Integration** | **4.5 / 10** | Critical Gaps | Modules exist individually, yet cross-module wiring breaks: `bus.trip_event` has no listener, `DeviceToken` has no sender, year rollover leaves `Group.classroomId` and `SupervisorScope` on old rooms, and mobile chat creation sends `undefined`. |
| **Technical Architecture & Code Quality** | **6.0 / 10** | Improvement | Clean NestJS modular structure and Prisma relational schema, held back by hardcoded JWT fallbacks, 8s mobile polling loops, oversized monolithic files (`school-admin.service.ts` 1,282 lines, `GroupsScreen.tsx` 1,377 lines), and lack of pagination/DTO consistency. |
| **Database Design & Data Integrity** | **6.0 / 10** | Essential Gaps | Good multi-tenant keys and cascades (`SchoolMembership`, `StudentEnrollment`), baseline migration (`0001_init`) added; weakened by plaintext `initialPassword` columns, missing uniqueness/check constraints (`ExamGrade`, `Bus`), and non-transactional payment/invite checks. |
| **UI/UX & Product Experience** | **6.5 / 10** | Improvement | Clean visual hierarchy, bilingual web portal, polished Telegram-like messaging UX. Hurt by mobile-viewport squeezing at `862px`, RTL minus formatting (`350-`), missing delete confirmations, silent `.catch(() => {})` failures, and demo credentials exposed on login screens. |
| **Security & Data Privacy** | **2.5 / 10** | **Critical Blocker** | Multiple confirmed horizontal IDORs exposing student/parent PII & grades, unauthenticated WebSocket room joins, hardcoded JWT secret fallbacks, plaintext password storage/export, and no rate limiting or audit logs. |
| **QA, Testing & Production Readiness** | **3.0 / 10** | **Critical Blocker** | TypeScript CI (`ci.yml`) is now active and passing, and Prisma baseline migration exists; however, `0` automated tests exist, no logging/monitoring/healthcheck exists, no backups or rate limits are configured, and mobile lacks persistent auth. |

**Overall Readiness Score:** **4.8 / 10**

### Scoring Criteria
- **9–10:** Production-hardened, industry-competitive, fully verified with automated tests and strong controls.
- **7–8:** Production-viable with minor UX or non-critical workflow enhancements needed.
- **5–6:** Functional core prototype/MVP; requires essential business rules, integration fixes, and hardening before rollout.
- **3–4:** Major functional, reliability, or QA blockers prevent real-world customer deployment.
- **0–2:** Severe security or data-integrity failures make production use unsafe.

---

## 3. Scope & Verification Boundaries

| Area | Verification Method | Status |
| :--- | :--- | :--- |
| API Controllers, Services, DTOs, Guards, Gateway | Full static source-code inspection (`apps/api/src/**`) | Verified |
| Database Schema, Seed, Baseline Migration | Full inspection (`schema.prisma`, `seed.ts`, `0001_init`) | Verified |
| Admin Web Portal & Components | Full inspection (`apps/admin-web/src/**`) + live read-only browser check (`localhost:3000`) | Verified |
| User Mobile/Web App | Full inspection (`apps/app/**`) + live read-only browser check (`localhost:8081`) | Verified |
| CI Pipeline & TypeScript Compilation | Executed `pnpm typecheck`, `nest build`, `next build`, and verified GitHub Actions run `47428875516` | Verified |
| Automated Runtime Test Suites | Searched workspace (`*.spec.*`, `*.test.*`) | **Verified Absent (0 tests)** |
| Native iOS / Android Builds & Physical Device Push | Not executed (no native device emulator/APNs/FCM credentials in environment) | **Not Verified** |
| Production Infrastructure, MySQL Backups, Load Behavior | Local XAMPP/MySQL dev environment only; no prod deployment or stress test run | **Not Verified** |
