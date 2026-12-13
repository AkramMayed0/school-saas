# 07 — معمارية مزامنة العضويات والصلاحيات (`Membership & Authorization`)

## 1. مصدر الحقيقة وآلية المزامنة الثلاثية

تظل جداول `SEC-02/04/05/10` هي **المصدر الموثوق (`Source of Truth`)** لجميع العضويات الأكاديمية، وتُدار عضوية `SEC-08` عبر ثلاث آليات متكاملة:
1. **`Event-Driven Materialized Membership`:** عند تسجيل/نقل/تخرج طالب أو تعيين/إزالة معلم أو راكب حافلة، يُكتب حدث في `OutboxEvent`، فيُحدّث العامل (`Worker`) جدول `MembershipSource` ويعيد احتساب `ConversationParticipant`.
2. **`On-Demand Policy Verification`:** لا يُكتفى بوجود صف `ConversationParticipant` لإثبات الصلاحية؛ بل يتحقق الحارس من نشاط `User` و`SchoolMembership` وحالة الصلاحية اللحظية (مخبأة في Redis بـ TTL قصير + إبطال فوري).
3. **`Periodic Reconciliation`:** مهمة مجدولة ليلية تقارن قوائم الشعب والحافلات النشطة في ERP مع `MembershipSource` لإصلاح أي انحراف ناتج عن أعطال مؤقتة.

---

## 2. فصل الحقوق ومعالجة `Race Conditions`

- **فصل الصلاحيات:**
  - **العضوية (`Membership`):** هل للمستخدم `MembershipSource` صالح (أكاديمي/يدوي/مفوض/مؤقت مع `effectiveFrom/effectiveTo`)؟
  - **حق القراءة (`Read`)** vs **حق الإرسال (`Post/Reply`)** vs **حق الإدارة (`Moderate`)** vs **الوصول التاريخي (`visibleFromSeq`)**.
- **معالجة `Race Condition` بين الإرسال وتغيير القيد:**
  - عند سحب التكليف أو نقل الطالب، يُبطل مفتاح Redis الخاص بالمستخدم فوراً؛ **وفي حال تعطل `Cache Invalidation` في Redis**، يضمن قصر مدة `TTL` (مثلاً `30–60` ثانية) + فحص `tokenVersion` وقيد العضوية مباشرة من `MySQL` عند العمليات الحرجة (`sendMessage` / `WS handshake`) عدم استمرار الصلاحية المسحوبة.
