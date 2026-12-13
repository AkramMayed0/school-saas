# 05 — دورة حياة الرسالة والمزامنة (`Messaging Lifecycle`)

## 1. الفصل الصارم بين محاور الحالة الخمسة

| المحور | الحالات | التوصيف والدلالة |
| :--- | :--- | :--- |
| **1. `Local Send State`** | `LocalDraft` / `Pending` / `Failed` | حالة محلية على جهاز المرسل فقط |
| **2. `Server Persistence`** | `Persisted` | تم حفظ الرسالة في `MySQL` ومنحها `msgSeq` و`syncSeq` |
| **3. `Device Delivery`** | `Delivered` *(لكل مستخدم وجهاز)* | وصول الرسالة لجهاز مستلم محدد؛ **وصولها لغرفة `Socket.IO` ليس إثباتاً لتسليمها للمستلمين** |
| **4. `User Read State`** | `Read` *(لكل مستخدم)* | **فتح شاشة المحادثة لا يكفي وحده**؛ يجب تمرير آخر `msgSeq` مرئي في الشاشة (`Viewport/Scroll`) |
| **5. `Content State`** | `Original` / `Edited` / `Deleted` | تحول مستقل كلياً عن حالة التسليم والقراءة |

---

## 2. `msgSeq` مقابل `syncSeq` وحدود `Idempotency`

- **`msgSeq` (تسلسل الرسالة داخل المحادثة):** رقم متزايد `(1, 2, 3...)` داخل محادثة واحدة فقط؛ **لا يمكن استخدامه لترتيب أحداث محادثات متعددة**.
- **`syncSeq` (تسلسل التغييرات للمزامنة):** رقم متزايد على نطاق المزامنة (المدرسة/المستخدم) يسجل الرسائل والتعديلات والحذف وتغير العضويات ليطلب العميل الفارق عبر `Delta Sync`.
- **حدود `Idempotency` والحالات الاستثنائية:**
  - إعادة إرسال نفس `clientMessageId` **بنفس المحتوى**: يرجع الخادم الرسالة المحفوظة نفسها (`200/201`) دون إنشاء نسخة مكررة.
  - إعادة استخدام نفس `clientMessageId` **بمحتوى مختلف**: يرفضه الخادم (`409 Conflict`) لمنع التلاعب أو تداخل الأخطاء.
  - **فشل الإرسال بعد سحب الصلاحية:** إذا سُحبت صلاحية المستخدم أثناء بقاء رسالته في `Pending`، يرفض الخادم الطلب (`403`) فتتحول محلياً إلى `Failed` **ولا يُعاد إرسالها تلقائياً** دون تحقق جديد.

---

## 3. مخطط الحالات والتسلسل (`State Machine` & `Sequence`)

```mermaid
stateDiagram-v2
    [*] --> LocalDraft
    LocalDraft --> Pending : "إرسال + clientMessageId"
    Pending --> Persisted : "حفظ (msgSeq, syncSeq)"
    Pending --> Failed : "403 سحب صلاحية / 409 تعارض / فشل نهائي"
    Persisted --> Delivered : "تأكيد الجهاز المستلم"
    Delivered --> Read : "وصول Viewport المستخدم لـ msgSeq"
```
**شرح المخطط:** يوضح انتقالات دورة الإرسال والتسليم بشكل مستقل عن تعديل النص أو حذفه.

```mermaid
sequenceDiagram
    autonumber
    actor S as "المرسل"
    participant API as "API + MySQL"
    participant W as "Worker / WS"
    actor R as "المستلم (جهاز 1 و2)"

    S->>API: POST /messages (clientMessageId, body)
    API->>API: فحص الصلاحية + منح msgSeq & syncSeq + Outbox
    API-->>S: Persisted (msgSeq=42, syncSeq=910)
    W-->>R: بث للغرفة (ليس إثبات تسليم بعد)
    R->>API: ACK استلام الجهاز 1 -> Delivered
    R->>API: تحديث Viewport إلى msgSeq=42 -> Read (ينعكس لجهاز 2 عبر syncSeq)
```
**شرح المخطط:** يبين أن تأكيد التسليم والقراءة يصدر من عميل المستلم الفعلي لكل جهاز/مستخدم وليس بمجرد البث إلى غرفة `Socket.IO`.
