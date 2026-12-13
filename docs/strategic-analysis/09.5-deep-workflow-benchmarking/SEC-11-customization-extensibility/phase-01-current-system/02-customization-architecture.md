# 02 — معمارية التخصيص الحالية (`Customization Architecture`)

## 1. خريطة آليات التخصيص الخمس الموجودة في الكود

```mermaid
flowchart TB
    subgraph Storage["أماكن التخزين في schema.prisma"]
        S1["School JSON Blobs\ngradingConfig | enrollmentConfig | studentPolicyConfig"]
        S2["CustomFieldDefinition\n& SchoolFieldOverride"]
        S3["SchoolModule\n(ModuleKey: 6 وحدات)"]
        S4["CustomRole\n(permissions Json)"]
        S5["SchoolMembership.dashboardLayout\n& TeacherChatSettings"]
    end

    subgraph Shared["العقود المشتركة (@school-saas/shared)"]
        SH["grading.ts | enrollment.ts | student-policy.ts\ndynamic-fields.ts | permissions.ts"]
    end

    subgraph Consumers["نقاط الاستهلاك"]
        BE["NestJS Services & Guards\n(SchoolAdmin, Finance, Homework, RolesGuard, ModuleAccessGuard)"]
        FE["Admin Web (dashboard/page.tsx)\n& Mobile (App.tsx)"]
    end

    Storage --> BE
    Shared --> BE & FE
```
**شرح المخطط:** تتوزع إعدادات التخصيص الحالية على 5 آليات تخزين غير موحدة: 3 أعمدة JSON في `School`، وجدولان للحقول الديناميكية، وجدول للوحدات، وجدول للأدوار، وإعدادات شخصية للمستخدم (`dashboardLayout`, `TeacherChatSettings`).

---

## 2. الإعدادات المكررة والمتعارضة والمربوطة مباشرة بالكود (`AS-IS`)

1. **غياب مركز تخصيص موحد:** كل نوع إعداد يملك مساراً ومكوناً مستقلاً (`GET/PUT /school-admin/enrollment-config`, `student-policy`, `grading-config`, `/custom-fields`, `/custom-roles`)؛ كما أن **`StudentPolicySettingsPanel` مستورد في `dashboard/page.tsx:114` وغير معروض في الواجهة (`GAP-033`)**.
2. **تكرار وتجاهل إعدادات مالية للقبول (`GAP-038`):** يعرف `packages/shared/src/enrollment.ts:31-34` حقول `enableInitialPayment` و`initialPaymentType` و`initialPaymentValue` و`deductReservationFromInitial`، بينما تتعامل `createStudent` في `school-admin.service.ts` مع رسوم الحجز فقط وتتجاهل الدفعة الأولية.
3. **تعارض الحقول المخصصة بين Prisma والخدمة (`GAP-032`):** يعرف `schema.prisma:811-818` 6 كيانات (`STUDENT, STAFF, PARENT, CLASSROOM, BUS, INVOICE`) ويحتوي `Classroom` و`Bus` على `customFields Json?`، لكن `CustomFieldsService` يرفض أي كيان غير `STUDENT`.
4. **ربط مباشر بالكود (`Hard-wired`):** قائمة الوحدات (`ModuleKey`)، وصلاحيات `PERMISSION_TREE`، وحقول `CORE_OVERRIDABLE_FIELDS` الخمسة كلها مكتوبة كـ Constants داخل الكود ولا تُسجل ديناميكياً.
