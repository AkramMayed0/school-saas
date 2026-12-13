# 08 — رواد الفصول والإشراف الأكاديمي (`Class Advisors & Supervision`)

> **الملفات المرتبطة:** [00-README.md](./00-README.md) | [04-academic-structure.md](./04-academic-structure.md) | [07-teacher-assignments-workload.md](./07-teacher-assignments-workload.md) | [الصلاحيات في `SEC-05`](../SEC-05-student-affairs/11-roles-permissions.md)

---

## 1. الوضع الحالي `AS-IS` ومشكلة المطابقة النصية (`GAP-049`)
- **رائد الفصل:** `Classroom.homeroomTeacherId` و`homeroomTeacherName` ([schema.prisma#L262-L263](../../../apps/api/prisma/schema.prisma#L262-L263)).
- **المشرف الداخلي:** دور `SUPERVISOR` + جدول `SupervisorScope` (`allClassrooms`, `gradeId`, `classroomId`).
- **الأدلة الكودية للثغرة المكتشفة (`GAP-049`):**
  1. في [access-scope.service.ts#L124](../../../apps/api/src/core/access-scope/access-scope.service.ts#L124) و`#L378`، يفحص نطاق المعلم `TimetableSlot` عبر `teacherUserId === userId` **أو `teacherName: user.fullName`**!
  2. في [AcademicStructurePanel.tsx#L272](../../../apps/admin-web/src/components/features/academic/AcademicStructurePanel.tsx#L272) و`#L666`، يطابق اختيار رائد الفصل بالاسم النصي `t.user.fullName === homeroomTeacherName`!
  - **الخطر:** تشابه اسمين كاملين لمعلمين أو تعديل اسم المعلم يكسر عزل النطاق أو يمنح صلاحية غير مقصودة!

---

## 2. الفصل بين التكليف الوظيفي ومنح الصلاحيات، وسحبها الجزئي (`TO-BE`)

```mermaid
flowchart LR
    U["الموظف (User)\nمثال: أ. خالد (معلم رياضيات + رائد فصل 7أ)"] --> A1["تكليف 1: معلم مادة\nيمنح: grades.enter على (7أ، 7ب)"]
    U --> A2["تكليف 2: رائد فصل\nيمنح: homeroom.follow_up على (7أ)"]
    A2 -.->|"إلغاء تكليف الريادة فقط"| R["سحب صلاحية homeroom على (7أ) فقط\nمع بقاء صلاحياته كمعلم رياضيات في (7أ، 7ب)!"]
```

**شرح الرسم:** يفصل بين **التكليف الوظيفي** (الذي يولّد صلاحية مقيدة بنطاق وزمن) وبين حساب الموظف الكلي؛ فعند انتهاء تكليف الريادة تُسحب الصلاحيات الناتجة عنه **فقط** دون المساس بصلاحيات المعلم المستمدة من تكليفاته الأخرى (`TeacherSubjectAssignment`).

---

## 3. تطبيق نموذج `Role + Permission + Scope + Condition` (مفصولاً عن `AS-IS`)

### أ. المصفوفة الحالية المثبتة (`AS-IS`)

| الدور الفعلي في الكود | `Permission` | `Scope` في `AccessScopeService` | ملاحظات الكود |
| :--- | :--- | :--- | :--- |
| `TEACHER` (كرائد أو معلم) | عرض طلاب، تحضير، درجات مادته | فصول `homeroomTeacherId` + `TeacherSubjectAssignment` + `TimetableSlot` | يطابق `teacherName` نصياً (`GAP-049`). |
| `SUPERVISOR` (داخلي) | عرض طلاب، تحضير، سلوك، إسناد معلمين | `SupervisorScope` (`allClassrooms` / `gradeId` / `classroomId`) | لا توجد صلاحية مشرف خارجي. |

### ب. المصفوفة التصميمية المقترحة (`TO-BE` — مسميات وظيفية لا تلزم أدواراً ثابتة جديدة)

| المسمى الوظيفي | `Role` | `Permission` | `Scope` | `Condition` |
| :--- | :--- | :--- | :--- | :--- |
| **رائد الفصل (`Class Advisor`)** | `TEACHER` / مخصص | متابعة حضور وسلوك وتواصل أولياء | شعبة واحدة (`startDate..endDate`) | تكليف نشط، سنة غير مغلقة؛ **لا يرى المالية**. |
| **نائب/بديل رائد الفصل** | `TEACHER` | نفس صلاحيات الرائد مؤقتاً | نفس الشعبة | خلال مدة الغياب المحددة فقط. |
| **منسق الصف / الأكاديمي** | دور مخصص / `SUPERVISOR` | مراجعة الخطط والنتائج الإجمالية | صف (`gradeId`) أو مرحلة | وفق `CustomRole` بالمدرسة. |
| **المشرف الداخلي (`Internal`)** | `SUPERVISOR` / مخصص | متابعة يومية + إسناد | `SupervisorScope` | ضمن المدرسة الواحدة. |
| **المشرف التربوي الخارجي** | حساب إشرافي (`SEC-03`) | **قراءة + توثيق زيارات (`Unverified`)** | مدارس منطقته/تخصصه | **ممنوع من تعديل جدول أو درجات المدرسة**. |

---

## 4. قواعد العمل ومستوى التخصيص

| القاعدة | التصنيف | نوع السياسة | صاحب الصلاحية |
| :--- | :---: | :---: | :--- |
| الاعتماد الحصري على `userId` ومنع المطابقة النصية بالاسم (`GAP-049`) | `Core` | ثابتة | الهندسة |
| سحب الصلاحيات المشتقة من التكليف المنتهي دون مساس بالتكليفات الأخرى | `Core` | ثابتة | الهندسة |
| حجب البيانات المالية عن المعلم ورائد الفصل افتراضياً | `Core` | ثابتة | الهندسة |
| رائد أساسي واحد للشعبة بالوقت نفسه + خيار الإشراف على عدة شعب | `School Configuration` | `Default` | مدير المدرسة |
| تفعيل النائب/البديل المؤقت وتفويض منسق الصف | `Optional Feature` | `Optional` | مدير المدرسة |
| صلاحيات المشرف التربوي الخارجي وتقارير الزيارات (`SEC-03`) | `Governance` / `Unverified` | تحتاج تحققاً | الوزارة ومكاتب التربية |
