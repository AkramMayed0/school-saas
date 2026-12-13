# 10 — قوالب إجراءات العمل وقواعد العمل (`Workflow Templates & Business Rules`)

## 1. التوجه التصميمي: قوالب محمية لا محرك عام (`FR-11-11`, `FR-11-12`)
بدلاً من بناء `Generic Workflow Engine` معقد ومؤجل، يعتمد `SEC-11` على **`Configurable Workflow Templates`** فوق **`Shared Guarded State Machine Components`** يمتلك فيها كل قطاع الانتقالات الأساسية الخاصة بسلامة بياناته، بينما يخصص المسموح منه عبر القالب.

> **حظر أمني صارم (`BR-11-09`):** **يُمنع منعاً باتاً** السماح للمستخدم بكتابة أو تنفيذ **`Arbitrary JavaScript` أو `SQL`** داخل شروط أو قواعد إجراءات العمل.

---

## 2. مكونات القالب وأمثلة تطبيقية عبر القطاعات

| المثال التطبيقي | الحالات والانتقالات الأساسية (`Fixed Core`) | ما يخصصه القالب (`Configurable Template`) |
| :--- | :--- | :--- |
| **`Student Admission`** (`SEC-05`) | `APPLIED → ENROLLED` أو `REJECTED` | تفعيل مرحلة الحجز المؤقت، طلب موافقة مالية، المستندات المطلوبة |
| **`Temporary Enrollment`** (`SEC-05`) | `RESERVED → ENROLLED` أو `EXPIRED/CANCELLED` | مدة حجز المقعد، تفعيل رسم الحجز، التحويل التلقائي عند السداد |
| **`Student Transfer`** (`SEC-05`) | `REQUESTED → APPROVED → EXECUTED` | عدد خطوات الاعتماد، إشعار ولي الأمر، شرط إخلاء الطرف |
| **`Academic Rollover`** (`SEC-04`) | `PREVIEW → VALIDATED → EXECUTED` | سياسة نسخ الخطط/الشعب، معالجة المعيدين، إلزام المعاينة |
| **`Financial Approvals`** (`SEC-07`) | `PENDING → APPROVED / REJECTED` | عتبات المبالغ (`Thresholds`)، سلسلة المعتمدين (`1–3` أدوار معتمدة) |
| **`Communication Moderation`** (`SEC-08`) | `REPORTED → UNDER_REVIEW → RESOLVED` | الجهة المستلمة للبلاغ، تفعيل الإقرار الرسمي (`Ack`) للتعاميم |

- **عناصر كل قالب:** `Allowed States`، `Allowed Transitions`، `Transition Conditions` (تعاريف مصادق عليها فقط)، `Required Permissions`، `Approval Steps`، `Required Data`، `Validation Rules`، `Side Effects` (أحداث)، `Rejection & Cancellation`، `Exceptional Cases`، **`Workflow Versioning`** (حفظ نسخة القالب مع المعاملات الجارية **`In-flight Transactions`** حتى لا تتعطل أو تنكسر عند تحديث القالب).
