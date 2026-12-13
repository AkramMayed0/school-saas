# 12 — مكونات إجراءات العمل المحمية (`Workflow Templates & Guarded State Machines`)

## 1. عقود المكونات المشتركة *(بدون `Generic Workflow Engine`)*

```typescript
export interface WorkflowDefinition {
  readonly workflowKey: string; // e.g. 'sec05.student.transfer'
  readonly owningSector: string;
  readonly coreStates: readonly string[]; // Immutable sector-owned states
  readonly transitions: readonly TransitionContract[];
}

export interface TransitionContract {
  readonly from: string;
  readonly to: string;
  readonly guardKey: string;              // Typed guard owned by sector
  readonly requiredPermission: string;
  readonly customizableApprovalSteps?: boolean;
  readonly sideEffects?: readonly string[]; // Event keys emitted via Outbox
}
```

- **العناصر المرافقة:** `WorkflowTemplate` (إعداد المدرسة لخطوات `ApprovalStep` والبيانات المطلوبة)، `WorkflowVersion` (لربط المعاملات الجارية `In-flight Transactions` بالنسخة التي بدأت بها)، و`TransitionHistory` (سجل تدقيق غير قابل للتعديل للانتقالات).

---

## 2. التنفيذ الذري، التعارض، والاسترداد

| البُعد الهندسي | التصميم المقترح |
| :--- | :--- |
| **الحالات الثابتة vs القابلة للتخصيص** | القطاع يملك `coreStates` والانتقالات الحرجة؛ والمدرسة تخصص `ApprovalStep` ضمن الحدود دون كسر سلامة البيانات |
| **`Atomic Transitions` & `Concurrency`** | فحص الحالة الحالية + `version` في معاملة واحدة (`UPDATE ... WHERE id=? AND status=? AND version=?`) |
| **`Idempotency`** | مفتاح `idempotencyKey` لطلبات الموافقة والرفض لمنع التكرار عند إعادة الإرسال |
| **`Rejection`, `Cancellation` & `SideEffect`** | الانتقال المرفوض يثبت `TransitionHistory` ويطلق حدثاً موثقاً عبر **`Transactional Outbox`** (عند الحاجة) لضمان عدم ضياع الإشعار أو القيد المالي |
| **أمثلة التطبيق** | `Temporary Enrollment` (`RESERVED → ENROLLED`)، `Student Transfer`، `Financial Approvals`، `Academic Rollover` |
