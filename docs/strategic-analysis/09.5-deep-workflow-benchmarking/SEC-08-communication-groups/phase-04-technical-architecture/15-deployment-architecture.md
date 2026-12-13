# 15 — استراتيجية النشر ومخططات `C4` (`Deployment Architecture`)

## 1. مسار التطور التدريجي (تجنب `Microservices` المبكرة)

- **المرحلة 1 (`1K–10K DAU` — الطيار المدرسي):** `Modular Monolith + Background Workers` على `NestJS` (نسخة أو نسختان خلف Load Balancer + `MySQL` + `Redis` + `Object Storage`). خادم واحد يكفي للطيار المحدود (`< 500` متصل متزامن).
- **المرحلة 2 (`10K–100K DAU`):** فصل `Realtime Gateway + Workers` كعمليات نشر مستقلة (`Scaling Units`) من نفس الكود مع `Redis Streams Adapter` و`Read Replica`.
- **المرحلة 3 (`100K–1M+ DAU`):** فصل خدمة المراسلة وقاعدة بياناتها (`Separate Messaging Service & DB Partitioning/Sharding`) فقط عند ثبوت اختناق قاعدة ERP الرئيسية.

---

## 2. مخططات `C4` المعمارية

### أ) `C4 Level 1: System Context`
```mermaid
flowchart LR
    U["المستخدمون\n(ولي أمر، معلم، طالب، إدارة، وزارة)"] --> APP["School ERP & SEC-08\n(Web + Expo Mobile)"]
    APP <--> PUSH["مزودو الدفع\n(Expo / FCM / APNs)"]
    APP <--> OBJ["تخزين الوسائط\n(S3-Compatible Storage)"]
```
**شرح المخطط:** يوضح تفاعل المستخدمين مع تطبيق الويب والجوال، واعتماد المنظومة على مزودي الدفع وتخزين الكائنات للوسائط.

### ب) `C4 Level 2: Container`
```mermaid
flowchart TB
    Web["Admin Web (React)"] --> LB["Load Balancer / TLS"]
    Mob["Mobile App (Expo + expo-sqlite + SecureStore)"] --> LB
    LB --> API["NestJS Modular Monolith\n(REST API + Socket.IO Gateway)"]
    API <--> DB[("MySQL 8\n(ERP + Messaging + Outbox)")]
    API <--> RD[("Redis\n(Streams Adapter + Cache + RateLimit)")]
    RD <--> WK["Background Workers\n(Outbox / Push / Media / Sync)"]
    WK --> PUSH["Expo / FCM / APNs"]
    WK <--> OBJ["Object Storage (R2/S3/MinIO)"]
```
**شرح المخطط:** يوضح الحاويات الأساسية للبديل الهجين (`D`): يعمل `NestJS` كواجهة موحدة، بينما يتولى `Redis` التنسيق اللحظي والـ `Workers` المهام الثقيلة خارج مسار الاستجابة الفوري.

### ج) `C4 Level 3: Component (داخل وحدة SEC-08)`
```mermaid
flowchart LR
    Ctrl["Controllers & WS Gateway"] --> Auth["Permission & Scope Guard"]
    Auth --> MsgSvc["Messaging & Sync Service"]
    Auth --> MemSvc["Membership Sync Listener"]
    MsgSvc --> Outbox["Transactional Outbox Writer"]
    MemSvc --> ERP["SEC-02/04/05/10 Services"]
```
**شرح المخطط:** يفصل بين التحقق الأمني، ومنطق الرسائل والمزامنة، ومستمع أحداث القطاعات، وكاتب الـ `Outbox`.

### د) `C4 Level 4: Deployment (الطيار مقابل التوسع)`
```mermaid
flowchart LR
    subgraph Pilot["نشر الطيار (1K–10K DAU)"]
        P1["API + WS + Worker Node(s)"] --> PDB[("Managed MySQL + Redis + R2")]
    end
    subgraph Scale["نشر التوسع (100K+ DAU)"]
        SLB["LB"] --> SAPI["API Pods (Auto-scale)"]
        SLB --> SWS["WS Pods (Redis Streams)"]
        SWK["Worker Pods (Push/Media)"] --> SDB[("MySQL Primary + Replica + Partitioning")]
    end
```
**شرح المخطط:** مسار انتقال سلس من نشر بسيط ومنخفض التكلفة في الطيار إلى فصل عمليات `API` و`WS` و`Workers` عند النمو دون إعادة كتابة التطبيق.
