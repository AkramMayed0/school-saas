# 06 — مقارنة المنصات التعليمية (`OpenEduCat`, `PowerSchool`, `OpenEMIS`)

> **المصادر (`2026-12-13`):** [OpenEduCat GitHub](https://github.com/openeducat/openeducat_erp) | [PowerSchool Developer](https://developer.powerschool.com/) | [OpenEMIS API](https://api.openemis.org/)

| البعد المعماري | `OpenEduCat` *(مفتوح المصدر)* | `PowerSchool` *(مغلق المصدر)* | `OpenEMIS` *(مفتوح المصدر)* |
| :--- | :--- | :--- | :--- |
| **البنية الأساسية** | وحدات فوق `Odoo` (`openeducat_core`, `admission`, `fees`, `library`) | `SIS` مركزي مع **`Plugin Framework`** (حزم `.zip/.xml`) و`PowerQueries` | نظام وزاري/إقليمي (`CakePHP`) مع **`Core APIs v4/v5`** ووحدات إضافية |
| **آلية إضافة قطاع جديد** | إضافة وحدة `Odoo` تعتمد على `openeducat_core` في `__manifest__.py` | تثبيت `Plugin` يضيف صفحات مخصصة وجداول امتداد دون تعديل النواة | إضافة `Plugin Module` (مثل `Library`, `Transport`) يرتبط بـ `Core APIs` |
| **تخصيص الحقول والسياسات** | وراثة النماذج (`_inherit`) و`XML Views` | جداول/حقول امتداد (`Database Extensions`) مرتبطة بالكيان الأساسي | حقول مخصصة (`Custom Fields`) وإعدادات وزارية مركزية |
| **الدرس لـ `school-saas`** | فصل `Core` التعليمي (`SEC-01..05`) عن الوحدات الإضافية (`Library`, `Transport`) | **تجنب تغير جداول النواة** عند إضافة تخصيص؛ استخدم امتدادات وعقود API | نموذج قوي للحوكمة الوزارية وتعدد المستويات مع فصل الوحدات الاختيارية |
