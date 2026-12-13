# 17 — الأولويات المقترحة ونطاق التأسيس (`Priorities & Foundation Scope`)

> **تنبيه:** المجموعات التالية **مقترحة للدراسة** وليست `Release Roadmap` معتمدة؛ ويلزم مراجعتها في `Phase 04` وتقدير الجهد الفعلي.

## 1. المجموعات الأربع المقترحة

| المجموعة | المكونات المقترحة | الهدف |
| :--- | :--- | :--- |
| **1. `Foundation`** | `Sector Registration Contracts` (`FR-11-01, 03`)، `Permission Registration` (`Deny-by-default`, `FR-11-02, 15`)، `Typed Configuration` (`FR-11-09, 21`)، `Entity Registration` (`FR-11-05`)، `Tenant Isolation`، و`Audit & Security` (`NFR-11-01, 02, 04`) | إغلاق الثغرات الأمنية (`GAP-004/006/063`) وتجهيز المنصة لاستقبال أي قطاع جديد بأمان |
| **2. `Core Customization`** | `Dynamic Fields` لـ `STAFF/PARENT/CLASSROOM` (`FR-11-06, 20`)، `Form Customization` الأساسية (`FR-11-07`)، `Configuration Governance & Policy Versioning` (`FR-11-10, 13, 14`)، `Module Enablement` (`FR-11-04`)، ومركز التخصيص (`FR-11-16, 17`) | تمكين المدارس من تخصيص بياناتها وسياساتها ضمن حوكمة واضحة |
| **3. `Advanced Customization`** | `Conditional Forms` (`FR-11-08`)، `Workflow Templates` (`FR-11-11, 12`)، `Templates & Reporting Customization` (`FR-11-19`)، و`Dashboard Customization` (`FR-11-18`) | تقديم قدرات `Bounded Low-code` متقدمة |
| **4. `Future Capabilities`** | `Ministry-level Governance` (`UNK-41`)، `Advanced Low-code`، و`External Extensions` | مؤجلة لحين التحقق الميداني ونضج النواة |

---

> **فصل النطاقين:** يركز **`Foundation`** على العقود التأسيسية، الأمان، `Typed Registry`، والعزل التي لا غنى عنها لبناء أي قطاع، بينما يركز **`Core Customization`** على واجهات الإدارة الذاتية للمدرسة وتوسيع الحقول والنماذج والحوكمة اليومية.

## 2. الحد الأدنى اللازم لبدء تطوير `SEC-08` دون انتظار اكتمال `SEC-11`

حتى لا يتعطل فريق تطوير قطاع التواصل والمجموعات (`SEC-08`)، يكفيه من **`Foundation`** توفير **5 عناصر فقط** كبداية، **مع الحفاظ الكامل على جميع بوابات الأمان (`R0 Security Gates`) في خارطة `SEC-08` (`GAP-004`, `GAP-006`, `GAP-007`, `GAP-027`, `GAP-058`, `GAP-059`, `GAP-060`, `GAP-061`) وعدم اختزالها في `GAP-004` و`GAP-006` وحدهما**:
1. **`Typed Sector Manifest` مبسط لـ `SEC-08`** يعلن مفاتيح الصلاحيات و`CFG-08-*` وعقد التفعيل في `SchoolModule`.
2. **تسجيل صلاحيات `SEC-08` بوضع `Deny-by-default`** مع إغلاق `GAP-004` و`GAP-006` (`@RequirePermission` + `AuditLog`).
3. **قراءة/كتابة `CFG-08-*` بصورة `Typed`** عبر سجل الإعدادات، مع فصل `User Preferences` (`CFG-08-010B, 016A/B/C`) عن إعدادات المدرسة.
4. **آلية تطبيق فوري وإبطال Cache للسياسات الأمنية** (`CFG-08-005/006`) و`PolicySnapshot` للتعاميم الملزمة (`CFG-08-008B`).
5. **عقود أحداث وخدمات صريحة** مع `SEC-04` و`SEC-05` لمزامنة العضويات (`GAP-050`) دون وصول مباشر لجداولها.
