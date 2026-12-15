# دراسة معمارية وتنفيذية: نظام الحقول الديناميكية (Dynamic ERP Fields) في `school-saas`

**الهدف:** تمكين كل مدرسة (`Tenant`) من تخصيص حقولها وبياناتها من الإعدادات بمرونة وسهولة، دون الحاجة لتعديل الكود أو قاعدة البيانات لكل مدرسة، مع الحفاظ على السرعة، الأمان، وعزل البيانات بين المدارس.

---

## 1. الفكرة الأساسية: النموذج الهجين (Core + Dynamic)

لتحقيق التوازن بين **المرونة الكاملة** و**سهولة الاستخدام والأداء**، يُقسّم كل كيان في النظام (مثل الطالب، الموظف، الباص، الفاتورة) إلى 3 طبقات:

1. **حقول أساسية ثابتة (`Core Fields`):**
   تبقى أعمدة حقيقية في PostgreSQL لأن منطق النظام والأمان والعلاقات يعتمد عليها (مثل: الاسم الكامل، اسم المستخدم، الرقم الأكاديمي، الفصل، الحالة، مبلغ الفاتورة، تاريخ الاستحقاق).
2. **التحكم في الحقول الاختيارية الموجودة (`Field Overrides`):**
   تسمح لمدير المدرسة بإخفاء حقل موجود لا تحتاجه مدرسته (مثلاً: `الحي` أو `جوال الطالب`) أو تغيير حالته بين إلزامي واختياري.
3. **حقول ديناميكية مخصصة (`Custom Fields Engine`):**
   يضيفها مدير المدرسة من الإعدادات بحرية (مثل: رقم الهوية، الجنسية، فصيلة الدم، الحساسية، مقاس الزي، رقم طوارئ ثانٍ، ملاحظات القبول، جهة العمل، إلخ).

---

## 2. تصميم قاعدة البيانات (`Prisma + PostgreSQL`)

### الخيار المعماري الموصى به: `CustomFieldDefinition` + عمود `customFields Json?`
بدلاً من نظام EAV التقليدي الذي يستهلك Joins كثيرة ويبطئ القوائم، نستخدم جدول تعريفات مركزي مع عمود `JSON` في كل جدول مستهدف (مدعوم أصلاً في PostgreSQL وPrisma):

```prisma
enum CustomFieldEntity {
  STUDENT
  STAFF
  PARENT
  CLASSROOM
  BUS
  INVOICE
}

enum CustomFieldType {
  TEXT
  TEXTAREA
  NUMBER
  DATE
  SELECT
  MULTI_SELECT
  BOOLEAN
  PHONE
  EMAIL
  FILE
}

enum CustomFieldVisibility {
  ADMIN_ONLY          // يراه مدير المدرسة والوكيل فقط
  STAFF               // يراه الإداريون والمشرفون والمعلمون
  PARENT_AND_STUDENT  // يراه الطاقم + ولي الأمر والطالب المرتبطين
}

model CustomFieldDefinition {
  id           String                @id @default(cuid())
  schoolId     String
  entityType   CustomFieldEntity
  key          String                // معرف برمجي ثابت داخل المدرسة مثل: national_id
  labelAr      String                // الاسم الظاهر مثل: رقم الهوية الوطنية
  labelEn      String?
  placeholder  String?
  fieldType    CustomFieldType
  optionsJson  Json?                 // لقوائم SELECT / MULTI_SELECT: ["أ+", "أ-", "ب+", ...]
  isRequired   Boolean               @default(false)
  showInTable  Boolean               @default(false) // يظهر كعمود في جدول العرض
  showInExport Boolean               @default(true)  // يدخل في تصدير Excel/CSV
  visibility   CustomFieldVisibility @default(STAFF)
  section      String                @default("بيانات إضافية") // لتجميع الحقول في الفورم
  sortOrder    Int                   @default(0)
  isActive     Boolean               @default(true)  // أرشفة بدل الحذف لحفظ البيانات القديمة
  createdAt    DateTime              @default(now())
  updatedAt    DateTime              @updatedAt

  school School @relation(fields: [schoolId], references: [id], onDelete: Cascade)

  @@unique([schoolId, entityType, key])
  @@index([schoolId, entityType, isActive])
}

model SchoolFieldOverride {
  id         String            @id @default(cuid())
  schoolId   String
  entityType CustomFieldEntity
  fieldKey   String            // مثال: "district", "studentPhone", "birthDate"
  isVisible  Boolean           @default(true)
  isRequired Boolean           @default(false)
  labelAr    String?           // إعادة تسمية الحقل إن رغبت المدرسة

  school School @relation(fields: [schoolId], references: [id], onDelete: Cascade)

  @@unique([schoolId, entityType, fieldKey])
}
```

### التعديل على الجداول المستهدفة
إضافة حقل واحد فقط لكل جدول يدعم الحقول المخصصة:
- `StudentProfile`: `customFields Json?`
- `SchoolMembership`: `customFields Json?` *(لبيانات المعلم/الموظف الخاصة بالمدرسة دون خلطها بين المدارس)*
- `ParentStudentLink` أو ملف ولي الأمر: `customFields Json?`
- `Bus`: `customFields Json?`
- `FeeInvoice`: `customFields Json?`
- `Classroom`: `customFields Json?`

---

## 3. تصميم الـ Backend والأمان (`NestJS`)

### أ) موديول مركزي: `CustomFieldsModule`
1. **إدارة التعريفات (للمدير والوكيل فقط عبر `RolesGuard`):**
   - `GET /api/settings/custom-fields?entityType=STUDENT` (متاح لكل الطاقم/المستخدمين حسب الصلاحية لرسم الفورم).
   - `POST /api/settings/custom-fields` (إنشاء حقل جديد + توليد `key` آمن تلقائياً).
   - `PATCH /api/settings/custom-fields/:id` (تعديل الاسم، الترتيب، الخيارات، الإلزامية، الظهور).
   - `PATCH /api/settings/custom-fields/reorder` (حفظ ترتيب السحب والإفلات).
   - `POST /api/settings/custom-fields/apply-preset` (تطبيق قالب جاهز بضغطة زر).
   - **قاعدة حماية البيانات:** لا يُسمح بتغيير `fieldType` لحقل يحتوي بيانات مسبقاً، وعند "الحذف" يتم تعطيله (`isActive = false`) حتى لا تضيع بيانات الطلاب المسجلين سابقاً.

2. **خدمة التحقق المركزية (`CustomFieldsValidatorService`):**
   تُستدعى تلقائياً عند إنشاء أو تعديل أي سجل (`createStudent`, `updateStudent`, `createBus`, `createInvoice`...):
   - ترفض أي `key` غير معرف في `CustomFieldDefinition` لنفس الـ `schoolId` والـ `entityType` (تمنع حقن بيانات عشوائية).
   - تتحقق من `isRequired` (خاصة عند الإنشاء).
   - تتحقق من تطابق القيمة مع `fieldType` (رقم، تاريخ صحيح، بريد، قيمة ضمن `optionsJson` لقوائم الاختيار).

3. **فلترة الخصوصية عند القراءة (`Visibility Sanitizer`):**
   - عند إرجاع بيانات طالب لـ `PARENT` أو `STUDENT`: تُزال تلقائياً أي مفاتيح في `customFields` تصنيفها `ADMIN_ONLY` أو `STAFF`.
   - عند إرجاع بيانات لـ `TEACHER` / `SUPERVISOR`: تُزال المفاتيح المصنفة `ADMIN_ONLY`.
   - هذا يضمن عدم تسريب بيانات حساسة (مثل: *"حالة إعفاء مالي"* أو *"ملاحظة إدارية سرية"*).

---

## 4. تصميم تجربة المستخدم السهلة (`admin-web` + `apps/app`)

لتحقيق شعار **"سهل الاستخدام للمدير"** بدون تعقيد تقني:

### أ) في لوحة الإدارة (`apps/admin-web`) — صفحة `الإعدادات → تخصيص الحقول`
- **تبويبات واضحة:** `الطلاب` | `الموظفون` | `أولياء الأمور` | `الباصات` | `الفواتير`.
- **حزم قوالب جاهزة بضغطة زر (`Presets`):**
  بدل أن يكتب المدير 10 حقول من الصفر، نعرض له قوالب جاهزة يختار منها أو يعدل عليها:
  - *حزمة بيانات القبول والهوية:* رقم الهوية/الإقامة، الجنسية، الجنس، المدرسة السابقة.
  - *حزمة الملف الصحي والطوارئ:* فصيلة الدم، الحساسية/الأمراض، رقم طوارئ إضافي، اسم شخص مخول بالاستلام.
  - *حزمة الخدمات والزي:* مقاس الزي المدرسي، نوع الاشتراك في المقصف/الأنشطة.
- **معاينة فورية (`Live Form Preview`):** يرى المدير شكل استمارة التسجيل أثناء إضافة الحقول وترتيبها.
- **منشئ حقل بسيط بـ 4 خطوات سريعة:** الاسم → النوع → إلزامي أم لا → من يراه؟

### ب) مكوّن موحّد ديناميكي (`DynamicFieldsRenderer`)
- مكوّن React في `admin-web` ومكوّن React Native في `apps/app`:
  - يستقبل `definitions` + `values` + `onChange`.
  - يرسم تلقائياً حقول الإدخال (`TextInput`, `DatePicker`, `Dropdown`, `Switch`, `FileUpload`) مجمعة حسب `section`.
  - يعرض القيم في صفحة تفاصيل الطالب/الفاتورة/الباص بنفس الترتيب.

### ج) الجداول والتصدير (`Excel / CSV`)
- الحقول التي مفعّل لها `showInTable = true` تظهر كأعمدة إضافية في جدول الطلاب.
- زر تصدير Excel/CSV وزر **"تحميل قالب استيراد الطلاب"** يتولدان ديناميكياً من الحقول النشطة في المدرسة (مع تطبيق حماية CSV Injection).

---

## 5. المخاطر والحلول المعمارية

| المخاطرة | الأثر | الحل المعتمد |
| :--- | :--- | :--- |
| **البحث والفلترة في JSON** | البحث المتقدم داخل `JSON` أبطأ من الأعمدة المفهرسة | إبقاء الحقول التي يُبحث/يُصفّى بها دائماً (مثل الصف، الحالة، الاسم، الكود) في Core Columns، وإتاحة فلترة خفيفة على `SELECT`/`BOOLEAN` عند الحاجة. |
| **كثرة الحقول العشوائية** | بطء الاستمارة وتشتيت الموظفين | تحديد سقف معقول لكل كيان (مثلاً 30 حقلاً مخصصاً) + تقسيمها بأقسام (`section`). |
| **تعديل/حذف حقل به بيانات** | تلف العرض أو فقدان بيانات قديمة | منع تغيير النوع بعد وجود بيانات، واستخدام الأرشفة (`isActive = false`) بدل الحذف. |
| **تعارض الويب والموبايل** | حقل مضاف في الويب لا يظهر في الجوال | الاعتماد على `GET /api/settings/custom-fields` في كلا التطبيقين عبر مكوّن `DynamicFieldsRenderer`. |

---

## 6. خارطة التنفيذ المقترحة (على 3 مراحل)

- **المرحلة 1 (الأساس + ملف الطالب):**
  1. إضافة `CustomFieldDefinition`, `SchoolFieldOverride`, و`StudentProfile.customFields` في Prisma + Migration.
  2. بناء `CustomFieldsModule` + `CustomFieldsValidatorService` + فلترة الخصوصية.
  3. بناء صفحة الإعدادات في `admin-web` مع القوالب الجاهزة + ربطها بنموذج وجدول الطلاب.
  4. عرض الحقول المسموحة (`PARENT_AND_STUDENT`) في تطبيق الجوال `apps/app`.
- **المرحلة 2 (تعميم المحرك على النظام):**
  - تفعيل نفس المحرك على: `STAFF`, `PARENT`, `BUS`, `INVOICE`, `CLASSROOM`.
- **المرحلة 3 (الاستيراد/التصدير والفلترة):**
  - قوالب استيراد وتصدير Excel/CSV ديناميكية + فلترة بالحقول المخصصة في الجداول.

---

## 7. أسئلة سريعة للمدير في المقابلة لتأكيد التصميم

1. *"وش أكثر بيانات تتكرر عندكم في تسجيل الطلاب أو الموظفين وتحتاجونها جاهزة كقالب بضغطة زر؟"*
2. *"هل تفضلون إمكانية إخفاء بعض الحقول الموجودة حالياً (مثل الحي أو جوال الطالب)؟"*
3. *"في حال أضفتم حقلاً خاصاً (مثل ملاحظة طبية أو إعفاء مالي)، من الأشخاص المسموح لهم برؤيته؟"*
