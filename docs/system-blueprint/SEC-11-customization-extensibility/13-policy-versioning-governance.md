# 13 — إصدار السياسات والحوكمة (`Policy Versioning & Governance`)

## 1. دورة حياة النسخة (`Draft → Validate → Preview → Approval → Publish → Effective → Superseded`)
- **نسخ غير قابلة للتعديل (`Immutable Published Versions`):** كل نشر أو `Rollback` ينشئ نسخة جديدة.
- **النشر المجدول (`Effective Dates`):** **لا تُلغى السياسة السارية حالياً عند نشر سياسة بتاريخ سريان مستقبلي**؛ بل تبقى الحالية `Effective` حتى يحين تاريخ السريان الجديد.
- **النشر الذري والتزامن (`Atomic Publishing` & `Optimistic Concurrency`):** فحص `expectedVersion` (`409 Conflict` عند التعديل المتزامن) بعد عرض **`Change Diff`** و**`Impact Analysis`**.
- **سجل التدقيق (`Audit History`):** يسجل كل عملية مع **حجب الأسرار والقيم الحساسة (`Redaction`)**.

---

## 2. اتساق السياسات الأمنية مقابل `PolicySnapshot` المصغر
- **عدم الاكتفاء بـ `Pub/Sub` (`Security Policy Consistency`):** **إبطال الـ `Cache` عبر `Pub/Sub` وحده لا يكفي لضمان إلغاء الصلاحيات**؛ لذا يُلزم التصميم بالتحقق من `PolicyVersion / AuthorizationVersion` مقابل مصدر موثوق (`DB / Authoritative Store`) في الحالات الحساسة.
- **معالجة الحالات الست الحرجة:**
  - `Lost Invalidation Event` & `Stale Cache` & `Multiple API Instances`: كشف عدم تطابق رقم الإصدار والرجوع للمصدر الموثوق فوراً.
  - `Existing WebSocket Sessions`: إعادة فحص الصلاحية/الإصدار عند الأحداث الحساسة وإغلاق الغرف المسحوبة صلاحيتها.
  - `Queued Background Jobs`: إعادة التحقق من الصلاحية والوحدة المفعلة وقت تنفيذ المهمة لا وقت جدولتها فقط.
  - `Concurrent Requests`: عزل القراءة عن النشر الذري و**رفض أي عملية يتعذر التحقق من صلاحيتها الأمنية (`Fail-closed`)**.
- **السياسات التشغيلية والمعاملات:** تسري وفق `Effective Date`؛ ويُحفظ **`PolicySnapshot` مصغر** (أو مرجع `policyVersionId`) **فقط للمعاملات التي تتطلب إعادة تفسير تاريخية** (مثل رسوم الحجز في `enrollmentConfig` أو الإقرار الرسمي في `SEC-08`) **دون تخزين لقطة كاملة لجميع إعدادات المدرسة في كل معاملة**.
- **`Rollback`:** ينشئ نسخة جديدة تعيد القيم السابقة ولا يلغي المعاملات المنفذة سابقاً تلقائياً.
