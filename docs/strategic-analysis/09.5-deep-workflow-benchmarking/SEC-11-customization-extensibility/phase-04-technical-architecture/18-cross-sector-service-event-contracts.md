# 18 — عقود الخدمات والأحداث بين القطاعات (`Cross-Sector Service & Event Contracts`)

## 1. التمييز بين الاتصالات المتزامنة وغير المتزامنة

| النوع | متى يُستخدم؟ | الآلية التقنية في `school-saas` | مثال عملي |
| :--- | :--- | :--- | :--- |
| **`Synchronous Service Contract`** | عند الحاجة لقرار فوري أو تحقق لحظي قبل إتمام عملية | واجهة TypeScript في `@school-saas/shared` تُحقن عبر `NestJS DI` | تحقق قطاع المكتبة من أهلية الطالب عبر `IStudentEligibilityContract` (`SEC-05`) |
| **`Asynchronous Domain Event`** | لإعلام القطاعات الأخرى بواقعة مكتملة دون اقتران | أحداث مكتوبة عبر `EventEmitter2` / `Transactional Outbox` للعمليات الحرجة | حدث `sec05.student.withdrawn` لتحديث عضويات `SEC-08` أو منع إعارة جديدة |

---

## 2. قواعد منع الاقتران المباشر (`Anti-Coupling Rules`)
1. يُمنع استيراد `PrismaService` لجدول يملكه قطاع آخر أو عمل `JOIN` مباشر عبر حدود القطاعات في منطق التخصيص.
2. يتحقق اختبار معماري في `CI` من عدم وجود استيراد مباشر بين مجلدات `modules/<sectorA>` و`modules/<sectorB>` خارج `contracts/`.
3. تحمل جميع الأحداث الحرجة `eventId`، `occurredAt`، `schoolId`، و`schemaVersion` لضمان التوافق ومنع التكرار (`Idempotency`).
