# 17 — التكامل مع القطاعات الأخرى (`Cross-Sector Integrations`)

> **مبادئ حاكمة:**
> 1. قطاع `SEC-08` مستهلك للأحداث؛ **ولا يملك** بيانات القيد الدراسي أو الدرجات أو المالية أو النقل.
> 2. **إرسال ملف داخل المحادثة (`SEC-08`) منفصل كلياً عن تسليم واجب رسمي في `SEC-06`**.
> 3. **معالجة الأحداث المتأخرة والمكررة والمتعارضة:** كل حدث يحمل **`eventId` فريداً** (مفتاح `Idempotency` — ولا يُستخدم `schemaVersion` وحده كمفتاح أبداً)، مع **`aggregateVersion` / `occurredAt`** لرفض الأحداث الأقدم من الحالة المحفوظة، وفصل **سحب الصلاحية الفعلي الفوري** عن تحديث سجل العضوية.
> 4. عند تعطل مصدر السياسة (`SEC-11`)، **لا يُستخدم `Safe Default` قد يمنح صلاحيات إضافية**؛ بل يُطبق مبدأ **`Fail-Closed` أمنياً** مع الحفاظ على استقلال العمليات الأكاديمية والمالية عند تعطل `SEC-08`.

## 1. سجل الأحداث المستقل (`Event Catalog`)

| Event Type ID | اسم الحدث | الحالة (`AS-IS` vs `TO-BE`) | المالك / المصدر | `Schema Version` | مثال `Idempotency Key` (`eventId`) |
| :--- | :--- | :---: | :--- | :---: | :--- |
| `EVT-08-001` | `student.absent` | **موجود فعلياً** (`attendance.service.ts:73`) | `SEC-07` (`AttendanceService`) | `v1` | `uuid` فريد للحدث + `aggregateVersion` |
| `EVT-08-002` | `bus.trip_event` | **مُطلق بلا مستمع** (`transport.service.ts:206`, `GAP-031`) | `SEC-10` (`TransportService`) | `v1` | `uuid` فريد لكل `tripEventId` |
| `EVT-08-003` | `finance.pledge_due` | **مباشر في DB** (`finance.service.ts:326`, `GAP-057D`) | `SEC-09` (`FinanceService`) | `v1` | `uuid` فريد للتنبيه المالي |
| `EVT-08-004` | `school.module.updated` | مقترح (`TO-BE`) | `SEC-01` | `v1` | `uuid` + `aggregateVersion` |
| `EVT-08-005` | `user.access.revoked` | مقترح (`TO-BE`) | `SEC-02` | `v1` | `uuid` + `tokenVersion` |
| `EVT-08-006` | `org.hierarchy.updated` | مقترح (`TO-BE` — `SEC-03`) | `SEC-03` | `v1` | `uuid` + `aggregateVersion` |
| `EVT-08-007` | `academic.assignment.changed` | مقترح (`TO-BE`) | `SEC-04` | `v1` | `uuid` + `aggregateVersion` |
| `EVT-08-008` | `student.enrollment.changed` | مقترح (`TO-BE`) | `SEC-05` | `v1` | `uuid` + `aggregateVersion` |
| `EVT-08-009` | `assessment.published` | مقترح (`TO-BE`) | `SEC-06` | `v1` | `uuid` + `aggregateVersion` |
| `EVT-08-010` | `policy.version.updated` | مقترح (`TO-BE`) | `SEC-11` | `v1` | `uuid` + `policyVersion` |

---

## 2. مصفوفة التكامل عبر القطاعات العشرة

| Int ID | القطاع | Event Type ID | السلوك عند الفشل و`Retry` | `Reconciliation` & `Audit` | معيار القبول |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `INT-08-01` | `SEC-01` المنصة | `EVT-08-004` | `Fail-Closed` عند تعطيل الوحدة | تدقيق يومي + `AuditLog` | منع الوصول فوراً عند تعطيل الموديل |
| `INT-08-02` | `SEC-02` الهوية | `EVT-08-005` | إبطال فوري للـ WS/API + `Retry` | `Nightly Reconcile` + `AuditLog` | رفض فوري `401/403`؛ طرد WS |
| `INT-08-03` | `SEC-03` الوزارة | `EVT-08-006` | إيقاف البث العابر عند فشل التحقق | `Nightly Reconcile` | عزل مدارس المكتب فقط |
| `INT-08-04` | `SEC-04` الأكاديمية | `EVT-08-007` | لا يعطل الجدول؛ `Outbox Retry` | `Nightly Reconcile` (`KPI-08-011`) | سحب فوري لصلاحية المعلم المنتهي |
| `INT-08-05` | `SEC-05` شؤون الطلاب | `EVT-08-008` | لا يعطل القيد؛ سحب فوري + `Retry` | `Nightly Reconcile` (`KPI-08-011`) | سحب وصول المنقول فوراً |
| `INT-08-06` | `SEC-06` التقييم | `EVT-08-009` | لا يعطل حفظ الواجب/النتيجة؛ `Push` غير مضمون | مطابقة الإشعارات المعلقة | وصول إشعار معزول بـ `schoolId` |
| `INT-08-07` | `SEC-07` الحضور | `EVT-08-001` | لا يعطل التحضير؛ `Outbox Retry` | `Outbox Monitor` | إنشاء `ABSENCE` وبثه |
| `INT-08-08` | `SEC-09` المالية | `EVT-08-003` | لا يعطل الفوترة؛ `Retry` | مطابقة `Outbox` | بث `PLEDGE_DUE` عبر `WS` و`Push` |
| `INT-08-09` | `SEC-10` النقل | `EVT-08-002` | لا يعطل الرحلة؛ `Outbox Retry` | `Nightly Reconcile` لركاب الحافلة | بث تنبيه الصعود/النزول للأهل |
| `INT-08-10` | `SEC-11` التخصيص | `EVT-08-010` | إبطال Cache + `Fail-Closed` (لا يمنح صلاحية إضافية) | فحص دوري لـ `PolicyVersion` | تطبيق فوري للسياسة المحدثة |
