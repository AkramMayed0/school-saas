# School SaaS Platform — Data Flow Diagrams (DFD)

## 1. DFD Level 0 — Context Diagram

```mermaid
flowchart LR
    SA["Super Admin"]
    ADM["School Admin / Vice Principal"]
    TCH["Teacher / Supervisor"]
    STU["Student"]
    PAR["Parent"]

    SYS(("0.0\nSchool SaaS\nPlatform"))

    SA -- "Create/manage schools,\ntoggle SaaS modules" --> SYS
    SYS -- "Platform analytics &\ntenant status" --> SA

    ADM -- "Academic setup, staff/student\nrecords, CSV import, invoices, buses" --> SYS
    SYS -- "Dashboards, reports,\nfinance & attendance summaries" --> ADM

    TCH -- "Attendance, behavior notes,\nhomework, grades, group posts, chats" --> SYS
    SYS -- "Class rosters, timetables,\nsubmissions, parent messages" --> TCH

    STU -- "Login, homework submissions,\ncomments, direct messages" --> SYS
    SYS -- "Timetable, grades, announcements,\nnotifications" --> STU

    PAR -- "Invite-code signup, chat\nwith teachers, fee inquiries" --> SYS
    SYS -- "Child attendance, grades,\nbus alerts, invoices" --> PAR
```

---

## 2. DFD Level 1 — System Processes & Data Stores

```mermaid
flowchart TB
    ADM["School Admin"]
    TCH["Teacher / Supervisor"]
    USER["Student / Parent"]

    P1(("1.0\nAuth & Tenant\nAccess Control"))
    P2(("2.0\nAcademic &\nRoster Mgmt"))
    P3(("3.0\nGroups &\nReal-Time Chat"))
    P4(("4.0\nAttendance &\nBehavior"))
    P5(("5.0\nHomework &\nGrading"))
    P6(("6.0\nTransport &\nFinance"))

    D1[("D1: Users, Roles &\nSchool Modules")]
    D2[("D2: Academic Structure\n& Student Profiles")]
    D3[("D3: Groups, Posts,\nChats & Notifications")]
    D4[("D4: Attendance, Homework,\nTransport & Invoices")]

    ADM -- "Credentials" --> P1
    TCH -- "Credentials" --> P1
    USER -- "Credentials / Invite Code" --> P1
    P1 <--> D1
    P1 -- "JWT + Tenant Scope" --> P2
    P1 -- "JWT + Module Access" --> P3
    P1 -- "JWT + Module Access" --> P4
    P1 -- "JWT + Module Access" --> P5
    P1 -- "JWT + Module Access" --> P6

    ADM -- "Years, grades, classes,\nCSV students, staff" --> P2
    P2 <--> D2
    P2 -- "Enrolled rosters" --> P3
    P2 -- "Enrolled rosters" --> P4
    P2 -- "Classrooms & subjects" --> P5

    TCH -- "Posts & messages" --> P3
    USER -- "Comments & messages" --> P3
    P3 <--> D3
    P3 -- "Real-time Socket.IO\nevents & alerts" --> USER

    TCH -- "Daily attendance &\nbehavior logs" --> P4
    P4 <--> D4
    P4 -- "Absence alerts" --> P3

    TCH -- "Assignments & exam grades" --> P5
    USER -- "Homework submissions" --> P5
    P5 <--> D4

    ADM -- "Bus routes, trips,\nfee invoices & payments" --> P6
    P6 <--> D4
    P6 -- "Boarding & payment\nnotifications" --> P3
```

---

## 3. DFD Level 2 — Process 1.0 (Authentication & Multi-Tenant Authorization)

```mermaid
flowchart LR
    U["User / Parent"]

    P11(("1.1\nVerify Credentials\n(bcrypt)"))
    P12(("1.2\nParent Invite\nRegistration"))
    P13(("1.3\nResolve Tenant &\nActive Modules"))
    P14(("1.4\nIssue & Validate\nJWT Token"))
    P15(("1.5\nEnforce Role &\nAccess Scope"))

    D_USR[("D1.1: User")]
    D_MEM[("D1.2: SchoolMembership\n& Roles")]
    D_MOD[("D1.3: SchoolModule")]
    D_STU[("D2.1: StudentProfile &\nParentStudentLink")]

    U -- "username + password" --> P11
    U -- "parentInviteCode + account" --> P12

    P11 <--> D_USR
    P12 <--> D_STU
    P12 -- "Create parent User" --> D_USR
    P12 -- "Create PARENT membership" --> D_MEM

    P11 -- "Authenticated userId" --> P13
    P13 <--> D_MEM
    P13 <--> D_MOD
    P13 -- "schoolId + roles + modules" --> P14
    P14 -- "Signed JWT" --> U

    U -- "Bearer JWT + Request" --> P14
    P14 -- "Decoded Claims" --> P15
    P15 -- "Authorized Scoped Request" --> NEXT["Target Module\n(2.0 - 6.0)"]
```

---

## 4. DFD Level 2 — Process 3.0 (Groups & Real-Time Communication)

```mermaid
flowchart LR
    TCH["Teacher / Admin"]
    REC["Student / Parent"]

    P31(("3.1\nPublish / Pin\nGroup Post"))
    P32(("3.2\nManage Post\nComments"))
    P33(("3.3\nDirect 1-on-1\nMessaging"))
    P34(("3.4\nTeacher Work-Hour\nAuto-Reply Check"))
    P35(("3.5\nSocket.IO\nBroadcast Engine"))

    D_GRP[("D3.1: Group &\nGroupMember")]
    D_PST[("D3.2: GroupPost &\nPostComment")]
    D_MSG[("D3.3: Conversation &\nDirectMessage")]
    D_SET[("D3.4: TeacherChatSettings")]
    D_NOT[("D3.5: Notification")]

    TCH -- "Post content + pin/comment flags" --> P31
    P31 <--> D_GRP
    P31 --> D_PST
    P31 --> P35

    REC -- "Comment / Reply quote" --> P32
    P32 <--> D_PST
    P32 --> P35

    TCH -- "Direct message" --> P33
    REC -- "Direct message" --> P33
    P33 <--> D_MSG
    P33 --> P34
    P34 <--> D_SET
    P34 -- "Auto-reply (if off-hours)" --> D_MSG
    P33 --> P35

    P35 --> D_NOT
    P35 -- "Live WebSocket push" --> REC
    P35 -- "Live WebSocket push" --> TCH
```
