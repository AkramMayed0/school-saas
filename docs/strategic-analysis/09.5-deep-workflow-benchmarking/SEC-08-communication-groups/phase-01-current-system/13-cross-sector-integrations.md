# 13 — التكامل الفعلي والمفقود مع بقية قطاعات النظام (`SEC-01`–`SEC-11`) (AS-IS)

## 1. خريطة التكامل الحالية

```mermaid
flowchart LR
    SEC03["SEC-03 / SEC-02\nالهوية والمدرسة والموديلات"] -->|"User / SchoolMembership\nSchoolModule"| SEC08["SEC-08\nالتواصل والمجموعات"]
    SEC04["SEC-04 التنظيم الأكاديمي\nClassroom / Subject"] -->|"classroomId عند createGroup فقط"| SEC08
    SEC05["SEC-05 شؤون الطلاب\nStudentProfile / ParentStudentLink"] -->|"طلاب الفصل عند الإنشاء\n+ أولياء الأمور في الإشعارات"| SEC08
    SEC07["SEC-07 الحضور والانصراف\nAttendanceService"] -->|"EventEmitter: student.absent"| SEC08
    SEC09["SEC-09 المالية والرسوم\nFinanceService"] -->|"notification.createMany\n(PLEDGE_DUE - بدون WS)"| SEC08
    SEC10["SEC-10 النقل المدرسي\nTransportService"] -. "bus.trip_event\n(لا يوجد مستمع - GAP-031)" .-> SEC08
```

**شرح المخطط:**  
يعتمد `SEC-08` في أمانه وتشغيله على جداول `SEC-02/03` و`SEC-05`، لكنه يفتقر للتكامل التفاعلي التلقائي مع `SEC-04` (عدا لحظة إنشاء المجموعة) ومع `SEC-11` (الحدث يُرسل ولا يُستقبل).

---

## 2. مصفوفة التكامل التفصيلية حسب القطاع

| القطاع | وضع التكامل الحالي (AS-IS) | الأدلة والملفات | الفجوة / النقص المثبت |
| :--- | :---: | :--- | :--- |
| **SEC-01/02/03 (المنصة والمدرسة والوزارة)** | مرتبط أمنياً فقط | `SchoolMembership`, `SchoolModule`, `User.tokenVersion` | لا توجد إشعارات أو بث على مستوى الوزارة أو مكتب التربية (`Broadcast across schools`) |
| **SEC-04 (الإدارة الأكاديمية)** | جزئي جداً | `Group.classroomId` فقط | لا مزامنة عند إنشاء شعبة جديدة أو إغلاق سنة أو تعيين معلم أو رائد فصل |
| **SEC-05 (شؤون الطلاب)** | جزئي جداً | `StudentProfile` عند `createGroup`؛ `ParentStudentLink` في `ensureGroupAccess` و`ABSENCE` | لا تحديث للعضويات عند تسجيل/نقل/سحب/تخرج طالب أو ربط/فك ولي أمر |
| **SEC-06 (الامتحانات والدرجات والواجبات)** | غير موجود | — | لا توجد إشعارات تلقائية عند نشر الدرجات أو الواجبات |
| **SEC-07 (الحضور والانصراف)** | **يعمل** | [attendance.service.ts](../../../../../apps/api/src/modules/attendance/attendance.service.ts#L73) → `@OnEvent('student.absent')` | ينشئ `Notification` (`ABSENCE`) ويبث عبر WS فقط (بدون Push) |
| **SEC-09 (المالية والرسوم)** | **مباشر جزئياً** | [finance.service.ts](../../../../../apps/api/src/modules/finance/finance.service.ts#L326-L333) | يكتب في `Notification` مباشرة (`PLEDGE_DUE`) دون استدعاء `gateway.emitNotification`؛ والمحاسب محظور من `SEC-08` |
| **SEC-10 (النقل المدرسي)** | **مقطوع (`GAP-031`)** | `Bus.groupId` (`L701`) + [transport.service.ts](../../../../../apps/api/src/modules/transport/transport.service.ts#L206) | `bus.trip_event` لا يملك مستمع `@OnEvent` في `SEC-08`؛ و`Bus.groupId` لا يزامن الركاب |
| **SEC-11 (التخصيص والسياسات)** | غير مربوط | — | لا توجد سياسات تخصيص مركزية لقطاع التواصل في `SEC-11` |
