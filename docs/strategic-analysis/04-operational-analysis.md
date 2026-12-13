# التحليل التشغيلي للنظام الحالي (Operational Analysis AS-IS)

> **الهدف:** شرح كيفية سير العمليات اليومية داخل المدرسة عبر النظام الحالي، من لحظة قبول الطالب وحتى تخرجه، مع توضيح نقاط القوة والاختناقات التشغيلية المثبتة في الكود.

---

## 1. دورة حياة الطالب التشغيلية (`Student Lifecycle`)

**[حقيقة مثبتة]** يدير النظام دورة حياة الطالب عبر 12 حالة في `StudentStatus` ([schema.prisma](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/prisma/schema.prisma#L32-L45))، وتبدأ العملية من إضافة الطالب فردياً أو جماعياً:

```mermaid
flowchart LR
    A["تسجيل طالب جديد\n(فردي أو Excel/CSV)"] --> B["حالة افتراضية\nPROVISIONAL / UNCONFIRMED / ACTIVE"]
    B -->|"دفع رسوم الحجز (اختياري)"| C["CONFIRMED / ACTIVE"]
    C --> D["توليد كود ولي الأمر\nPAR-xxxx"]
    D --> E["تفعيل حساب ولي الأمر\nعبر التطبيق"]
    C --> F["العمليات اليومية\nحضور، واجبات، درجات، رسوم، باص"]
    F --> G["الترحيل السنوي\nRollover"]
    G -->|"ناجح"| C
    G -->|"راسب / إكمال"| H["REPEATING / SUPPLEMENTARY"]
    F -->|"سحب ملف / تخرج"| I["TRANSFERRED / WITHDRAWN / GRADUATED"]
    I -->|"رسوم متبقية"| J["إنشاء تعهد خروج\nExitPledge"]
```

### تفاصيل العمليات التشغيلية الأساسية

1. **القبول والتسجيل (`FN-05.01`, `FN-05.03`, `FN-05.04`):**
   - **[حقيقة مثبتة]** عند إنشاء طالب عبر `POST /api/school-admin/students`، يمكن للنظام تلقائياً إنشاء فاتورة رسوم حجز أو تسجيل بناءً على `SchoolEnrollmentConfig` ([school-admin.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/core/school-admin/school-admin.service.ts)).
   - **[حقيقة مثبتة]** يولّد النظام `parentInviteCode` فريد بصيغة `PAR-xxxx` بحد أقصى استخدامين (`inviteMaxUses = 2` للأب والأم مثلاً)، ويستخدمه ولي الأمر لتفعيل حسابه في `apps/app` دون أن تكشف المدرسة بياناته مسبقاً.
   - **[حقيقة مثبتة]** الاستيراد الجماعي (`BulkImportStudentsPanel`) يفرض حد أقصى `2 MiB` و`500` صف، مع معاينة موقعة بـ `HMAC` قبل الحفظ الفعلي ([student-import-limits.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/admin-web/src/lib/student-import-limits.ts)).

2. **العمليات التعليمية اليومية (`FN-06.01`, `FN-06.02`, `FN-04.03`):**
   - **[حقيقة مثبتة]** لا يستطيع المعلم رصد درجات أو واجبات عشوائية؛ بل يعتمد رصد الدرجات على وجود قيد في `TeacherSubjectAssignment` يربط المعلم بالفصل والمادة ([homework.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/homework/homework.service.ts)).
   - **[حقيقة مثبتة]** الطالب يرفع حل الواجب من تطبيق الجوال (`apps/app`)، ويصححه المعلم من لوحة الويب (`admin-web`).
   - **[معلومة مجهولة `UNK-01`]:** هل يعتمد المعلمون في المدارس على تطبيق الجوال (`apps/app`) لرصد الحضور والدرجات، أم يقتصر عملهم على لوحة الويب؟ *(حالياً `apps/app` يعطي المعلم 3 تبويبات فقط: المجموعات، المحادثات، الإشعارات، ولا يتيح له التحضير أو رصد الدرجات من الجوال)*.

3. **الانضباط والحضور والسلوك (`FN-07.01`, `FN-07.02`):**
   - **[حقيقة مثبتة]** يُسجّل التحضير على مستوى اليوم الكامل لكل طالب في الفصل (`@@unique([studentProfileId, date])` في [schema.prisma](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/prisma/schema.prisma#L616))، وليس على مستوى كل حصة دراسية.
   - **[حقيقة مثبتة]** عند تسجيل غياب (`ABSENT`)، يُطلق `AttendanceService` حدث `student.absent` الذي يستمع إليه `CommunicationService` لإرسال إشعار داخلي لولي الأمر ([communication.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/communication/communication.service.ts#L431)).

4. **التواصل والمجموعات (`FN-08.01`, `FN-08.02`, `FN-08.03`):**
   - **[حقيقة مثبتة]** المجموعات تعمل بنمط قنوات البث (الأدمن/المشرف/المعلم ينشر، والطالب وولي الأمر يعلقان إذا سمح المنشور بذلك).
   - **[حقيقة مثبتة]** المحادثات الفردية تمنع الطلاب وأولياء الأمور من مراسلة بعضهم البعض؛ يُسمح فقط بمراسلة الموظفين.
   - **[حقيقة مثبتة]** إذا راسل ولي الأمر معلماً خارج `workDays` / `startTime-endTime` المحددة في `TeacherChatSettings`، يُرسل النظام رداً تلقائياً. **لكن** واجهة تعديل هذه الإعدادات للمعلم غير موجودة في `admin-web` أو `app`.

5. **النقل المدرسي (`FN-10.01`, `FN-10.02`):**
   - **[حقيقة مثبتة]** يسجل المشرف أو الإدارة صعود ونزول الطالب (`BOARDED` / `DROPPED_OFF`)، ويطلق الخادم حدث `bus.trip_event` ([transport.service.ts](file:///c:/Users/Admin/.gemini/antigravity/scratch/school-saas/apps/api/src/modules/transport/transport.service.ts#L206))، **ولكن** لا يوجد مستمع لهذا الحدث، وبالتالي لا يصل إشعار فوري لولي الأمر.

6. **المالية وتعهدات الخروج (`FN-09.01`, `FN-09.02`, `FN-09.03`):**
   - **[حقيقة مثبتة]** عند سحب طالب وعليه متبقيات مالية، تتيح `StudentDetailDrawer` إنشاء تعهد خروج (`ExitPledge`) بتاريخ استحقاق، مع زر يدوي (`check-alerts`) لتنبيه المتأخرين.

---

## 2. ملخص الاختناقات التشغيلية المرصودة (Operational Bottlenecks)

| المعرف | الاختناق التشغيلي | الدليل المثبت في النظام | الأثر على التشغيل اليومي |
| :--- | :--- | :--- | :--- |
| `FND-01` | غياب التحضير بالحصة | `@@unique([studentProfileId, date])` في `AttendanceRecord` | لا يمكن رصد غياب الطالب عن حصة معينة (تسرب الحصص)، بل يوم كامل فقط. |
| `FND-02` | غياب الإشعارات الفورية الحقيقية (Push) | لا يوجد `expo-notifications` أو FCM/APNs في `apps/app` | ولي الأمر لا يتلقى تنبيه الغياب أو الرسالة إلا إذا فتح التطبيق (تحديث كل 8 ثوانٍ). |
| `FND-03` | انقطاع حدث صعود/نزول الباص | غياب `@OnEvent('bus.trip_event')` في `CommunicationService` | ولي الأمر لا يُشعَر لحظياً بصعود أو نزول ابنه. |
| `FND-04` | عزل المعلم في تطبيق الجوال عن المهام الأكاديمية | `apps/app/App.tsx` يخفي التبويب الأكاديمي وتحضير الطلاب عن المعلم | المعلم مضطر لاستخدام الحاسوب أو متصفح `admin-web` للتحضير ورصد الدرجات. |
| `FND-05` | تعطل واجهة ساعات عمل المعلم | `GET/PUT /communication/teacher-settings` غير مربوطة بالواجهات | المعلمون لا يستطيعون تعديل أوقات دوامهم أو نص الرد التلقائي بأنفسهم. |
