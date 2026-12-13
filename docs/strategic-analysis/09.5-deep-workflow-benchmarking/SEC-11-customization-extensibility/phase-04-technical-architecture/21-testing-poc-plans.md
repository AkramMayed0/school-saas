# 21 — استراتيجية الاختبارات وخطط التحقق (`Testing Strategy & PoC Plans`)

> **تنبيه:** هذه الخطط تصميمية فقط؛ **لا يُنفذ أي `PoC` في هذه المرحلة**.

## 1. مصفوفة تغطية الاختبارات (`16` مجالاً)
تشمل خطة الاختبار الموحدة (`Unit + Integration + E2E + Architecture Tests`):
`Manifest Validation`، `Dependency Graph`، `Duplicate Registration`، `Permission Registration (Deny-by-default)`، `Tenant Isolation`، `Module Disablement`، `Historical Access`، `Configuration Resolution`، `Policy Overrides`، `Concurrent Publishing`، `Cache Invalidation (Multi-instance)`، `Dynamic Field Validation`، `Conditional Form Evaluation`، `Workflow Transitions`، `Migration Compatibility`، و`Web/Mobile Integration`.

---

## 2. خطط `PoC` الست المقترحة للتحقق من المخاطر المعمارية

| # | اسم الـ `PoC` | الفرضية والنطاق | معيار النجاح / الفشل | القرار المتأثر |
| :-: | :--- | :--- | :--- | :---: |
| **1** | **`Sector Manifest Registration`** | تسجيل قطاع تجريبي في `NestJS` يفحص `DAG` وتكرار المفاتيح بوقت الإقلاع *(سيناريو قياس: `3` قطاعات + دورة متعمدة + مفتاح مكرر)* | **نجاح:** كشف الدورة/التكرار في `< 100ms`؛ **فشل:** الحاجة لـ `DI` معقد أو بطء الإقلاع | `DEC-11-01` |
| **2** | **`Configuration Resolver`** | حساب `EffectiveConfig` عبر `Platform/School/User` مع `Locked/Bounded` واختبار قيم `false` و`0` | **نجاح:** دقة كاملة لقيم `false/0` وحدود `Bounded`؛ **فشل:** غموض في أولوية الموارد | `DEC-11-05/06` |
| **3** | **`Security Policy Consistency`** | اختبار إبطال Cache عبر نسختين للخادم + محاكاة تعطل `Pub/Sub` مع وضع `Fail-closed` | **نجاح:** سريان المنع في `< 1s` بالخادمين؛ **فشل:** بقاء صلاحية ملغاة نشطة | `ADR-11-08` |
| **4** | **`Entity Registration`** | تسجيل كيان ثانٍ (`STAFF` أو `PARENT`) في `CustomFieldsService` دون تعديل `Enum` *(عينة `50` سجلاً)* | **نجاح:** التحقق والعزل والتصدير بدون تكرار كود؛ **فشل:** كسر التوافق مع `Prisma` | `DEC-11-02/07` |
| **5** | **`Shared Declarative Conditions`** | تشغيل دالة تقييم `AST` موحدة بين `NestJS` و`React` وفحص الدورات (`DAG`) *(سيناريو `10` تعبيرات مع `null`)* | **نجاح:** تطابق تام وإسقاط إلزامية الحقل المخفي الآمن؛ **فشل:** اختلاف تقييم `null` | `ADR-11-06` |
| **6** | **`Legacy Configuration Migration`** | ترحيل عينة `10` مدارس من `enrollmentConfig` و`studentPolicyConfig` مع `Shadow Reads` | **نجاح:** `0` اختلافات في القراءة؛ **فشل:** فقدان قيمة أو كسر توافق | `DEC-11-05` |
