# School SaaS Platform — UML Diagrams

## 1. UML Use Case Diagram

```mermaid
flowchart LR
    SA["Super Admin"]
    ADM["School Admin /\nVice Principal"]
    SUP["Supervisor"]
    TCH["Teacher"]
    STU["Student"]
    PAR["Parent"]

    subgraph System["School SaaS Platform Boundary"]
        UC1(["Manage Schools & Modules"])
        UC2(["Manage Academic Years, Grades & Classes"])
        UC3(["Manage Staff, Students & CSV Import"])
        UC4(["Manage Timetables & Subjects"])
        UC5(["Manage Groups & Announcements"])
        UC6(["1-on-1 Real-Time Chat"])
        UC7(["Record Daily Attendance & Behavior"])
        UC8(["Create Homework & Grade Exams"])
        UC9(["Submit Homework & View Grades"])
        UC10(["Manage Buses & Trip Events"])
        UC11(["Manage Fee Invoices & Payments"])
        UC12(["Register via Parent Invite Code"])
        UC13(["View Child Progress, Bus & Fees"])
    end

    SA --- UC1

    ADM --- UC2
    ADM --- UC3
    ADM --- UC4
    ADM --- UC5
    ADM --- UC6
    ADM --- UC10
    ADM --- UC11

    SUP --- UC5
    SUP --- UC6
    SUP --- UC7

    TCH --- UC5
    TCH --- UC6
    TCH --- UC7
    TCH --- UC8

    STU --- UC5
    STU --- UC6
    STU --- UC9

    PAR --- UC12
    PAR --- UC5
    PAR --- UC6
    PAR --- UC13
```

---

## 2. UML Class Diagram — Core Domain Model

```mermaid
classDiagram
    class School {
        +String id
        +String name
        +String code
        +String slug
        +Boolean isActive
        +DateTime createdAt
    }

    class SchoolModule {
        +String id
        +String schoolId
        +ModuleKey moduleKey
        +Boolean isActive
    }

    class User {
        +String id
        +String username
        +String passwordHash
        +String fullName
        +Boolean isSuperAdmin
        +Boolean mustChangePassword
    }

    class SchoolMembership {
        +String id
        +String schoolId
        +String userId
        +Boolean isActive
    }

    class SchoolMembershipRole {
        +String id
        +String membershipId
        +SchoolRole role
    }

    class AcademicYear {
        +String id
        +String schoolId
        +String name
        +Boolean isCurrent
    }

    class Grade {
        +String id
        +String schoolId
        +String name
        +Int order
    }

    class Classroom {
        +String id
        +String schoolId
        +String academicYearId
        +String gradeId
        +String name
    }

    class StudentProfile {
        +String id
        +String schoolId
        +String userId
        +String studentCode
        +String parentInviteCode
        +StudentStatus status
    }

    class ParentStudentLink {
        +String id
        +String parentUserId
        +String studentProfileId
        +String relation
    }

    class Group {
        +String id
        +String schoolId
        +String name
        +GroupType type
        +Boolean parentsVisible
    }

    class GroupPost {
        +String id
        +String groupId
        +String authorId
        +String content
        +Boolean allowComments
        +Boolean isPinned
    }

    class Conversation {
        +String id
        +String schoolId
        +DateTime updatedAt
    }

    class DirectMessage {
        +String id
        +String conversationId
        +String senderId
        +String content
        +DateTime createdAt
    }

    class AttendanceRecord {
        +String id
        +String studentProfileId
        +DateTime date
        +AttendanceStatus status
    }

    class Homework {
        +String id
        +String classroomId
        +String title
        +DateTime dueDate
    }

    class FeeInvoice {
        +String id
        +String studentProfileId
        +Decimal amount
        +InvoiceStatus status
        +DateTime dueDate
    }

    class Bus {
        +String id
        +String schoolId
        +String plateNumber
        +String driverName
    }

    School "1" --> "*" SchoolModule : enables
    School "1" --> "*" SchoolMembership : has
    User "1" --> "*" SchoolMembership : joins
    SchoolMembership "1" --> "*" SchoolMembershipRole : assigned

    School "1" --> "*" AcademicYear : defines
    School "1" --> "*" Grade : defines
    Grade "1" --> "*" Classroom : contains
    AcademicYear "1" --> "*" Classroom : schedules

    User "1" --> "0..1" StudentProfile : profile
    School "1" --> "*" StudentProfile : enrolls
    User "1" --> "*" ParentStudentLink : parentOf
    StudentProfile "1" --> "*" ParentStudentLink : linkedTo

    School "1" --> "*" Group : owns
    Group "1" --> "*" GroupPost : publishes
    School "1" --> "*" Conversation : hosts
    Conversation "1" --> "*" DirectMessage : contains

    StudentProfile "1" --> "*" AttendanceRecord : trackedBy
    Classroom "1" --> "*" Homework : receives
    StudentProfile "1" --> "*" FeeInvoice : billed
    School "1" --> "*" Bus : operates
```

---

## 3. UML Sequence Diagram — Auth & Real-Time Messaging

```mermaid
sequenceDiagram
    actor User as Admin / Teacher / Student / Parent
    participant Client as Admin Web (:3000) / Expo App (:8081)
    participant API as NestJS API (:3001)
    participant WS as Socket.IO Gateway
    participant DB as PostgreSQL (:5432)

    User->>Client: Login (username + password)
    Client->>API: POST /api/auth/login
    API->>DB: Lookup User + SchoolMemberships + Active Modules
    DB-->>API: User record & tenant scope
    API-->>Client: JWT Token + User Profile & Active Modules

    Note over Client,API: Authenticated REST Request
    Client->>API: GET /api/groups (Bearer JWT)
    API->>API: JwtAuthGuard -> RolesGuard -> ModuleAccessGuard
    API->>DB: Tenant-scoped query (WHERE schoolId = ...)
    DB-->>API: Scoped results
    API-->>Client: JSON response

    Note over Client,WS: Real-Time Messaging & Channel Updates
    Client->>WS: Connect with JWT handshake
    WS->>WS: Verify JWT & join user/school/group rooms
    User->>Client: Send message or group post
    Client->>API: POST /api/communication/messages
    API->>DB: Persist DirectMessage
    API->>WS: Broadcast event to room
    WS-->>Client: Real-time push to connected participants
```

---

## 4. UML State Diagrams — Core Lifecycles

### Student Enrollment Status
```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Student Enrolled
    ACTIVE --> GRADUATED : Completed Final Grade
    ACTIVE --> TRANSFERRED : Transferred Out
    GRADUATED --> [*]
    TRANSFERRED --> [*]
```

### Fee Invoice Lifecycle
```mermaid
stateDiagram-v2
    [*] --> PENDING : Invoice Issued
    PENDING --> PARTIAL : Partial FeePayment Recorded
    PENDING --> PAID : Full FeePayment Recorded
    PENDING --> OVERDUE : Past Due Date
    PARTIAL --> PAID : Remaining Balance Paid
    PARTIAL --> OVERDUE : Past Due Date
    OVERDUE --> PARTIAL : Partial Payment
    OVERDUE --> PAID : Full Payment
    PENDING --> CANCELLED : Admin Cancelled
    PAID --> [*]
    CANCELLED --> [*]
```
