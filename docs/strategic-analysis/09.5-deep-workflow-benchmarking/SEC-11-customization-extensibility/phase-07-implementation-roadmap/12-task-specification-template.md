# 12 — القالب الموحد لتجهيز المهمة (`Ready-to-Execute Task Template`)

> يستخدم **أكرم** هذا القالب لتجهيز كل مهمة قبل نقلها إلى `Ready`، بحيث ينفذها المطور دون الحاجة لقراءة جميع وثائق القطاع.

```markdown
# [TSK-11-XXX] — <عنوان المهمة>

## 1. Task Specification
- **Business Objective:** ...
- **Functional / Non-Functional Requirements:** (FR-11-.., NFR-11-.., BR-11-..)
- **Expected Behavior:** ...
- **Required UI / Design Readiness Gate:** (إن وجد، أو "لا توجد واجهة")
- **API and Data Contracts:** ...
- **Permissions & Tenant Isolation:** ...
- **Edge Cases:** ...
- **Scope Boundaries (In-Scope / Out-of-Scope):** ...
- **Acceptance Criteria:** (AC-11-.. بصيغة Given/When/Then)

## 2. Implementation Prompt (For Codex / Antigravity)
(راجع 13-implementation-review-prompts.md)

## 3. Independent Review Prompt (For Akram / Reviewer)
(راجع 13-implementation-review-prompts.md)

## 4. Acceptance Checklist
- [ ] كل معيار قبول متحقق باختبار فعلي...

## 5. Delivery Evidence Required
- Pull Request Link | Commit Hash | Changed Files | Test Results (exact command output)
- Screenshots (إن وجد UI) | Migration Notes (إن وجد) | Known Limitations / Remaining Issues
```
