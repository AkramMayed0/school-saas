# 09 — النماذج الديناميكية ومصمم النماذج (`Dynamic Forms & Form Builder`)

## 1. البنية الموحدة للنماذج (`FormDefinition` & `FormVersion`)
- **سياقات مستقلة:** دعم `Create` و`Edit` و`View` لكل كيان مسجل في `EntityRegistry` يدعم تخصيص النماذج (`STUDENT`, `STAFF`, `PARENT`, `CLASSROOM`... إلخ).
- **الفرق بين تعريف الحقل وموقعه:** يعيش تعريف الحقل وقواعده في `CustomFieldDefinition`، بينما يحدد `FormDefinition` الأقسام (`Sections`)، المجموعات (`Groups`)، ترتيب الظهور، الأعمدة المتجاوبة (`1/2/3`)، التسميات ثنائية اللغة (`AR/EN`)، ونص المساعدة.

---

## 2. تجربة مصمم النماذج السحبي (`5-Zone Form Builder`)
- **المناطق الخمس:** `Field Library` (مع زر `+ حقل جديد` فوري)، `Form Canvas` (سحب وإفلات + **بدائل لوحة المفاتيح وأزرار الأسهم**)، `Properties Inspector`، `Form Structure`، و`Preview Toolbar` (`Desktop/Mobile`, `RTL/LTR`).
- **الحفظ والنشر والتزامن:** `Undo/Redo`، `Draft Autosave` (مع حفظ محلي مؤقت عند انقطاع الاتصال وإعادة المحاولة عند الفشل)، كشف تعارض التعديل المتزامن (`409 Conflict`)، ومعاينة حية لا تنفذ أي `Side Effects`.
- **الحدود الصارمة:** **لا يُسمح** عبر `Form Builder` بحذف أو إخفاء `Core Integrity Fields` أو تجاوز `Security Policies` المفروضة من طبقة أعلى.
