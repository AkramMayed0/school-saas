# 04 — Interaction patterns

## Verified existing patterns

| Pattern | Implementation | Preserve or evolve |
| --- | --- | --- |
| Timetable placement | `TimetablePanel.tsx` lines 293–345 and 400–610 use `draggable`, React payload/hover state, and native drop events. A subject drop creates a slot or replaces its subject. Moving a slot updates day/time on an empty period or calls the swap endpoint for an occupied period. On success it reloads; on failure it displays an error. | Preserve server operations, school context and conflict handling. Keep the explicit slot editor in `TimetableModals.tsx`. |
| Ordered fields | `CustomFieldsSettingsPanel.tsx` uses explicit move buttons and a reorder request for definitions, and draft option reordering before saving. | Reuse as a model for predictable, keyboard-operable reorder actions. Preserve stable identifiers. |
| Contextual actions | Student, staff, and parent views use row actions and detail drawers. Groups and Communication have contextual actions in their list/detail flows. | Make the primary action a button or link with a stable name. Reserve a named overflow control for secondary actions. |
| Bulk workflows | `BulkImportStudentsPanel` binds preview and confirmation. `AttendancePanel` supports batch entry. `FinancePanel` has its own invoice workflows. | Share visual structure for selection, review, outcome and retries. Keep validation, signed previews, eligibility and result handling inside the domain workflow. |
| Confirmation | `ConfirmDialog`, `Modal`, and native confirmation in `CustomFieldsSettingsPanel` handle distinct choices. | Keep interruption for destructive, irreversible, or ambiguous operations. Use inline confirmation or immediate save with visible state when the risk permits. |

## Recommended interaction contracts

- **Inline edits.** Start with one reversible, frequently changed field. Enter or an explicit Save commits. Escape or Cancel returns the original value. Keep the draft on validation failure and restore focus after completion. Use the existing mutation authorization, validation, and audit trail.
- **Timetable.** Separate selecting a lesson from moving it. Pilot a clearly labeled handle for pointer drag, keyboard pickup/target/drop, and a touch-friendly Move action that selects day and period. Provide named targets, move and swap previews, a way to cancel, and accessible completion/error announcements. Booking conflicts remain server decisions. Test RTL day/period navigation explicitly.
- **Bulk operations.** State whether selection covers visible rows or every matching record. Default to explicitly selected IDs, distinguish disabled and unauthorized actions, and summarize partial successes and recovery. Preserve signed import and audited export.
- **Navigation.** Keep a stable module location and contextual command order across viewport sizes. Make frequent school tasks visible without creating a generic command palette.

## Dependency decision

Use the existing manifest for the directory pilot. Consider dnd kit only if the timetable prototype benefits from its pointer/touch and keyboard sensors. A prototype must prove localized announcements, correct RTL targeting, drag versus scroll behavior, and a non-drag equivalent. Pin and review the chosen package generation and test bundle cost and compatibility before adoption. [dnd kit sensor documentation](https://dndkit.com/react/guides/sensors/)

Consider a headless table engine only after at least two modules show the same complex table-state needs. Native tables and controlled state already cover the directory baseline. Evaluate preservation of server pagination and semantics, accessibility burden, RTL sticky positioning, maintenance, and bundle size. No dependency change is proposed for Discovery.
