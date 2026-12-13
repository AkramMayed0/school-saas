# 05 — مخطط الاعتماديات والمسار الحرج (`Dependency Graph`)

> **مبدأ المرونة:** لا يُشترط انتظار اكتمال تطوير جميع قطاعات النظام الأخرى (`SEC-03/04/05/11`) قبل البدء بتطوير `SEC-08`؛ بل يمكن الاعتماد بأمان على العقود والواجهات البرمجية الحالية (`SchoolMembership`, `Classroom`, `ParentStudentLink`, `Bus`) مع عزل التكامل عبر طبقة أحداث.

```mermaid
flowchart LR
    ID["1. Identity & Auth\n(SEC-02 + Security Fixes)"] --> CTX["2. School & Role Context"]
    CTX --> MOD["3. Messaging Data Model\n& Persistence (msgSeq/Outbox)"]
    CTX --> MEM["4. Membership Sources\n(SEC-04/05/10)"]
    CTX --> POL["5. Policy & Config\n(SEC-11 Contracts)"]
    MOD --> RT["6. Realtime Delivery\n(Socket.IO + Workers)"]
    MOD --> OFF["7. Offline Sync\n(expo-sqlite + Delta)"]
    MOD --> MED["8. Media Storage"]
    MOD --> SCH["9. Arabic Search"]
    MOD --> MODR["10. Moderation & Audit"]
    RT --> CHN["11. Channels & Push"]
    MEM --> TOP["12. Groups & Topics"]
    MOD & MEM --> MIG["13. Legacy Migration\n(Cutover)"]
```

**شرح المخطط والمسار الحرج (`Critical Path`):**
1. **المسار الحرج المتسلسل:** `إصلاحات الأمان (R0) + نتائج PoC Core` -> `بناء Messaging Data Model & Persistence` -> `Realtime & Offline Delta Sync` -> `الترحيل التدريجي (Migration)` -> `الطيار (Pilot A)`.
2. **مسارات متوازية (تُنفذ بالتوازي لتسريع الإنجاز):**
   - مسار `Media Storage (R2/MinIO)` بالتوازي مع `Offline Sync`.
   - مسار `Push Worker` و`Moderation` بالتوازي مع بناء شاشات الجوال والويب.
   - مسار `SEC-03` (الوزاري) معزول في `R6` حتى لا يعطل الطيار المدرسي `R4`.
