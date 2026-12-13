# 13 — خطة التشغيل والنشر (`DevOps & Deployment Plan`)

> **التزام:** لا يُعتمد مزود استضافة نهائي ولا تُنشأ خدمات سحابية مدفوعة في هذه المرحلة.

## 1. البيئات الخمس وممارسات التشغيل

| البيئة | الغرض | الضوابط الأساسية |
| :--- | :--- | :--- |
| **`Local Development`** | تطوير المطورين (`Docker MySQL` + `MinIO` محلي) | بيانات بذور اصطناعية، لا أسرار حقيقية |
| **`Testing (CI)`** | تشغيل الاختبارات الآلية لكل `PR` | قواعد بيانات مؤقتة + `Lint/Typecheck/Security Gate` |
| **`Staging`** | تجارب `PoC`، `Dry Run Migration`، و`Load Tests` | مطابقة لبنية الطيار مع `Feature Flags` |
| **`Pilot Production`** | طيار `Pilot A` (`1–3` مدارس) | نسخة API + Outbox Worker + `MySQL` بـ `Binlog PITR` + `Object Storage` |
| **`Production Expansion`** | التوسع (`Growth / Large`) | تعدد نسخ + `Redis Streams` + `Read Replica` + مراقبة سعة |

---

## 2. الـ `CI/CD`، `Feature Flags`، المراقبة، و`DR`

- **`CI/CD` & `Feature Flags`:** نشر تدريجي محكوم بأعلام الميزات (`sec08.unified_ui`, `sec08.media`, `sec08.offline_sync`, `sec08.ministry_channels`) على مستوى المدرسة.
- **الأسرار والنسخ الاحتياطي:** إدارة `JWT_SECRET`, `S3_KEYS`, `FCM/APNs` عبر مدير أسرار؛ نسخ احتياطي يومي لـ `MySQL` + تفعيل `Binlog`، ونسخ لـ `Object Storage`.
- **المراقبة والاستجابة للحوادث:** سجلات JSON مهيكلة (دون نصوص الرسائل الخاصة)، تنبيهات `Outbox > 30s`، مراقبة `Push Receipts`، وخطة استرجاع (`Deployment Rollback` للحاويات و`Forward Recovery` للبيانات بعد `Cutover`).
