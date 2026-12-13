# 07 — تحليل الوسائط والملفات والتخزين (AS-IS)

## 1. الوضع الفعلي للوسائط والمرفقات (`GAP-051`)

يكشف فحص قاعدة البيانات والخدمات أن بنية المرفقات موجودة **كسقالة صامتة في قاعدة البيانات فقط** دون أي تنفيذ برمجي:

| الطبقة | ما هو موجود فعلياً | ما هو مفقود |
| :--- | :--- | :--- |
| **قاعدة البيانات (`Prisma`)** | حقل `attachments Json?` في `GroupPost` (`L466`) و`DirectMessage` (`L542`)؛ وعند حذف رسالة (`deleteMessage`) يتم مسحه بـ `Prisma.DbNull` ([communication.service.ts](../../../../../apps/api/src/modules/communication/communication.service.ts#L252)). | لا يوجد جدول مستقل للملفات (`MediaAttachment` / `FileObject`) لحفظ الحجم، نوع MIME، التجزئة، أو الفيروسات |
| **الـ DTOs** | `CreateGroupPostDto` ([groups.dto.ts](../../../../../apps/api/src/modules/groups/dto/groups.dto.ts)) و`SendMessageDto` ([communication.dto.ts](../../../../../apps/api/src/modules/communication/dto/communication.dto.ts)) يقبلان `content` النصي فقط. | وبسبب `forbidNonWhitelisted: true` في [main.ts](../../../../../apps/api/src/main.ts)، يرفض الخادم أي طلب يحتوي على حقل `attachments` بخطأ `400 Bad Request` |
| **رفع وتخزين الملفات** | لا يوجد أي `FileInterceptor` أو `Multer` أو `S3/MinIO` SDK أو تخزين محلي في مشروع الـ API. | لا توجد نقاط نهاية لرفع الملفات (`Upload`) أو تنزيلها المصرح به (`Signed URLs`) |
| **واجهات الويب والجوال** | حقول إدخال نصية فقط في `GroupsPanel.tsx` و`CommunicationPanel.tsx` و`GroupsScreen.tsx` و`ChatScreen.tsx`. | لا يوجد منتقي صور/ملفات، ولا مسجل صوت، ولا معاينة للوسائط |

---

## 2. المخاطر والقيود المترتبة على الوضع الحالي

1. **تعذر تلبية الاحتياجات التعليمية اليومية:** لا يستطيع المعلم إرسال أوراق عمل PDF أو صور سبورة أو مقاطع صوتية للطلاب وأولياء الأمور، وهو السبب الرئيسي لاعتماد المدارس على تطبيقات خارجية مثل واتساب.
2. **ثغرة التوقعات الخادعة:** وجود `attachments Json?` في الـ Schema قد يوحي للمطورين بأن الميزة مدعومة، بينما أي محاولة لإرسال مرفقات يرفضها `ValidationPipe` فوراً.
3. **غياب سياسات التخزين والحماية:** لا توجد حالياً أي حدود قصوى لحجم الملفات، أو قائمة أنواع مسموحة (`MIME Allowlist`)، أو حصص تخزين لكل مدرسة (`Storage Quotas`)، أو آلية تنظيف للملفات اليتيمة عند حذف الرسائل أو المنشورات.
