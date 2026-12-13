# 10 — المعايير الهندسية ومسودة `AGENTS.md` (`Engineering Standards`)

> **تنبيه:** هذا المرجع ملزم للمطورين ووكلاء الذكاء الاصطناعي **بعد اعتماده من أكرم فقط**؛ **ولا يُعدّل ملف `AGENTS.md` الفعلي الآن**.

## 1. المعايير الهندسية الأساسية (17 محوراً مختصراً)
1. **هيكل المستودع والتسمية:** `apps/api/src/modules/<sector>/`، `packages/shared/src/`، ملفات `kebab-case`، أصناف `PascalCase`.
2. **`TypeScript`:** وضع `strict`، منع `any` غير المبرر، تصدير العقود المشتركة من `@school-saas/shared`.
3. **`NestJS Modules` & `Shared Services`:** عدم استيراد خدمات قطاع آخر خارج `contracts/`؛ استخدام الخدمات المشتركة (`Audit`, `Config`, `CustomFields`) بدل التكرار.
4. **`Prisma & Migrations`:** عزل `schoolId` إلزامي في كل استعلام؛ استخدام `Additive Migrations`؛ منع `Cascade Delete` على المعاملات التاريخية.
5. **`DTO Validation` & `API Errors`:** `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` + أكواد خطأ موحدة (`CFG_*`, `MODULE_*`).
6. **`Authorization` & `Tenant Isolation`:** فرض `JwtAuthGuard + RolesGuard + @RequirePermission + AccessScopeService` ومنع `Mass Assignment` على الحقول المحمية قبل التنفيذ والبحث والتصدير.
7. **`Logging & Audit`:** تسجيل التعديلات في `AuditLog` مع `Redaction` للأسرار والبيانات الحساسة.
8. **`Event Contracts` & `Config Registry`:** أحداث موثقة بالإصدار + `Idempotency`؛ تسجيل كل إعداد في `Typed Registry`.
9. **`Testing`, `Dependencies` & `Security`:** اختبارات وحدة وتكامل وعزل لكل `PR`؛ حظر `eval/JS/SQL` الحر؛ توثيق أي تغيير عقدي.

---

## 2. مسودة مقترحة لـ `AGENTS.md` *(للاعتماد لاحقاً — لا تُطبّق تلقائياً)*
```markdown
# AGENTS.md (Proposed Draft for Akram Approval)
- Inspect existing code & tests before editing. Implement ONLY the assigned Task ID scope.
- Never modify shared contracts (`packages/shared`), `schema.prisma`, or other sectors without explicit approval.
- Always enforce `@RequirePermission`, `AccessScopeService`, `schoolId` isolation, and `AuditLog` redaction.
- Never use `eval`, raw SQL string interpolation, or silent fallbacks for security checks (`Fail-closed`).
- Run relevant unit/integration/e2e tests and report exact output + changed files in your PR summary.
```
