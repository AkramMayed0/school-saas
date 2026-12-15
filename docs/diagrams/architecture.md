# School SaaS Platform — System Architecture & ER Diagrams

## 1. System & Monorepo Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Web["Admin Web Portal\nNext.js 15 :3000\n(login, dashboard, super-admin)"]
        Mobile["Student & Parent App\nExpo / React Native :8081\n(Groups, Chat, Academic, Summary, Notifications)"]
    end

    subgraph Shared["Shared Package"]
        SharedPkg["@school-saas/shared\nEnums, Roles & Module Catalog"]
    end

    subgraph API["Backend API — NestJS 11 :3001 (/api)"]
        direction TB
        subgraph Core["Core Layer (src/core)"]
            Auth["Auth & JWT\n(auth, jwt.strategy)"]
            Guards["Guards & Scope\n(RolesGuard, ModuleAccessGuard, AccessScope)"]
            Tenants["Tenants\n(Super Admin school mgmt)"]
            SchoolAdmin["School Admin\n(Years, Grades, Classrooms, Staff, Students, Parents)"]
        end

        subgraph Modules["Modular SaaS Layer (src/modules)"]
            Groups["GROUPS\nChannels, Posts, Comments"]
            Comm["COMMUNICATION\n1-on-1 Chat & Socket.IO Gateway"]
            Attend["ATTENDANCE\nDaily Attendance & Behavior"]
            HW["HOMEWORK\nAssignments, Submissions & Grades"]
            Trans["TRANSPORT\nBuses & Boarding Events"]
            Fin["FINANCE\nInvoices & Payments"]
        end

        Prisma["Prisma ORM (v6)"]
    end

    DB[("PostgreSQL 16\nlocalhost:5432/school_saas\n34 Tables")]

    Web -- "REST /api + JWT" --> Auth
    Web -- "Socket.IO (WS)" --> Comm
    Mobile -- "REST /api + JWT" --> Auth
    Mobile -- "Socket.IO (WS)" --> Comm

    Web -.-> SharedPkg
    Mobile -.-> SharedPkg
    API -.-> SharedPkg

    Auth --> Guards
    Guards --> Tenants
    Guards --> SchoolAdmin
    Guards --> Modules

    Core --> Prisma
    Modules --> Prisma
    Prisma -- "TCP 5432" --> DB
```

---

## 2. Database Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    School ||--o{ SchoolModule : "enables"
    ModuleDefinition ||--o{ SchoolModule : "defines"
    School ||--o{ SchoolMembership : "has"
    User ||--o{ SchoolMembership : "belongs to"
    SchoolMembership ||--o{ SchoolMembershipRole : "holds roles"
    SchoolMembership ||--o{ SupervisorScope : "scoped to"

    School ||--o{ AcademicYear : "has"
    School ||--o{ Grade : "has"
    Grade ||--o{ Classroom : "contains"
    AcademicYear ||--o{ Classroom : "hosts"
    School ||--o{ Subject : "teaches"
    Classroom ||--o{ TimetableSlot : "schedules"

    School ||--o{ StudentProfile : "enrolls"
    User ||--o| StudentProfile : "account"
    StudentProfile ||--o{ StudentEnrollment : "enrolled in"
    Classroom ||--o{ StudentEnrollment : "roster"
    StudentProfile ||--o{ ParentStudentLink : "linked"
    User ||--o{ ParentStudentLink : "parent"

    School ||--o{ Group : "owns"
    Group ||--o{ GroupMember : "members"
    Group ||--o{ GroupPost : "posts"
    GroupPost ||--o{ PostComment : "comments"

    School ||--o{ Conversation : "chats"
    Conversation ||--o{ ConversationParticipant : "participants"
    Conversation ||--o{ DirectMessage : "messages"
    User ||--o{ Notification : "receives"
    User ||--o{ DeviceToken : "push tokens"

    StudentProfile ||--o{ AttendanceRecord : "attendance"
    StudentProfile ||--o{ BehaviorNote : "behavior"
    Classroom ||--o{ Homework : "assigned"
    Homework ||--o{ HomeworkSubmission : "submissions"
    StudentProfile ||--o{ ExamGrade : "grades"

    School ||--o{ Bus : "fleet"
    Bus ||--o{ BusAssignment : "riders"
    Bus ||--o{ BusTripEvent : "events"

    StudentProfile ||--o{ FeeInvoice : "billed"
    FeeInvoice ||--o{ FeePayment : "payments"
```
