# 23 — مصفوفة التتبع الشاملة وتقرير التغطية (`Master Traceability Matrix`)

> **منهجية التحقق:** تحتفظ هذه الوثيقة بالملخص الوظيفي حسب الأقسام، وتضيف مصفوفات تتبع مستقلة لكل من `FR` و`NFR` و`CFG` و`DEC/ADR` استناداً إلى الفحص الفعلي للملفات دون إعلان تغطية `100%` إلا بما يثبته الفحص الآلي.

## 1. الملخص الوظيفي حسب الأقسام (`DEP-08.1`–`08.5`)

| القسم | الوظائف (`FN-08`) | العمليات (`PR-08`) | الوثائق المرجعية |
| :--- | :--- | :--- | :--- |
| `DEP-08.1` المراسلة والتفاعل | `FN-08-001`–`003` | `PR-08-01`–`03` | [02](./02-communication-model.md), [05](./05-messaging-lifecycle.md) |
| `DEP-08.2` المجموعات والعضويات | `FN-08-004`–`006` | `PR-08-04`–`06` | [03](./03-groups-membership-lifecycle.md) |
| `DEP-08.3` القنوات والمواضيع | `FN-08-007`–`009` | `PR-08-07`–`09` | [04](./04-topics-discussions.md), [06](./06-channels-announcements.md) |
| `DEP-08.4` الوسائط والإشعارات | `FN-08-010`–`012` | `PR-08-10`–`12` | [07](./07-media-attachments.md), [09](./09-notifications.md), [17](./17-cross-sector-integrations.md) |
| `DEP-08.5` التنظيم والأمان والحوكمة | `FN-08-013`–`016` | `PR-08-13`–`16` | [08](./08-offline-sync.md), [10](./10-chat-organization-search.md), [11](./11-security-privacy-moderation.md), [12](./12-customization-governance.md) |

---

## 2. مصفوفة تتبع المتطلبات الوظيفية وغير الوظيفية (`25 FR` + `12 NFR`)

| المعرف | الوظيفة (`FN`) | الفجوة (`GAP`) | القرار (`DEC/ADR`) | الإعداد (`CFG`) | الشاشة & الكيان | الاختبار المقترح | الوثيقة |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `FR-08-001` | `FN-08-013` | `GAP-053/055` | `DEC-08-001` | `CFG-08-016B` | `Unified List` / `Conversation` | `TST-08-API-01`, `PERF-01` | [10](./10-chat-organization-search.md) |
| `FR-08-002` | `FN-08-005` | `GAP-050` | `DEC-08-006` | `CFG-08-003A/B, 004` | `Group Details` / `MembershipSource` | `TST-08-INT-01`, `SEC-01` | [03](./03-groups-membership-lifecycle.md) |
| `FR-08-003` | `FN-08-001` | `GAP-061` | `DEC-08-003` | `CFG-08-005/006/021` | `Conversation` / `Participant` | `TST-08-AUTH-01`, `E2E-01` | [13](./13-roles-permissions.md) |
| `FR-08-004` | `FN-08-002` | `GAP-056A` | `ADR-08-002` | `N/A` | `Conversation` / `Message, DeliveryReceipt` | `TST-08-CONC-01`, `API-01` | [05](./05-messaging-lifecycle.md) |
| `FR-08-005`..`006` | `FN-08-003` | `GAP-055` | `N/A` | `N/A` | `Conversation` / `MessageRevision` | `TST-08-API-02`, `E2E-02` | [05](./05-messaging-lifecycle.md) |
| `FR-08-007` | `FN-08-010` | `GAP-051` | `ADR-08-005` | `CFG-08-011A/B/C` | `Media` / `Attachment` | `TST-08-SEC-02`, `INT-02` | [07](./07-media-attachments.md) |
| `FR-08-008` | `FN-08-011` | `GAP-025/059` | `N/A` | `CFG-08-012` | `Notifications` / `Notification, DeviceSession` | `TST-08-E2E-03`, `INT-03` | [09](./09-notifications.md) |
| `FR-08-009` | `FN-08-016` | `GAP-007/056B/C` | `ADR-08-001/004` | `N/A` | `Offline` / `SyncEvent, OutboxEvent` | `TST-08-OFF-01`, `OFF-03` | [08](./08-offline-sync.md) |
| `FR-08-010` | `FN-08-014` | `GAP-006/057A` | `DEC-08-004` | `CFG-08-013A/B` | `Moderation` / `ModerationReport` | `TST-08-AUTH-02`, `SEC-03` | [11](./11-security-privacy-moderation.md) |
| `FR-08-011`..`012` | `FN-08-003` | `GAP-055` | `N/A` | `CFG-08-018` | `Conversation` / `Reaction` | `TST-08-API-03`, `INT-04` | [05](./05-messaging-lifecycle.md) |
| `FR-08-013A/B` | `FN-08-013` | `GAP-057C` | `ADR-08-003` | `CFG-08-016B` | `Search` / `Message, FolderMembership` | `TST-08-SEC-04`, `API-04` | [10](./10-chat-organization-search.md) |
| `FR-08-014A/B` | `FN-08-011/015` | `GAP-026` | `DEC-08-007` | `CFG-08-010A/B/C` | `Customization` / `TeacherChatSettings` | `TST-08-INT-05`, `E2E-04` | [09](./09-notifications.md) |
| `FR-08-015A/B` | `FN-08-004` | `GAP-057B` | `N/A` | `CFG-08-014A/B` | `Archive` / `Conversation` | `TST-08-MIG-01`, `UX-02` | [03](./03-groups-membership-lifecycle.md) |
| `FR-08-016` | `FN-08-012` | `GAP-031/057D` | `N/A` | `N/A` | `Notifications` / `OutboxEvent` | `TST-08-INT-06` | [17](./17-cross-sector-integrations.md) |
| `FR-08-017A/B` | `FN-08-007/008` | `GAP-009/055` | `DEC-08-005` | `CFG-08-007B/008A/B` | `Channels` / `AnnouncementVersion, Ack` | `TST-08-E2E-05`, `E2E-06` | [06](./06-channels-announcements.md) |
| `FR-08-018` | `FN-08-009` | `N/A` | `DEC-08-002` | `CFG-08-002/007A` | `Topics` / `Topic` | `TST-08-UX-03` | [04](./04-topics-discussions.md) |
| `FR-08-019`..`021` | `FN-08-006/011` | `GAP-054` | `N/A` | `CFG-08-013C/016A` | `Group/Chat` / `Participant` | `TST-08-API-05`, `WS-01`, `INT-07` | [03](./03-groups-membership-lifecycle.md) |
| `NFR-08-001`..`012` | `Cross-Cutting` | `GAP-001/004/052/053/058` | `ADR-08-001/004` | `CFG-08-016C` | جميع الشاشات والجداول | `TST-08-PERF/CONC/SEC/TEN/ACC/UX/DR` | [15](./15-technical-architecture.md) |

---

## 3. مصفوفة تتبع `CFG` و`DEC/ADR` وتقرير التحقق الفعلي

- **تتبع `CFG` (`34` معرفاً في [12](./12-customization-governance.md)):** كل معرف من `CFG-08-001` إلى `CFG-08-021` مرتبط بقاعدة عمل في `01–11` وبسجل القرارات في `22`.
- **تتبع `DEC/ADR` (`DEC-08-001..008`, `ADR-08-001..007`, `DEC-08-UX-001..006`):** موثقة في [22](./22-gaps-decisions-scope.md) ومربوطة بمتطلباتها في الجدول أعلاه.
- **حالة التغطية الفعلية (بصدق كامل):**
  - `25/25 FR` و`12/12 NFR` و`34/34 CFG` و`22/22 GAP` مغطاة توثيقياً في الـ Blueprint، لكن **الاختبارات الفعلية المنفذة لـ `SEC-08` تساوي `0` حتى الآن** (`GAP-058`).
  - **ملاحظة فجوة توثيقية محلولة:** توحيد أعداد `CFG` و`FR` و`DEC` عبر الملفات `00, 12, 21, 22, 23`.
