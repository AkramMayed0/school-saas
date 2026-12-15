# 02 — System Overview

## 1. Purpose & Target Domain

`school-saas` is a **multi-tenant, modular K-12 School Management and Family Engagement SaaS platform** designed primarily for Arabic-speaking schools (with bilingual Arabic/English support in the admin portal and an Arabic-first user app).

It combines two traditionally separate product categories:
1. **Administrative SIS / ERP (`@school-saas/admin-web` + `@school-saas/api`):** Tenant provisioning, academic years/grades/classrooms, student & parent directories, staff role management, timetables, attendance, homework/gradebooks, school transport, and tuition billing.
2. **Consumer-Style School Communication (`@school-saas/app` + Socket.IO):** Telegram-style classroom/activity channels, 1-on-1 direct messaging with teacher work-hour boundaries, and student/parent self-service access to academics, attendance, bus tracking, and invoices.

---

## 2. Repository & Component Architecture

| Workspace Package | Technology | Port (Dev) | Primary Responsibility | Source Root |
| :--- | :--- | :---: | :--- | :--- |
| `@school-saas/api` | NestJS 11, Prisma 6, PostgreSQL, Socket.IO, `passport-jwt` | `3001` (`/api`, `/ws/communication`) | Core REST API, tenant/module guards, real-time gateway, Prisma persistence | `apps/api/` |
| `@school-saas/admin-web` | Next.js 15, React 19, Tailwind CSS, Lucide | `3000` | Super Admin SaaS console (`/super-admin`) and School Staff portal (`/dashboard`) | `apps/admin-web/` |
| `@school-saas/app` | Expo 58, React Native 0.88, `expo-blur`, Socket.IO | `8081` (Expo Web) | Mobile/web app for Students, Parents, and Staff messaging | `apps/app/` |
| `@school-saas/shared` | TypeScript | — | Shared enums (`ModuleKey`, `SchoolRole`, `GroupType`) and `MODULE_CATALOG` | `packages/shared/` |

---

## 3. Actors, Roles & Tenancy Model

### Platform Level
- **Super Admin (`User.isSuperAdmin = true`):** Provisions school tenants (`POST /api/tenants/schools`), views module catalog (`GET /api/tenants/modules`), and enables/disables modular subscriptions per school (`PATCH /api/tenants/schools/:schoolId/modules`). Accesses `/super-admin`.

### School Tenant Level (`SchoolRole` via `SchoolMembership` + `SchoolMembershipRole`)
A single `User` can hold multiple `SchoolMembership` records across different schools and multiple `SchoolRole`s within one school:

| Role | Intended Responsibilities | Web Portal Access | Mobile App Access |
| :--- | :--- | :--- | :--- |
| `SCHOOL_ADMIN` | Full school setup, academic rollover, staff/student/parent management, finance, transport, groups, chat | Full (`/dashboard`) | Channel posting & chat only |
| `VICE_PRINCIPAL` | Same administrative permissions as `SCHOOL_ADMIN` in `SchoolAdminController` & feature controllers | Full (`/dashboard`) | Channel posting & chat only |
| `SUPERVISOR` | Scoped oversight (`SupervisorScope`: `allClassrooms`, `gradeId`, or `classroomId`); attendance, homework, groups | Partial (Transport & Finance hidden in nav) | Channel posting & chat only |
| `TEACHER` | Class/student visibility (homeroom + timetable match), attendance, homework/grades, groups, direct chat, chat work hours | Partial (no Academic/Staff/Parents/Transport/Finance tabs) | Channel posting & chat only |
| `PARENT` | Privacy-first activation via `parentInviteCode` (`PAR-xxxx`); multi-child switching across schools; view grades, homework, attendance, invoices, bus logs, channels, chat | Blocked (`Staff Portal Only` screen) | Full family experience (all 5 tabs) |
| `STUDENT` | Login with school-generated credentials; view channels, timetable, homework + submit, grades, attendance/behavior summary, chat | Blocked (`Staff Portal Only` screen) | Student experience (all 5 tabs) |

---

## 4. Modular SaaS Architecture

Tenant entitlements are stored in `SchoolModule` (`@@unique([schoolId, moduleKey])`, `isActive`, optional `expiresAt`) and enforced by `ModuleAccessGuard` (`apps/api/src/core/guards/module-access.guard.ts`) via the `x-school-id` header (or route/query `schoolId`).

| ModuleKey | Seeded Price (Monthly) | Backend Controller | Implemented Capabilities |
| :--- | :---: | :--- | :--- |
| `GROUPS` | `$49` | `GroupsController` | Channels (`CLASS`, `SUBJECT`, `ACTIVITY`, `BUS`), members/permissions, posts, pin, lock comments, comments + replies |
| `COMMUNICATION` | `$49` | `CommunicationController` + `CommunicationGateway` | School contacts, 1-on-1 conversations, messages (reply/edit/delete), Socket.IO real-time events, teacher chat work hours, notifications, device token storage |
| `ATTENDANCE` | `$39` | `AttendanceController` | Daily classroom roll call (`PRESENT`, `ABSENT`, `LATE`, `EXCUSED`), weekly grid view, absence event trigger, positive/negative behavior notes |
| `HOMEWORK` | `$39` | `HomeworkController` | Classroom homework assignments, student text submissions, submission grading/feedback, exam grades by subject & term |
| `TRANSPORT` | `$59` | `TransportController` | Bus registry, student-to-bus assignment with stop name, boarding/drop-off trip event logging |
| `FINANCE` | `$69` | `FinanceController` | Single & classroom-bulk tuition invoices, invoice edit/delete, installment payments, printable HTML receipts, CSV export |

---

## 5. Cross-Module Communication & Data Flows

| Source Event / Action | Mechanism | Target Module | Current Status |
| :--- | :--- | :--- | :--- |
| Attendance marked `ABSENT` | `EventEmitter2` (`student.absent`) | `CommunicationService.handleStudentAbsent` | **Working** (creates `Notification` & emits Socket.IO `notification` if `COMMUNICATION` is active) |
| Direct message sent | `CommunicationGateway.emitNewMessage` + DB `Notification` | Web & Mobile clients | **Partially Working** (WebSocket works; mobile auto-reply key mismatch; no push delivery) |
| Bus `BOARDED` / `DROPPED_OFF` | `EventEmitter2` (`bus.trip_event`) | None | **Broken / Unwired** (emitted in `transport.service.ts:149`, zero `@OnEvent('bus.trip_event')` listeners exist) |
| Group post / comment created | `CommunicationGateway.emitGroupPost` / `emitGroupComment` | Channel subscribers | **Partially Working** (real-time works inside open channel; no `Notification` rows or push alerts generated) |
| Classroom created / Year rollover | Direct DB operations | `Groups` / `StudentProfile` | **Disconnected** (no auto-creation of class group; rollover does not carry over `Group.classroomId` or `SupervisorScope`) |

---

## 6. Deployment, Environment & Tooling Inventory

- **Database:** PostgreSQL (`prisma/schema.prisma`, `prisma/migrations/0001_init/migration.sql`), seeded via `apps/api/prisma/seed.ts`.
- **CI/CD:** GitHub Actions (`.github/workflows/ci.yml`) running `pnpm install --frozen-lockfile`, `prisma:generate`, `prisma validate`, `tsc --noEmit` on all 3 apps, and `nest build` + `next build`.
- **Automated Tests:** None (`0` unit, integration, or E2E specs in `apps/` or `packages/`).
- **Local Launcher:** `start-all.bat` checks PostgreSQL (port `5432`) and launches API (`3001`), Admin Web (`3000`), and Expo Web (`8081`).
