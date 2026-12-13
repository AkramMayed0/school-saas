# 14 — تجربة المستخدم وتصميم التفاعل (`User Experience & Interaction Design`)

> **تنبيه الحوكمة:** تبقى التوصية المبدئية (`IA-C` و`UX-C` الهجين) بحالة **`Proposed`** دون اعتماد نهائي؛ ولم يبدأ `High-Fidelity Design` أو تعديل الواجهات.

## 1. اختلاف التجربة حسب الدور والجهاز (مع الحفاظ على الوصول للأكاديمية)

- **الجوال (`Expo`):** يحافظ على تبويب **`الأكاديمية`** (الحضور، الواجبات، الدرجات) مستقلاً وسريعاً بضغطة واحدة، دون فرض تنقل موحد جامد لجميع الأدوار:
  - **الطالب:** يركز على مواده/فصله والملفات والبحث، مع إخفاء أدوات الإدارة ومنع مراسلة الطلاب.
  - **ولي الأمر:** يركز على بطاقات الأبناء/المدارس، تنبيهات الغياب والحافلة، ومعلمي أبنائه.
  - **المعلم:** يركز على صفوفه، المرفقات والصوتيات، ومبدل ساعات العمل (`GAP-026`).
  - **الإدارة:** تركيز على لوحة سطح المكتب (`Admin Web`) ثلاثية الأعمدة (قائمة + محادثة + لوحة تفاصيل **قابلة للإخفاء والطي**) لإدارة القنوات، مركز التخصيص، ومراجعة البلاغات.
- **الهوية البصرية:** الأخضر المؤسسي (`#204D3B` / `#2E8B62` ليلي)، الذهبي الدافئ (`#B49A65`)، والخلفيات المحايدة الدافئة (`#F4F5F0` / `#F7F7F3`)، وخط `IBM Plex Sans Arabic`، مع `RTL/LTR` المختلط وأهداف لمس `>= 44x44pt`.

---

## 2. مصفوفة الشاشات الـ 14 (المتطلبات، الصلاحيات، وحالات الخطأ)

| # | الشاشة / المكون | المتطلبات (`FR`) | الصلاحيات الحاكمة | حالات `Empty / Loading / Error / Offline / Revoked` |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **`Information Architecture & Nav`** | `FR-08-001` | حسب الدور النشط | إخفاء تبويب الإدارة عن الطالب/ولي الأمر |
| 2 | **`Unified Chat List` & `Folders`** | `FR-08-001`, `FR-08-013B` | `schoolId` النشط | `Empty`: دعوة بدء؛ `Offline`: شريط عدم اتصال + `SQLite` |
| 3 | **`Conversation Screen`** | `FR-08-004/005/006/011` | `Permission Matrix` | `Pending` 🕒، `Failed` ⚠️، `Revoked`: إخفاء الإدخال بلافتة |
| 4 | **`Group Details` & `Topics`** | `FR-08-002/018/019` | المشرف/الرائد | `Revoked`: قراءة فقط/منع تعديل؛ تنبيه رؤية `Topics` للجميع |
| 5 | **`Channels & Announcements`** | `FR-08-017A/B` | ناشر القناة | منع النشر `403` لغير المخولين؛ زر إقرار للتعاميم الملزمة |
| 6 | **`Media & Attachments`** | `FR-08-007` | عضو مصرح له | `Paused/Retry` عند الانقطاع؛ `Error` للملفات المرفوضة |
| 7 | **`Search (In-Chat & Global)`** | `FR-08-013A/B` | نتائج مقيدة بالصلاحية | `Empty`: لا نتائج مطابقة؛ `Offline`: بحث محلي في `SQLite` |
| 8 | **`Offline Banner & Outbox`** | `FR-08-009` | سياق محلي معزول | `Offline` / `Reconnecting` / `Syncing` / `SessionExpired` |
| 9 | **`Notification Center`** | `FR-08-008`, `FR-08-016` | معزول بـ `schoolId` | `Empty`: لا إشعارات؛ فحص `403` عند فتح `Deep Link` |
| 10 | **`Customization Center`** | `FR-08-014B`, `CFG-08` | مخولو الإدارة (+ ساعات للمعلم) | إخفاء كامل عن الطالب/ولي الأمر؛ قفل عناصر `Locked` |
| 11 | **`Moderation & Reports`** | `FR-08-010` | مراجع بلا تضارب مصالح | تصعيد عند تضارب المصالح؛ رسالة مهذبة عند `403` |

---

## 3. روابط نماذج الـ `Wireframes` وخطة اختبارات قابلية الاستخدام

- **النماذج التخطيطية منخفضة الدقة وتدفقات المستخدم:** [15-wireframes-user-flows.md](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-08-communication-groups/phase-05-user-experience/15-wireframes-user-flows.md)
- **خطة اختبار قابلية الاستخدام (`9` سيناريوهات):** [16-usability-test-plan.md](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-08-communication-groups/phase-05-user-experience/16-usability-test-plan.md)
- **فهرس المرحلة الخامسة:** [Phase 05 README](../../strategic-analysis/09.5-deep-workflow-benchmarking/SEC-08-communication-groups/phase-05-user-experience/00-README.md)
