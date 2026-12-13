# 04 — تحليل معمارية البيانات الوصفية في `Directus v11`

> **المصدر الموثق (`2026-12-13`):** [Directus Documentation](https://docs.directus.io/) (`Verified`).

## 1. نموذج `Directus` (`Metadata Mirroring` فوق قاعدة بيانات SQL)

1. **`Collections & Fields`:** يعكس جداول SQL الحالية ويضيف طبقة `Metadata` فوقها (`Interfaces`, `Displays`, `Singletons` للإعدادات العامة) دون قفل المطور في جداول مملوكة للنظام.
2. **نموذج الصلاحيات المتدرج (`Policies -> Roles -> Users`):** صلاحيات `CRUD` على مستوى الجدول (`Collection`)، مع **فلاتر صفوف شرطية (`Item-level Filter Rules`)** مثل `$CURRENT_USER`، و**صلاحيات على مستوى الحقل (`Field-level`)**.
3. **`Flows` (الأتمتة):** محرك أتمتة منخفض الكود (`Triggers`: أحداث DB، Cron، Webhooks -> `Operations`: شروط، إشعارات، طلبات HTTP).
4. **`Extensions`:** حزم برمجية (`Endpoints`, `Hooks`, `Interfaces`, `Layouts`) تُحمل داخل مجلد الامتدادات.

## 2. الاستفادة الممكنة لنظامنا
- فصل **`Policies`** عن **`Roles`** وإضافة **`Item-level` و`Field-level` Filters** منظم، واستلهام مفهوم `Interfaces/Displays` لفصل نوع البيانات في DB عن طريقة عرضها في `Admin Web` و`Mobile`.
- لا حاجة لبناء `Data Studio` عام يستبدل واجهات المدرسة المخصصة (`UX-C`).
