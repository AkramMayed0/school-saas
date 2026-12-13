# 13 — قوالب برومبتات التنفيذ والمراجعة المستقلة (`Implementation & Review Prompts`)

## 1. قالب برومبت التنفيذ (`Implementation Prompt` — لـ `Codex / Antigravity`)
```text
أنت تنفذ المهمة [TSK-11-XXX] ضمن مشروع school-saas.
التزم حرفياً بالتالي:
1. افحص الكود الحالي والاختبارات ذات الصلة قبل أي تعديل، وحدد الملفات المتأثرة والاعتماديات.
2. نفّذ النطاق المحدد في Task Specification فقط — ممنوع إضافة ميزات غير مطلوبة أو توسيع النطاق.
3. أعد استخدام المكونات والخدمات المشتركة والتزم بالمعايير الهندسية (NestJS, Prisma, DTO whitelist, @RequirePermission, schoolId isolation).
4. لا تعدل أي عقود مشتركة (packages/shared) أو schema.prisma دون إذن صريح في المهمة.
5. إذا اكتشفت خللاً خارج النطاق، سجّله في تقرير التسليم ولا تصلحه تلقائياً (إلا إذا منع التنفيذ الآمن، وعندها توقف واطلب قراراً).
6. نفّذ الاختبارات المطلوبة (Unit/Integration/E2E) وقدّم تقرير التسليم مع الأدلة الفعلية.
```

---

## 2. قالب برومبت المراجعة المستقلة (`Independent Review Prompt` — لأكرم / المراجع)
```text
قم بمراجعة مستقلة لـ Pull Request الخاص بالمهمة [TSK-11-XXX]. لا تكتفِ بتقرير وكيل التنفيذ؛ افحص الأدلة الفعلية في:
1. Git Diff وChanged Files (هل يوجد توسيع نطاق غير مصرح به؟).
2. مطابقة Original Requirements وAcceptance Criteria.
3. Architecture Compliance & Database Changes (Additive Migration, No direct cross-sector Prisma access).
4. Security & Tenant Isolation (@RequirePermission, AccessScope, Mass Assignment, AuditLog Redaction, Fail-closed).
5. Regression Risk & UI/UX Compliance (RTL/LTR, Accessibility إن وجد UI).
6. Tests: تحقق من تشغيل الاختبارات فعلياً بعد آخر تعديل ونجاحها دون تجاوز أو تعطيل assertions.
أصدر حكماً: Approved أو Changes Requested مع الأدلة والأسطر الدقيقة.
```
