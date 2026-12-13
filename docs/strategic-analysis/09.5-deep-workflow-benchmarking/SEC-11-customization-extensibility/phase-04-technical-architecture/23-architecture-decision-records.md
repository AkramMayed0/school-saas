# 23 — سجلات القرارات المعمارية (`Architecture Decision Records — ADRs`)

> **تنبيه إلزامي:** جميع القرارات أدناه بحالة **`Proposed`** (مقترحة للمراجعة)؛ **ولا يُعد أي منها `Accepted` دون موافقة صريحة من صاحب المشروع**.

| ADR ID | القرار المقترح (`Proposed Decision`) | الارتباط بـ `DEC-11` | البدائل المدروسة | المبرر والمقايضات (`Rationale & Trade-offs`) | المخاطر والتحقق المطلوب | الحالة |
| :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| `ADR-11-01` | اعتماد `Modular Monolith` + `Explicit Central Manifest Registration` | `DEC-11-01` | `Runtime Plugins`, `Runtime Discovery` | أبسط وأعلى `Type Safety` في `NestJS/TS`؛ يتطلب سطر تسجيل مركزي عند إضافة قطاع | `PoC #1`: فحص `DAG` وسرعة الإقلاع | `Proposed` |
| `ADR-11-02` | استخدام `Hybrid Registration` (`VARCHAR` + `EntityRegistry`) لتسجيل الكيانات | `DEC-11-07` | `Central Enum`, `EAV` | يلغي تعديل `Enum` المركزي عند إضافة كيان مع إبقاء `Type Safety` | `PoC #4`: توافق `Prisma` والترحيل | `Proposed` |
| `ADR-11-03` | الإبقاء على `Hybrid Core + JSON Dynamic Fields` وتوسيعه | `DEC-11-02` | `EAV`, `Dynamic DDL` | يتجنب أقفال `MySQL DDL` وتعقيد `EAV`؛ الفلترة المعقدة محدودة دون فهارس | قياس أداء البحث عند التوسع | `Proposed` |
| `ADR-11-04` | تخزين الإعدادات كصفوف ذرية `Typed` مع تفكيك المفاتيح المجمعة | `DEC-11-05` | كائن JSON واحد بالمدرسة | يمكّن الوراثة والتجاوز والتدقيق على مستوى المفتاح الفردي (`Per-Setting`) | `PoC #6`: سلامة `Backfill` و`Shadow Reads` | `Proposed` |
| `ADR-11-05` | حصر نطاق الوراثة الأولي في `Platform` و`School` + `User Prefs` | `DEC-11-06` | تفعيل طبقة الوزارة الآن | يمنع منح صلاحيات وزارية غير محققة (`UNK-41`) مع جاهزية التوسع لاحقاً | التحقق الميداني من `UNK-41` | `Proposed` |
| `ADR-11-06` | محرك شروط تصريحية عبر `Typed AST` في `@school-saas/shared` | `DEC-11-03` | `eval/JS`, `SQL expressions` | يضمن الأمان ومنع حقن الأكواد وتوحيد التقييم بين الخادم والواجهة | `PoC #5`: فحص `DAG` وتقييم `null` | `Proposed` |
| `ADR-11-07` | استخدام `Configurable Workflow Templates` فوق `Guarded State Machine` | `DEC-11-03` | `Generic Workflow Engine` | يلبي تخصيص الموافقات والخطوات دون تعقيد محرك عام | مراجعة `SEC-05/07` للانتقالات | `Proposed` |
| `ADR-11-08` | `Cache` محلي بمفاتيح إصدار + إبطال فوري + `Fail-closed` للأمن | `DEC-11-04` | `TTL` فقط، `Redis` إلزامي منذ البداية | لا يفرض `Redis` في النشر الأحادي، مع دعم `Pub/Sub` لاحقاً وأمان فوري | `PoC #3`: تعدد الخوادم وفشل الإبطال | `Proposed` |
| `ADR-11-09` | فرض `Deny-by-default` على صلاحيات كل قطاع جديد | `DEC-11-04` | وراثة تلقائية للأدوار الإدارية | يمنع تسرب الصلاحيات غير المقصود للمدارس والأدوار القائمة | اختبارات التكامل مع `SEC-02` | `Proposed` |
| `ADR-11-10` | إطلاق حزمة `Foundation` مصغرة لـ `SEC-08` مع انتقال تدريجي | `DEC-11-08` | انتظار `SEC-11` كاملاً، `Big Bang` | يسرّع تطوير `SEC-08` دون كسر بوابات الأمان `R0` أو تأخير المشروع | مراجعة `GAP-004/006` و`R0 Gates` | `Proposed` |
