# 15 — سجل الفجوات والمعلومات المجهولة والقرارات (`Gaps, Unknowns & Decisions`)

## 1. الفجوات المرتبطة بقطاع `SEC-11` (الحفاظ على المعرفات السابقة + الجديدة)

| المعرف | الأولوية | الفجوة المثبتة وأدلة الكود |
| :--- | :---: | :--- |
| `GAP-032` | `P2` | **قصر الحقول الديناميكية على `STUDENT` فقط:** `SUPPORTED_PHASE1_ENTITIES` في `custom-fields.service.ts:53-55` تحظر `STAFF, PARENT, CLASSROOM, BUS, INVOICE` رغم وجودها في Prisma. |
| `GAP-033` | `P1` | **عدم عرض `StudentPolicySettingsPanel`:** مستوردة في `dashboard/page.tsx:114` وغير معروضة في الواجهة رغم وجود `GET/PUT /school-admin/student-policy`. |
| `GAP-004` | `P1` | **غياب `@RequirePermission` عن مسارات التخصيص والوحدات:** منها `CustomFieldsController`، `GroupsController`، `CommunicationController`. |
| `GAP-006` | `P1` | **قصور تغطية `AuditLog`:** لا يسجل تعديلات `enrollmentConfig`, `studentPolicyConfig`, `gradingConfig` أو `Finance/Communication`. |
| `GAP-038` | `P2` | **إعدادات مهملة في `enrollmentConfig`:** حقول `enableInitialPayment` مخزنة ومطبعة في Shared ولا تطبق في `createStudent`. |
| `GAP-062` *(جديد)* | `P1` | **تبعثر التخصيص وغياب `PolicyVersion / Snapshot`:** كل سياسة في عمود JSON منفصل على `School`، والتحديث يكتب فوق القيم القديمة مباشرة بلا إصدارات أو معاينة أو تراجع. |
| `GAP-063` *(جديد)* | `P1` | **الاقتران الضيق الموزع (`Tight Coupling`) عند إضافة قطاع:** إضافة قطاع جديد تتطلب تعديل `5–7` ملفات موزعة يدوياً (`enum ModuleKey`, `permissions.ts`, `custom-fields.service.ts`, وقوائم Web/Mobile) والوصول المباشر لجداول القطاعات الأخرى عبر Prisma، كما لا ترث المدارس القائمة صلاحيات القطاع الجديد تلقائياً. *(تنبيه: نمط `Compile-time Modularity` مقبول ولا يُعد غياب `Runtime Plugins` فجوة بحد ذاته).* |
| `GAP-064` *(جديد)* | `P2` | **غياب الشروط في النماذج الديناميكية (`Conditional Visibility/Required`):** لا يدعم `CustomFieldDefinition` إظهار أو إلزام حقل بناءً على قيمة حقل آخر. |

---

## 2. المعلومات المجهولة والقرارات المبدئية (`UNK` & `DEC-11`)

- **`UNK-28` (من السجل الموحد):** ما الكيانات ذات الأولوية لتفعيل الحقول الديناميكية بعد الطالب (الموظف، الشعبة، الفاتورة، الحافلة)؟
- **`UNK-41` *(جديد)*:** ما هي حدود التخصيص التي تملكها المدرسة مقابل الإدارة التعليمية أو الوزارة (`Locked / Bounded / Default / Local`) عند اعتماد `SEC-03`؟
- **`UNK-42` *(جديد)*:** هل تحتاج المنصة مستقبلاً لدعم قطاعات جديدة بالكامل (`HR`, `Library`, `Inventory`) ضمن خطة المنتج أم تبقى خارج النطاق؟
- **قرارات مؤجلة لما بعد المرحلة الثانية (`Benchmarking`):** اختيار بنية `PolicyVersion/Snapshot`، توحيد مركز التخصيص (`Unified Customization Center`)، وآلية تسجيل الوحدات (`Registry Contracts`) — **لا يُعتمد أي حل معماري الآن**.
