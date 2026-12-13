# 10 — خطة تطوير لوحة الإدارة وتطبيق الجوال (`Web & Mobile Implementation Plan`)

> **الالتزام:** الحفاظ على الهوية البصرية الحالية (`#204D3B`, `#B49A65`, `#F4F5F0/#F7F7F3`, `IBM Plex Sans Arabic`) ودعم `RTL/LTR` وأهداف اللمس (`>=44pt`)، **دون تنفيذ الواجهات أو `High-Fidelity Design` حالياً**.

| الشاشة / المسار | المنصة | الاعتماديات على الـ APIs والصلاحيات | حالات الواجهة المطلوبة (`5` حالات) |
| :--- | :---: | :--- | :--- |
| **التنقل ومبدل السياق** | Web + Mobile | `GET /auth/me` + `SchoolContext` + `ActiveRole` | إبقاء تبويب الأكاديمية مستقلاً في الجوال؛ تصفية فورية عند التبديل |
| **القائمة الموحدة والفلاتر** | Web + Mobile | `GET /conversations` (مع `unreadCount` و`schoolId`) | `Loading` (Skeleton)، `Empty`، `Offline` (من `expo-sqlite`)، `Error` |
| **شاشة المحادثة** | Web + Mobile | `POST /messages` (`clientMessageId`), `PATCH/DELETE`, `WS` | `Pending` 🕒، `Failed` ⚠️، `Access Revoked` (إخفاء الإدخال بلافتة) |
| **إدارة المجموعة والمواضيع** | Web (+عرض/إدارة بالجوال) | `POST /groups`, `PATCH/DELETE members`, `Topics` | منع غير المخولين (`403`)؛ إظهار مصدر العضوية (تلقائي/يدوي) |
| **قنوات المدرسة والإقرار** | Web + Mobile | `Broadcast Channel APIs` + `Acknowledge` (`R6`) | تمييز تعميم المدرسة/الوزارة؛ إخفاء أزرار النشر لغير المخولين |
| **الوسائط والملفات** | Web + Mobile | `Presigned/Multipart` + `Authorized Download` | `Paused/Retry` بالانقطاع؛ فحص/رفض الملفات الممنوعة |
| **البحث (`In-Chat` & `Global`)** | Web + Mobile | `GET /search` + `SQLite FTS5` محلياً | `Empty` بلا تسريب؛ تصفير النتائج عند سحب العضوية |
| **`Offline Outbox` و`SQLite`** | Mobile (`Expo`) | `expo-sqlite` + `expo-secure-store` + `POST /sync` | طابور محلي، معالجة `410 Cursor Expired`، ومزيل بيانات السحب |
| **`Push Deep Links` والإشعارات** | Mobile + Web | `expo-notifications` + `GET /notifications?schoolId` | التحقق من الصلاحية عند فتح `Deep Link`؛ زر `Mark All Read` |
| **مركز التخصيص والبلاغات** | Web (+ساعات المعلم بالجوال) | `CFG-08` APIs + `ModerationReport` + `AuditLog` | إخفاء عن غير المخولين؛ قفل حقول `Locked`؛ معاينة وتأكيد |
