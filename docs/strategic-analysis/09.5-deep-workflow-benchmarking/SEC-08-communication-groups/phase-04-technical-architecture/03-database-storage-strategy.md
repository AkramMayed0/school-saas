# 03 — استراتيجية قاعدة البيانات والتخزين (`Database & Storage Strategy`)

> **تاريخ مراجعة المصادر:** `2026-12-13`  
> **المصادر الرسمية:** [MySQL 8.0 Partitioning](https://dev.mysql.com/doc/refman/8.0/en/partitioning.html) | [PostgreSQL Documentation](https://www.postgresql.org/docs/current/)

---

## 1. ملاءمة `MySQL 8` الحالية مقابل `PostgreSQL`

> **قاعدة هندسية:** لا يُقترح استبدال قاعدة البيانات لمجرد تفضيل تقنية أخرى؛ `MySQL 8` الموجودة حالياً قادرة تقنياً على خدمة `SEC-08` لمئات الآلاف من المستخدمين بشرط ضبط الفهارس ونمط الاستعلام.

| البعد الهندسي | `MySQL 8` (الحالية في `school-saas`) | `PostgreSQL` (بديل للمقارنة فقط) |
| :--- | :--- | :--- |
| **`Cursor Pagination` & `Composite Indexes`** | ممتازة عبر `InnoDB` Clustered Index وفهارس `(conversationId, seq)` أو `(createdAt, id)` | ممتازة؛ تدعم أيضاً `Partial Indexes` بمرونة أعلى (مثل فهرسة غير المحذوف فقط) |
| **`Unread Counters`** | حساب سريع عبر `(lastMessageSeq - participant.lastReadSeq)` بدلاً من `COUNT(*)` (`N+1`) | نفس الكفاءة عند استخدام `seq` |
| **الكتابة المتزامنة والترتيب (`Concurrent Writes`)** | قفل على مستوى الصف في `InnoDB`؛ توليد `seq` لكل محادثة يتطلب قفل صف المحادثة (`SELECT ... FOR UPDATE` أو تسلسل Redis/DB) | نفس السلوك + دعم `Sequences` أسرع |
| **البحث النصي بالعربية (`FTS`)** | يدعم `FULLTEXT` على `utf8mb4` مع نمط العمود المُطبّع (`Normalized Column`) | يدعم `GIN` + قواميس `tsvector` مرنة؛ كلاهما يحتاج تطبيع العربية |
| **`Partitioning` & `Archiving`** | يدعم `RANGE Partitioning` على التاريخ أو `createdAt` عند تخطي عشرات الملايين من الرسائل | يدعم `Declarative Partitioning` بمرونة أكبر مع المفاتيح الأجنبية |
| **النسخ الاحتياطي و`PITR`** | يدعم `Binlog` للاستعادة لنقطة زمنية (`Point-in-Time Recovery`) والـ `Read Replicas` | يدعم `WAL` للـ `PITR` و`Read Replicas` |

---

## 2. متى تصبح الحاجة إلى `Partitioning` أو `Sharding` حقيقية؟

- **المرحلة 1 (`< 10–20` مليون رسالة):** فهارس مركبة (`(conversationId, msgSeq DESC)`) + `Cursor Pagination` كافية تماماً على خادم MySQL واحد.
- **المرحلة 2 (`20–100+` مليون رسالة أو تضخم حجم القرص وزمن الاستعلام — وليس بناءً على عدد المستخدمين وحده):** تصبح الحاجة حقيقية لـ **`Table Partitioning`**، مع **قيد حرج في `MySQL 8`:** لا يدعم `MySQL` تقسيم الجداول (`Partitioning`) التي تحتوي على `FOREIGN KEY`؛ لذا يتطلب `Partitioning` إما إزالة المفاتيح الأجنبية على جدول الرسائل الأرشيفي أو نقل الأرشيف لجدول مقسّم بدون `FK`.
- **المرحلة 3 (اختناق فعلي في عمليات القراءة/الكتابة بمئات الملايين):** يُدرس **`Sharding`** أو فصل قاعدة بيانات المراسلة.
