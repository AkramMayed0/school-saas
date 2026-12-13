# 10 — معمارية النماذج الديناميكية (`Dynamic Forms Architecture`)

## 1. نموذج تعريف النموذج (`FormDefinition` & `FormVersion`) *(توضيحي)*

```typescript
export interface FormDefinitionContract {
  readonly formKey: string;          // e.g. 'student.admission'
  readonly entityKey: string;
  readonly context: 'CREATE' | 'EDIT' | 'VIEW';
  readonly version: number;
  readonly status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  readonly sections: readonly {
    readonly id: string;
    readonly labelAr: string;
    readonly labelEn: string;
    readonly columns: 1 | 2 | 3;
    readonly fields: readonly FormFieldRef[];
  }[];
}

export interface FormFieldRef {
  readonly fieldKey: string;
  readonly order: number;
  readonly colSpan?: 1 | 2 | 3;
  readonly helpTextAr?: string;
  readonly helpTextEn?: string;
  readonly visibleWhen?: ConditionExpression;  // Declarative AST
  readonly requiredWhen?: ConditionExpression; // Declarative AST
}
```

---

## 2. فصل السياقات ومشاركة العقود

- **سياقات `Create / Edit / View`:** يمكن للمدرسة تخصيص قالب مستقل لكل سياق أو استخدام قالب افتراضي موحد، مع دعم **`Form Templates`** و**`Draft / Published Versions`**.
- **مشاركة العقود بين `Backend` و`Next.js` و`Expo`:** تصدّر حزمة `@school-saas/shared` تعريف الأنواع ودالة التقييم الحتمية للشروط (`evaluateCondition`)؛ **لكن يظل `Backend` هو مصدر الثقة الوحيد** عند حفظ البيانات، بينما يستخدم `Frontend/Mobile` العقد نفسه للمعاينة الفورية (`Frontend Preview Consistency`) وتوجيه المستخدم دون السماح بأي كود قابل للتنفيذ.
