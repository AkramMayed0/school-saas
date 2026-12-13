# 10 — حوكمة الإعدادات والسياسات (`Configuration Governance AS-IS`)

> **تنبيه:** لا يُفترض وجود صلاحيات للوزارة أو مكاتب التربية لإدارة إعدادات المدارس ما لم تُعتمد محلياً؛ يوثق الجدول أدناه الوضع الفعلي بالكود مقارنةً بالقدرات الحوكمية القياسية.

| القدرة الحوكمية | الحالة الفعلية (`AS-IS`) | الأدلة والملاحظات من الكود |
| :--- | :---: | :--- |
| **`Configuration Ownership`** | **ضمني فقط** | مدير المدرسة ونائبه يعدلان إعدادات المدرسة؛ ولا يوجد مالك مسجل لكل إعداد |
| **`Configuration Scope`** | **مدرسة أو مستخدم فقط** | أعمدة JSON على `School`؛ و`dashboardLayout` على `SchoolMembership`؛ لا يوجد نطاق وزارة/مكتب/مرحلة/صف |
| **`Configuration Inheritance`** | **غير موجود** | لا توجد وراثة من الوزارة (`MinistryController` للقراءة فقط) |
| **`Locked / Default / Bounded / Local`** | **غير مطبقة** | لا يوجد تصنيف أو قفل؛ `normalize*Config()` يطبق قيماً افتراضية عند فقدان الحقل فقط |
| **`User Preferences`** | **جزئي** | `dashboardLayout`, `Theme`, `TeacherChatSettings` |
| **`Policy Versioning` & `History`** | **غير موجود** | التحديث (`PUT /school-admin/enrollment-config`, `student-policy`) يكتب فوق JSON القديم مباشرة (`Overwrite`) |
| **`Policy Snapshots`** | **غير موجود** | المعاملات السابقة لا تحفظ لقطة السياسة التي أُنشئت تحتها |
| **`Preview & Impact Analysis` & `Rollback`** | **غير موجود** | لا توجد معاينة أثر قبل حفظ التغيير ولا تراجع لإصدار سابق |
| **`Effective Dates` & `Conflict Resolution`** | **غير موجود** | جميع التعديلات تسري فوراً وبلا قواعد حل تعارض |
