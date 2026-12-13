# 08 — المزامنة والعمل دون اتصال (`Offline-First & Synchronization`)

> **حقائق تقنية حاسمة:**
> 1. `expo-secure-store` يخزن التوكنات ومفاتيح التشفير بأمان في `Keychain/Keystore` (**تخضع لحدود حجم خاصة بكل منصة ولا يُفترض حد ثابت واحد لجميعها دون توثيق**)، **لكنه لا يشفر قاعدة `expo-sqlite` تلقائياً**.
> 2. حماية البيانات المحلية تتطلب تشفير `SQLite` (`SQLCipher` أو تشفير الحقول) + حماية مفاتيح التشفير + **استبعاد قاعدة البيانات والملفات المحلية الحساسة من النسخ الاحتياطي السحابي التلقائي للهاتف** (`iCloud/Google Auto Backup`).
> 3. لا يمكن سحب بيانات من جهاز غير متصل مادياً قبل عودته للاتصال.

## 1. المزامنة، `Tombstones`، وحل التعارضات

- **استعادة المزامنة عند انتهاء `Sync Cursor` (`410 Gone`):** لا يكتفي العميل بجلب أحدث الرسائل فقط؛ بل ينفذ **`Full Reconciliation` جزئية**: جلب قائمة المحادثات النشطة حالياً (لمسح المحادثات/العضويات الملغاة)، ومعالجة **`Tombstones`** (سجلات الحذف الناعم والتعديل) حتى لا تبقى رسائل محذوفة أو محتوى قديم في `SQLite`.
- **فصل التعارضات:** **المسودات المحلية (`Local Drafts`)** محفوظة للمستخدم ولا يُطغى عليها بسجل الخادم؛ أما **المحتوى المزامَن (`msgSeq`, `Edited`, `Deleted`)** فيخضع لحالة الخادم المعتمدة (`Server Authority`).
- **تبديل الحساب/المدرسة/الدور:** تُعزل الجداول والـ `Outbox` لكل `(userId, schoolId, roleContext)`؛ تبقى الرسائل المعلقة (`Pending`) محفوظة في طابور سياقها الأصلي ولا تُرسل أبداً تحت السياق الجديد.

---

## 2. مخططات التسلسل المستقلة للسيناريوهات السبعة

### أ) إرسال دون إنترنت وفقدان الرد + انقطاع رفع الملف (1، 2، 3)
```mermaid
sequenceDiagram
    actor U as "المستخدم"
    participant DB as "expo-sqlite / Outbox"
    participant API as "NestJS API / Storage"

    U->>DB: (1) إرسال دون اتصال -> Pending (clientMessageId=u1)
    DB->>API: (2) عند الاتصال: POST /messages (u1) -> حفظ بالخادم
    API--xDB: فُقد الرد -> Retry بنفس u1 -> الخادم يعيد نفس msgSeq دون تكرار
    U->>API: (3) رفع ملف: Multipart -> انقطاع -> Paused ثم استئناف الجزء المتبقي
```
**شرح المخطط:** يضمن `clientMessageId` عدم التكرار عند فقدان الرد، بينما يحفظ `Multipart` الأجزاء المرفوعة للاستئناف.

### ب) تعديل أثناء انقطاع جهاز آخر + انتهاء المؤشر (4، 7)
```mermaid
sequenceDiagram
    actor D2 as "جهاز 2 (عاد للاتصال)"
    participant API as "Sync Endpoint"
    participant DB as "expo-sqlite (جهاز 2)"

    D2->>API: (4) GET /sync?since=syncSeq_old
    API-->>D2: إرجاع الرسائل + Tombstones (تعديل/حذف)
    D2->>API: (7) GET /sync?since=very_old -> 410 Cursor Expired
    API-->>D2: Full Reconciliation (العضويات السارية + Tombstones + أحدث الرسائل)
    D2->>DB: تحديث SQLite وحذف المحادثات/الرسائل الملغاة
```
**شرح المخطط:** عند انتهاء صلاحية المؤشر، تضمن `Full Reconciliation` عدم بقاء عضويات ملغاة أو رسائل محذوفة.

### ج) سحب الصلاحية غير متصل + تبديل السياق (5، 6)
```mermaid
sequenceDiagram
    actor U as "المستخدم"
    participant DB as "expo-sqlite"
    participant API as "NestJS API"

    U->>DB: (6) تبديل المدرسة/الدور -> عزل طابور Outbox السابق وعدم إرساله
    DB->>API: (5) عند اتصال السياق الأصلي: محاولة إرسال Pending أو Sync
    API-->>DB: 403 / revokedConversationIds
    DB->>DB: إزالة/تجميد المحادثة والملفات من SQLite فوراً + تحويل Pending إلى Failed
```
**شرح المخطط:** يمنع إرسال أي رسالة معلقة تحت سياق خاطئ، وينظف `SQLite` فور عودة الاتصال واكتشاف سحب الصلاحية.

- **المراجع:** `FR-08-004`, `FR-08-009`, `NFR-08-002/010`, `GAP-007`, `GAP-056A/B/C`.
