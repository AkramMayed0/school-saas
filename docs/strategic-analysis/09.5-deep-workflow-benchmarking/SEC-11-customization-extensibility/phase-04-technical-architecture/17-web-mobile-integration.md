# 17 — التكامل مع الويب وتطبيق الجوال (`Web & Mobile Integration`)

## 1. فصل البيانات الوصفية عن المكونات القابلة للتنفيذ

> **قاعدة أمنية:** تميز المنصة بين **`UI Metadata`** (بيانات وصفية JSON للترتيب والتسميات والأقسام والشروط التصريحية) وبين **`Executable Components`** (مكونات React/Expo مكتوبة ومترجمة مسبقاً)؛ **ولا يُسمح للبيانات الوصفية بتحميل أو تشغيل كود غير موثوق**.

---

## 2. آليات التكامل في `Next.js Admin Web` و`Expo Mobile`

| المحور | التصميم التقني المقترح |
| :--- | :--- |
| **`Navigation & Route Registration`** | يقرأ الويب والجوال مساهمات `navigationContributions` ويصفيانها حسب **`SchoolModule`** و**صلاحيات المستخدم** (والحماية الفعلية تبقى في `Backend`) |
| **`Dynamic Form Renderer`** | مكون مشترك يستخدم `Shared Field Components` وعقد `FormDefinitionContract`؛ ويُستخدم للنوافذ الديناميكية **دون فرضه على الشاشات المتخصصة عالية التفاعل** (مثل منشئ الجدول الدراسي أو شاشة الدردشة) |
| **`Configuration Queries` & `Preview Mode`** | استعلام موحد لجلب `EffectiveConfig` + وضع معاينة (`Preview Mode`) يعرض أثر تعديل النموذج قبل نشره |
| **`Draft Editing`, `Error Handling`, `RTL/LTR` & `A11y`** | ربط أخطاء `Backend` بمعرف الحقل مباشرة، دعم اتجاهين `RTL/LTR`، وتسميات `aria-label` |
| **`Offline Behavior` (Mobile)** | يخبئ تطبيق `Expo` آخر نسخة صالحة من `FormDefinition` و`EffectiveConfig` محلياً للعرض، مع **إعادة تحقق إلزامية في `Backend`** عند المزامنة |
