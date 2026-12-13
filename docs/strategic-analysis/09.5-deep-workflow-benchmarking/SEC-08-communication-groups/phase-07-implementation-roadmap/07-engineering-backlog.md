# 07 — سجل المهام الهندسية (`Engineering Backlog`: `Release -> Epic -> Story -> Task`)

> **التزم بالقيود:** لا يتضمن هذا السجل كتابة كود فعلي؛ جميع المهام مصنفة حسب المسار (`Backend`, `Database`, `Admin Web`, `Mobile`, `Security`, `QA`, `DevOps`, `Documentation`).

## هيكل الـ `Epics`, `Stories`, و`Tasks` (`8 Epics`, `16 Stories`, `28 Tasks`)

| Release | Epic ID | Story ID | Task ID & الفئة | الوصف، القيمة، الاعتماديات، التعقيد، والخطر | المراجع ومعيار القبول (`DoD`) |
| :---: | :--- | :--- | :--- | :--- | :--- |
| `R0` | `EPIC-08-001` أمن وتحقق | `STORY-08-001` إغلاق ثغرات الإنتاج | `TASK-08-001` (`Security/Backend`) | إضافة `@RequirePermission` + DTOs + عزل `schoolId` بـ `listNotifications` + تحقق `addMembers` | `GAP-004/027/059/060`؛ اختبارات `403/400` خضراء (`Medium`) |
| `R0` | `EPIC-08-001` | `STORY-08-001` | `TASK-08-002` (`Mobile/Security`) | نقل توكن الجوال لـ `expo-secure-store` + استدعاء `read` في `GroupsPanel.tsx` | `GAP-007/027`؛ بقاء الجلسة بعد إعادة التشغيل (`Low`) |
| `R0` | `EPIC-08-001` | `STORY-08-002` تغطية و`PoC` | `TASK-08-003` (`QA`) | كتابة اختبارات `Unit + E2E` للوضع الحالي (`GAP-058`) وتجهيز بيئة `PoC` | `GAP-058`؛ `0` أخطاء عزل (`Medium`) |
| `R0` | `EPIC-08-001` | `STORY-08-002` | `TASK-08-004` (`Backend/DevOps`) | تنفيذ `PoC #1–#12` (البحث العربي، `msgSeq`، `Delta Sync`، `Redis Streams`، الوسائط) | `ADR-08-001..005`؛ تقارير قياس موثقة (`High`) |
| `R1` | `EPIC-08-002` نواة المراسلة | `STORY-08-003` نموذج البيانات | `TASK-08-005` (`Database`) | تصميم `Additive Migrations` للـ `Conversation/Message/MembershipSource/Outbox/SyncEvent` | `ADR-08-002`؛ فهارس وعزل `schoolId` (`High`) |
| `R1` | `EPIC-08-002` | `STORY-08-004` `Idempotency & Seq` | `TASK-08-006` (`Backend`) | تنفيذ `POST /messages` بـ `clientMessageId`, `msgSeq` ذري، و`Transactional Outbox` | `FR-08-004`, `NFR-08-002`؛ `0` تكرار (`High`) |
| `R1` | `EPIC-08-003` عضويات وتخصيص | `STORY-08-005` مزامنة المصادر | `TASK-08-007` (`Backend`) | مستمعو أحداث `SEC-04/05/10` + `MembershipSource` + `Nightly Reconciliation` | `FR-08-002`, `GAP-050`؛ سحب فوري عند النقل (`High`) |
| `R1` | `EPIC-08-003` | `STORY-08-006` أساس الصلاحيات والتخصيص | `TASK-08-008` (`Backend/Security`) | تطبيق `Permission Matrix` (`GAP-061`) + خدمة `CFG-08` (`PolicyVersion/Snapshot`) | `FR-08-003`, `CFG-08`؛ تقييد المعلم بصفوفه (`Medium`) |
| `R2` | `EPIC-08-004` المراسلة والقنوات | `STORY-08-007` القائمة والرد/التعديل | `TASK-08-009` (`Backend`) | نقاط `Unified List`، العدادات بدون `N+1`، الرد المرجعي، التعديل/الحذف، والبحث الداخلي | `FR-08-001/005/006/013A`, `GAP-053` (`Medium`) |
| `R2` | `EPIC-08-004` | `STORY-08-007` | `TASK-08-010` (`Mobile/Web`) | شاشة القائمة الموحدة والمحادثة، لوحة تفاصيل قابلة للطي، وحالات `Empty/Error/Revoked` | `DEC-08-UX-001/002`؛ دعم `RTL/LTR` (`High`) |
| `R2` | `EPIC-08-004` | `STORY-08-008` قنوات المدرسة | `TASK-08-011` (`Backend/Web/Mobile`) | إنشاء وبث قنوات المدرسة (`FR-08-017A`) + الأرشفة السنوية الأساسية (`FR-08-015A`) | `FR-08-015A/017A`؛ حفظ الأرشيف (`Medium`) |
| `R3` | `EPIC-08-005` الوسائط والـ Push | `STORY-08-009` رفع وتنزيل آمن | `TASK-08-012` (`Backend/DevOps`) | خدمة `Presigned/Multipart` + `Quarantine` + فحص `Magic Bytes`/فيروسات + `Thumbnail` | `FR-08-007`, `GAP-051`؛ رفض التنفيذيات (`High`) |
| `R3` | `EPIC-08-005` | `STORY-08-009` | `TASK-08-013` (`Mobile/Web`) | ضغط الصور، منتقي PDF، مسجل/مشغل الصوت (`1x/1.5x/2x`)، وإلغاء/استئناف الرفع | `FR-08-007`, `NFR-08-008` (`High`) |
| `R3` | `EPIC-08-005` | `STORY-08-010` `Push` و`Offline` | `TASK-08-014` (`Backend`) | `Push Worker` (`Expo/FCM/APNs`) + `Receipts` + `GET /sync` (`Delta Sync` + `Tombstones`) | `FR-08-008/009`, `GAP-025` (`High`) |
| `R3` | `EPIC-08-005` | `STORY-08-010` | `TASK-08-015` (`Mobile`) | طبقة `expo-sqlite` + `Offline Outbox` + `Gap Detection` + إلغاء Polling `8s` + `Deep Links` | `FR-08-008/009`, `NFR-08-009` (`High`) |
| `R4` | `EPIC-08-006` الحوكمة والترحيل | `STORY-08-011` البلاغات والتخصيص | `TASK-08-016` (`Backend/Web/Mobile`) | مسار البلاغات وتضارب المصالح و`AuditLog` + واجهة `Customization Center` | `FR-08-010`, `CFG-08`؛ حماية البلاغ (`Medium`) |
| `R4` | `EPIC-08-006` | `STORY-08-012` الترحيل والطيار | `TASK-08-017` (`Database/DevOps/QA`) | سكربت `Backfill + Validation + Compatibility Layer` + إطلاق `Pilot A` | `20-migration`, `15-pilot`؛ `Go/No-Go` (`High`) |
| `R5` | `EPIC-08-007` الميزات المتقدمة | `STORY-08-013` التفاعلات والبحث | `TASK-08-018` (`Backend/Web/Mobile`) | `Reactions`, `@Mentions`, البحث الشامل والمجلدات، `Typing`, `Slow Mode`, وكتم الإشعارات | `FR-08-011/012/013B/019..021` (`Medium`) |
| `R5` | `EPIC-08-007` | `STORY-08-014` المواضيع والتكامل | `TASK-08-019` (`Backend/Web/Mobile`) | واجهة ساعات المعلم + `Topics` (`A/B/C`) + ربط `bus.trip_event` و`PLEDGE_DUE` | `FR-08-014/016/018`, `GAP-026/031` (`Medium`) |
| `R6` | `EPIC-08-008` التوسع الوزاري | `STORY-08-015` القنوات الوزارية | `TASK-08-020` (`Backend/Web/Mobile`) | قنوات `SEC-03` + `AudienceSnapshot` + `Formal Acknowledgment` + تقارير `KPI` | `FR-08-017B`, `UNK-39/40` (`High`) |
| `R6` | `EPIC-08-008` | `STORY-08-016` التحجيم الأفقي | `TASK-08-021` (`DevOps/Backend`) | تفعيل `Redis Streams Adapter` + `Read Replicas` + اختبارات حمل `100K+` + توثيق التشغيل | `NFR-08-003`, `ADR-08-004`, `Doc` (`High`) |

*(ملاحظة: يكتمل الـ `Backlog` بمهام `Documentation` و`QA` المرافقة لكل إصدار `TASK-08-022` إلى `028` المربوطة في [17-master-execution-matrix.md](./17-master-execution-matrix.md)).*
