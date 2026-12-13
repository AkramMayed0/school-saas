# SEC-08 — المخطط الموحد لقطاع التواصل والمجموعات (`Unified System Blueprint`)

> **نطاق المرجع:** المرجع التنفيذي والتوثيقي الموحد لقطاع **التواصل والمجموعات والإشعارات (`SEC-08`)** داخل `School ERP`، مستخلصاً من 89 وثيقة تحليلية عبر خمس مراحل. القرار المعتمد صراحةً من صاحب المشروع هو **استبعاد `Bots` و`Bot Platform` (`DEC-08-008` `Accepted`)**، وتبقى `Mini Apps` خارج النطاق المقترح.
>
> **تنبيه الحوكمة:** لا تُعد القرارات المعمارية والتصميمية والوزارية الموصى بها معتمدةً نهائياً ما لم تُوسم بـ `Accepted`؛ كما لم يتم تعديل الكود أو قاعدة البيانات في هذه المرحلة.

---

## 1. الملخص التنفيذي

يهدف `SEC-08` إلى تحويل النواة الأولية الحالية (محادثات 1-on-1 منفصلة عن مجموعات `GroupPost` بلا مرفقات ولا `Push` ولا مزامنة عضوية) إلى **منصة تواصل تعليمية متكاملة** بديلة للواتساب في المدارس ومكاتب التربية والوزارة. يرتكز التصميم المقترح على:
1. **قائمة تواصل موحدة (`IA-C / UX-C` — `Proposed`)** تحفظ وصولاً سريعاً لتبويب الأكاديمية.
2. **مزامنة عضويات حية (`MembershipSource`)** مستمدة من `SEC-04/05/10` مع إلغاء فوري للصلاحية دون فترة سماح.
3. **بنية هجينة تدريجية (`ADR-08-001` — `Proposed`):** تبدأ بـ `NestJS Modular Monolith + MySQL + Transactional Outbox + Object Storage + Push + expo-sqlite` وتتوسع إلى `Redis` و`Read Replicas` وفق قياسات الحمل الفعلية.

---

## 2. دليل القراءة حسب الدور (`Role-Based Reading Guide`)

| الدور | الملفات ذات الأولوية القصوى | الغرض من القراءة |
| :--- | :--- | :--- |
| **`Business Analyst`** | `01`, `02`, `03`, `04`, `06`, `12`, `13`, `22`, `23` | الهيكل الهرمي، دورات العمل، قواعد التخصيص، ومصفوفة التتبع |
| **`Product Owner`** | `01`, `02`, `06`, `12`, `14`, `19`, `22` | حسم قرارات النطاق (`P0/P1/P2`)، التكلفة، والأسئلة المعلقة |
| **`UI/UX Designer`** | `02`, `04`, `05`, `08`, `10`, `12`, `14` | هيكل المعلومات (`IA-C`)، حالات الانقطاع، والهوية البصرية |
| **`Backend Developer`** | `03`, `05`, `07`, `09`, `11`, `13`, `15`, `16`, `17`, `20` | دورة العضويات، `Idempotency`، `msgSeq/syncSeq`، الصلاحيات، الترحيل |
| **`Mobile Developer`** | `05`, `07`, `08`, `09`, `10`, `14` | `expo-sqlite`، `Offline Outbox`، `Delta Sync`، رفع الوسائط، و`Push` |
| **`QA Engineer`** | `03`, `05`, `08`, `11`, `13`, `21`, `23` | حالات الخطأ، سحب الصلاحيات، سيناريوهات الانقطاع، ومعايير القبول |
| **`DevOps Engineer`** | `07`, `09`, `15`, `16`, `18`, `19`, `20` | مستويات النشر، التخزين، السعة والتكلفة، والمراقبة و`RPO/RTO` |

---

## 3. الفهرس النهائي وحالة الوثائق الـ 24

| # | الملف | الموضوع | الحالة |
| :---: | :--- | :--- | :---: |
| 00 | [00-README.md](./00-README.md) | الفهرس النهائي، الملخص التنفيذي، وشروط المرحلة القادمة | مكتمل |
| 01 | [01-sector-overview.md](./01-sector-overview.md) | الهيكل العام (`5` أقسام، `16` وظيفة، `16` عملية) وملكية القطاعات | مكتمل |
| 02 | [02-communication-model.md](./02-communication-model.md) | النموذج الموحد وفصل المحادثات عن المحتوى والميزات التنظيمية | مكتمل |
| 03 | [03-groups-membership-lifecycle.md](./03-groups-membership-lifecycle.md) | المجموعات (سنوية/دائمة/مؤقتة)، `MembershipSource`، و`16` حدثاً | مكتمل |
| 04 | [04-topics-discussions.md](./04-topics-discussions.md) | المواضيع (`Topics`)، النماذج `A/B/C`، وأثر التحويل | مكتمل |
| 05 | [05-messaging-lifecycle.md](./05-messaging-lifecycle.md) | دورة الرسالة، فصل التسليم عن المحتوى، و`msgSeq / syncSeq` | مكتمل |
| 06 | [06-channels-announcements.md](./06-channels-announcements.md) | قنوات المدرسة (`P0`) والوزارة (`P2`) و`AudienceSnapshot` ونسخ الإقرار | مكتمل |
| 07 | [07-media-attachments.md](./07-media-attachments.md) | الوسائط، `Presigned` vs `Multipart`، الفحص، والروابط الموقعة | مكتمل |
| 08 | [08-offline-sync.md](./08-offline-sync.md) | `expo-sqlite`، `Outbox`، `Tombstones`، وحماية المفاتيح والبيانات | مكتمل |
| 09 | [09-notifications.md](./09-notifications.md) | أولويات التنبيه، `Quiet Hours`، `Push`، وعزل المدارس | مكتمل |
| 10 | [10-chat-organization-search.md](./10-chat-organization-search.md) | التنظيم الشخصي، `Unread Counters`، والبحث بالعربية | مكتمل |
| 11 | [11-security-privacy-moderation.md](./11-security-privacy-moderation.md) | `Threat Model`، البلاغات، تضارب المصالح، و`Legal Hold` | مكتمل |
| 12 | [12-customization-governance.md](./12-customization-governance.md) | سجل `CFG-08` (`34` معرفاً مستقلاً) والقوالب الثلاثة | مكتمل |
| 13 | [13-roles-permissions.md](./13-roles-permissions.md) | مصفوفة `AS-IS` و`TO-BE` (`11` دوراً) وجدول `RACI` | مكتمل |
| 14 | [14-user-experience.md](./14-user-experience.md) | تجربة المستخدم (`11` مجموعة شاشات، الهوية `#204D3B`، والروابط) | مكتمل |
| 15 | [15-technical-architecture.md](./15-technical-architecture.md) | المستويات الأربعة (`Pilot` -> `National`) ومخططات `C4` | مكتمل |
| 16 | [16-data-model.md](./16-data-model.md) | النماذج الثلاثة (`Current ER`, `Conceptual`, `Logical`) و`22` مفهوماً | مكتمل |
| 17 | [17-cross-sector-integrations.md](./17-cross-sector-integrations.md) | `Event Catalog` (`EVT-08-001..010`) ومصفوفة التكامل (`INT-08-01..10`) | مكتمل |
| 18 | [18-reports-indicators.md](./18-reports-indicators.md) | سجل المؤشرات (`KPI-08-001A..011`) وضوابط الخصوصية | مكتمل |
| 19 | [19-capacity-cost-model.md](./19-capacity-cost-model.md) | نموذج السعة والتكلفة القابل لإعادة الحساب (`12/24/36` شهراً) | مكتمل |
| 20 | [20-migration-compatibility.md](./20-migration-compatibility.md) | جرد الكيانات، مصفوفة التحويل، مراحل الترحيل، و`Rollback` | مكتمل |
| 21 | [21-requirements-acceptance-tests.md](./21-requirements-acceptance-tests.md) | سجل `25 FR` و`12 NFR` و`14` تصنيف اختبار وربط `PoC` الـ `12` | مكتمل |
| 22 | [22-gaps-decisions-scope.md](./22-gaps-decisions-scope.md) | سجل الفجوات والقرارات وخريطة النطاق (`Pilot A` vs `B`) | مكتمل |
| 23 | [23-master-traceability-matrix.md](./23-master-traceability-matrix.md) | مصفوفة التتبع الشاملة وتقرير التغطية | مكتمل |

---

## 4. أهم القرارات المعلقة، المخاطر، وشروط الانتقال إلى `Phase 07`

- **أهم القرارات المعلقة للاعتماد:** نموذج البيانات الموحد (`ADR-08-002`)، التشفير والاطلاع الرقابي (`DEC-08-004` / `ADR-08-006`)، مزود تخزين الوسائط (`ADR-08-005`: `R2` أم `MinIO`)، نموذج المواد `A/B/C` (`DEC-08-002`)، ونطاق الطيار (`Pilot A` vs `B` — `DEC-08-005`).
- **أهم المخاطر:** الثغرات القائمة في الإنتاج (`GAP-027, 059, 060, 061, 004, 007`)، انعدام الاختبارات الآلية (`GAP-058`)، وأداء البحث العربي وتزامن `msgSeq`.
- **شروط الانتقال إلى `Phase 07` (التخطيط الهندسي والتنفيذ):**
  1. مراجعة واعتماد صاحب المشروع لقرارات النطاق والأمان الحاكمة (`DEC-08-002..007`, `ADR-08-001..006`).
  2. إغلاق `Security Release Blockers` وتغطيتها باختبارات `Unit + E2E` قبل إطلاق أي ميزة جديدة.
  3. تنفيذ تجارب `PoC #1–#12` الحرجة للتحقق من الفرضيات التقنية قبل الترحيل الكامل.
