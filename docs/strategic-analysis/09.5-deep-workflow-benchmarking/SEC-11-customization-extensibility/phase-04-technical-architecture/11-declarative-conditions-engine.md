# 11 — محرك الشروط التصريحية الآمن (`Declarative Conditions Engine`)

## 1. عقد الشروط التصريحية (`Typed AST` — بدون `eval` أو `JS` أو `SQL`) *(توضيحي)*

```typescript
export type ConditionOperator =
  | 'EQ' | 'NEQ' | 'IN' | 'NOT_IN' | 'GT' | 'GTE' | 'LT' | 'LTE' | 'IS_EMPTY' | 'IS_NOT_EMPTY';

export type ConditionExpression =
  | { readonly type: 'RULE'; readonly field: string; readonly op: ConditionOperator; readonly value?: unknown }
  | { readonly type: 'AND' | 'OR'; readonly children: readonly ConditionExpression[] }
  | { readonly type: 'NOT'; readonly child: ConditionExpression };
```

---

## 2. ضوابط السلامة، التحقق، والتقييم الحتمي

| الضابط التقني | الآلية المطبقة |
| :--- | :--- |
| **`Expression Validation` & `Type Checking`** | التحقق من وجود `field` في الكيان، وتوافق `op` مع `dataType` (مثل منع `GT` على `boolean`) |
| **`Field Dependency Graph` & `Cycle Detection`** | بناء رسم بياني للاعتماديات (`Field A → Field B`) وفحص **`DAG`** لرفض أي دورة عند حفظ النموذج |
| **`Maximum Expression Complexity`** | تقييد العمق الأقصى (مثلاً `depth <= 4`) وعدد العقد (`nodes <= 25`) لمنع استهلاك المعالج |
| **`Null & Missing Values`** | تعريف حتمي: `IS_EMPTY` تشمل `null | undefined | ''`؛ والمقارنات العددية على `null` ترجع `false` |
| **`Deterministic Evaluation` & `Backend Enforcement`** | نفس الدالة النقية (`Pure Function`) في `@school-saas/shared` تُنفذ في `Backend` قبل التحقق من الإلزامية |
| **حماية `Core Integrity` و`Security Policies`** | **لا يُسمح** لشرط إخفاء في النموذج بإخفاء أو إسقاط إلزامية `Core Integrity Field` أو حقل مفروض بسياسة `Locked` |
