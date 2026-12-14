# 04 — مصفوفة القبول والاختبارات الشاملة (`Master Acceptance & Test Matrix`)

تجمع هذه المصفوفة جميع معايير القبول للمهام الأربع (`005A`, `005B`, `005C`, `006`) والمهمة المقترحة (`005D`)، وتربطها ببوابات الجودة الكاملة.

| المعرف (`AC ID`) | المهمة | المرجع (`Blueprint / GAP`) | وصف المعيار المختصر | نوع الاختبار | ملف الاختبار المستهدف |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `AC-005A-01` | `005A` | `GAP-007`, `NFR-11-01` | إبطال جميع جلسات المستخدم عبر `POST /api/auth/logout` (`tokenVersion++`) | `Integration / Security` | `tsk-11-005a-auth-session.spec.ts` |
| `AC-005A-02` | `005A` | `GAP-007`, `AC-11-40` | إبطال `REST` و`WS` فوراً عند تعطيل الحساب/العضوية أو سحب الدور/الصلاحية | `Security / Regression` | `tsk-11-005a-auth-session.spec.ts` |
| `AC-005A-03` | `005A` | `GAP-007`, `AC-11-40` | إبطال جلسة مستخدم الوزارة فوراً عند التعطيل أو تعديل الصلاحيات | `Security` | `tsk-11-005a-auth-session.spec.ts` |
| `AC-005A-04` | `005A` | `GAP-007` | السماح بـ `logout` و`change-password` فقط عند `mustChangePassword=true` | `Security` | `tsk-11-005a-auth-session.spec.ts` |
| `AC-005A-05` | `005A` | `GAP-007`, `OD-02` | سياق مؤسسة موثق في `WS` للمستخدم متعدد المدارس دون قبول `schoolId` مزور | `Security / WS` | `tsk-11-005a-auth-session.spec.ts` |
| `AC-005B-01` | `005B` | `GAP-027`, `AC-11-23` | رفض الحقول غير المصرح بها (`400`) عبر `ValidationPipe(whitelist)` | `API Security` | `tsk-11-005b-rest-validation-scope.spec.ts` |
| `AC-005B-02` | `005B` | `GAP-027` | خلو جميع المتحكمات من `@Body()` مضمن `{ ... }` أو `any` | `Static / Unit` | `tsk-11-005b-rest-validation-scope.spec.ts` |
| `AC-005B-03` | `005B` | `GAP-027`, `NFR-11-01` | رفض `RolesGuard` للمسار غير الموسوم + حفظ `tenants/modules` بسياسة صريحة | `Security / Regression` | `tsk-11-005b-rest-validation-scope.spec.ts` |
| `AC-005B-04` | `005B` | `GAP-027`, `NFR-11-02` | منع تجاوز `schoolId` بين المدارس (`403/404`) | `Tenant Isolation` | `tsk-11-005b-rest-validation-scope.spec.ts` |
| `AC-005B-05` | `005B` | `GAP-027` | جرد كامل للمسارات المتأثرة بـ `Fail-closed` + انحدار إيجابي قبل الدمج | `Inventory / Regression` | `tsk-11-005b-rest-validation-scope.spec.ts` |
| `AC-005C-01` | `005C` | `GAP-001`, `OD-04` | استجابة `429 Too Many Requests` + `Retry-After` حتمية عند تجاوز الحد | `Load / Security` | `tsk-11-005c-rate-limiting.spec.ts` |
| `AC-005C-02` | `005C` | `GAP-001`, `OD-04` | مقاومة تزوير `x-school-id` و`X-Forwarded-For` على المسارات العامة | `Security` | `tsk-11-005c-rate-limiting.spec.ts` |
| `AC-005C-03` | `005C` | `GAP-001` | تغطية مسارات `auth/*`, `custom-roles/*`, والنقاط الحساسة | `Integration` | `tsk-11-005c-rate-limiting.spec.ts` |
| `AC-005C-04` | `005C` | `GAP-001`, `OD-04` | انحدار المرور الطبيعي ضمن الحد دون كسر اختبارات `E2E` | `Regression` | `tsk-11-005c-rate-limiting.spec.ts` |
| `AC-005D1-01..04` | `005D-1` | `GAP-004`, `OD-03` | منع تصعيد أدوار الموظفين، حماية مسارات الطلاب الـ `8` والبيانات الحساسة | `Security / Regression` | `tsk-11-005d1-staff-student-security.spec.ts` |
| `AC-005D2-01..04` | `005D-2` | `GAP-004`, `OD-03` | تفويض `communication/groups/homework/attendance` (`49` مساراً) بلا انحدار | `Security / Regression` | `tsk-11-005d2-interaction-authz.spec.ts` |
| `AC-005D3-01..03` | `005D-3` | `GAP-004`, `OD-03` | تفويض `finance/transport/audit-log/admin` (`38` مساراً) + نطاق الموارد | `Security / Regression` | `tsk-11-005d3-admin-finance-authz.spec.ts` |
| `AC-006-01..03` | `006` | `OD-05` | إتمام التجربة: حفظ السكربتات والأدلة، عزل/تنظيف، وقبول فشل الفرضية كـ `Deliverable` دون اعتماد `DEC/ADR` | `PoC Completion / Governance` | فرع `poc/tsk-11-006-*` |
| `HYP-01..03` | `006` | `DEC-11-01/05/06`, `ADR-11-08` | عتبات نجاح الفرضية: `DAG < 100ms` (`01`), `0` أخطاء (`02`), `0` عمليات ملغاة + `Fail-closed` (`03`) | `PoC Hypothesis Gate` | فرع `poc/tsk-11-006-*` |

---

## بوابات الجودة الكاملة في `CI` (`Complete CI Quality Gates` — `.github/workflows/ci.yml`)

لا يُقبل أي `PR` إنتاجي ما لم يجتز جميع البوابات التالية على قاعدة اختبار معزولة (`school_saas_test`) مع الحفاظ على البيانات المحلية:
1. **تثبيت الاعتماديات:** `pnpm install --frozen-lockfile`
2. **توليد وفحص قاعدة البيانات والانحراف:**
   - `pnpm --filter @school-saas/api prisma:generate`
   - `pnpm --filter @school-saas/api exec prisma validate`
   - `pnpm --filter @school-saas/api exec prisma migrate deploy`
   - `pnpm --filter @school-saas/api exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code`
3. **بناء الحزمة المشتركة وفحص الأنواع (`Typecheck`):**
   - `pnpm --filter @school-saas/shared build`
   - `pnpm typecheck` (`api`, `admin-web`, `app`)
4. **اختبارات الوحدة والتكامل والانحدار الأمني:** `pnpm --filter @school-saas/api test` (ضد `TEST_DATABASE_URL` المعزولة)
5. **فحص الجودة (`Lint`):** `pnpm --filter @school-saas/admin-web lint`
6. **بناء الإنتاج (`Production Builds`):** `pnpm --filter @school-saas/api build` و`pnpm --filter @school-saas/admin-web build`
7. **المراجعة الهندسية المستقلة (`Independent Engineering Review`):** **لا يُعد نجاح `CI` كافياً بمفرده لإثبات القبول الوظيفي أو الأمني**؛ بل يلزم فحص التغييرات ومعايير القبول يدوياً من المراجع المستقل.
