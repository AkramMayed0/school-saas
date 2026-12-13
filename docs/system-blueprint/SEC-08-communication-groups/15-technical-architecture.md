# 15 — المعمارية التقنية والمسار التدريجي (`Technical Architecture`)

> **مبدأ التحجيم:** لا تُعد `Redis` أو `Microservices` أو `Sharding` متطلبات إلزامية منذ البداية؛ ولا يُعد `DB CPU > 70%` وحده سبباً للتوسع، بل يرتبط الانتقال بقياسات مستمرة (`P95 Latency`, `Queue Depth`, `WS Disconnects`) ونتائج `Load Tests`. لا تُدّعى كفاية معمارية الطيار قبل تنفيذ الاختبارات، ولا تُعد المعمارية المرشحة (`ADR-08-001`) معتمدة نهائياً.

## 1. مستويات المعمارية الأربعة وفصل الأدوار التقنية

| المستوى | المكونات الأساسية | مبرر الانتقال بالقياسات المستمرة |
| :--- | :--- | :--- |
| **1. `Pilot`** | `NestJS Modular Monolith` + `MySQL 8` + `Socket.IO` + **`Transactional Outbox` + `Worker` بسيط** + `Object Storage (R2/MinIO)` + `Expo/FCM/APNs` + `expo-sqlite` | البداية للطيار بدون `Redis` إلزامي *(تخضع للتحقق في `PoC`)* |
| **2. `Growth`** | إضافة **`Redis`** (`Cache` ≠ `Event Bus` ≠ `Durable Queue` عبر `Streams Adapter` و`BullMQ`) + تعدد نسخ API | عند الحاجة لـ `HA` أو بطء معالجة `Outbox` في المجموعات الكبيرة |
| **3. `Large Scale`** | فصل `WS Pods` و`Worker Pods` + `MySQL Read Replica` + `Partitioning` *(عند ثبوت الاختناق)* | عند ثبوت تشبع قراءة/كتابة DB في `Load Tests` |
| **4. `National Scale`** | دراسة فصل خدمة المراسلة وقاعدتها أو محرك بحث مستقل (`Meilisearch/Typesense`) | عند اختناق ERP الأساسي أو قصور `MySQL FTS` |

---

## 2. مسارات البيانات، الموثوقية، ومخططات `C4` الأربعة

- **مسار الرفع والتنزيل:** الرفع المباشر (`Presigned PUT` أو `Multipart`) إلى `Quarantine` -> فحص -> `READY`؛ والتنزيل عبر `Presigned GET` قصير الأمد (أو `Authorized Download Proxy` للملفات الحساسة).
- **مسار `Outbox Worker -> Socket.IO`:** في الطيار: يقرأ `Worker` بسيط من `OutboxEvent` في `MySQL` ويبث عبر `Socket.IO` المحلي؛ وفي تعدد العقد: يبث عبر `@socket.io/redis-streams-adapter` لجميع العقد.
- **حدود الموثوقية:** **`BullMQ/Redis` ليستا ضماناً مطلقاً ضد فقدان المهام** (قد تفقد بيانات بالذاكرة عند تعطل مفاجئ قبل `AOF fsync`)؛ لذا يبقى `Transactional Outbox` في `MySQL` مرجع الاستعادة مع `Retry` و`Deduplication` و`Idempotency` و`Backpressure`.

```mermaid
flowchart LR
    U["المستخدمون"] --> SYS["School ERP & SEC-08"]
    SYS <--> PUSH["Expo / FCM / APNs"]
    SYS <--> OBJ["S3-Compatible Storage"]
```
**1) `C4 Context`:** حدود المنظومة وتكاملها مع مزودي الدفع وتخزين الكائنات.

```mermaid
flowchart TB
    Clients["Admin Web + Expo Mobile (expo-sqlite)"] --> LB["Load Balancer / TLS"]
    LB --> API["NestJS Modular Monolith (REST + Socket.IO)"]
    API <--> DB[("MySQL 8 + Outbox")]
    API <-. "Growth+" .-> RD[("Redis: Cache / Streams / BullMQ")]
    DB --> WK["Workers (Outbox / Push / Media / Sync)"]
    WK --> PUSH["Expo / FCM / APNs"]
    WK <--> OBJ["Object Storage"]
```
**2) `C4 Container`:** الحاويات الرئيسية للبديل الهجين `D` مع فصل الطيار عن `Redis`.

```mermaid
flowchart LR
    GW["Controllers & WS Gateway"] --> Guard["Permission & Scope Guard"]
    Guard --> Msg["Messaging & Sync"] --> Out["Outbox Writer"]
    Guard --> Mem["Membership Sync"] --> ERP["SEC-02/04/05/10"]
```
**3) `C4 Component`:** المكونات الداخلية لوحدة `SEC-08`.

```mermaid
flowchart LR
    subgraph Pilot["Pilot Deployment"]
        P["API + WS + Outbox Worker"] --> PDB[("MySQL + Object Storage")]
    end
    subgraph Scale["Multi-Node Deployment"]
        LB2["LB"] --> A["API Pods"] & W["WS Pods"]
        RD2[("Redis Streams")] --- A & W & WK2["Worker Pods"]
        A & WK2 --> SDB[("MySQL Primary + Replica")]
    end
```
**4) `C4 Deployment`:** الانتقال من نشر الطيار البسيط إلى النشر الموزع.

- **المراجع الصحيحة:** [Phase 04 Architecture](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-08-communication-groups/phase-04-technical-architecture/15-deployment-architecture.md) | [PoC Plan (12 تجربة)](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-08-communication-groups/phase-04-technical-architecture/18-proof-of-concept-test-plan.md).
