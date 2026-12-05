# 06 — Incremental redesign roadmap

## Proposed sequence

| Stage | One module or surface at a time | Deliverable and review gate |
| --- | --- | --- |
| 0 — Discovery | Current audit | Review verified sources, evidence limits, and the design direction. Approve one pilot surface. |
| 1 — Student directory pilot | `app/dashboard/page.tsx` directory view only | Confirm a reusable directory toolbar, table frame, semantic row action and contextual actions. Compare student lookup, open record, find missing data, and export with synthetic users. Keep server filters, pagination, field policy and export intact. |
| 2 — Record details and form framing | Student detail first, then Staff and Parents independently | Standardize drawer focus, inline editing of one low-risk field, validation recovery and success states. Preserve `DynamicFieldsForm`, credential boundaries, and field authorization. Extract shared framing only after repeated use. |
| 3 — Attendance | `AttendancePanel` | Apply efficient keyboard movement, status clarity, and scoped batch entry to a real daily school task. Preserve roster scope and writes. |
| 4 — Timetable | `TimetablePanel` with its existing slot editor | Prototype pointer drag, keyboard and tap-based movement, conflict feedback and choice of move/swap. Adopt a library only if the prototype requires it. Preserve native slot endpoints. |
| 5 — Remaining modules | Academic Structure, Groups, Communication, Homework, Finance, and Transport in separate reviews | Reuse proven patterns on one page at a time. Preserve specialized actions and domain semantics. |
| 6 — Shell integration | `AppShell`, module routing and status conventions | Apply learnings about content width and navigation after pilots. Validate portal roles and deep links on a per-module rollout. |

## Acceptance for each future slice

1. Record the current task, baseline completion time, errors, and recovery on representative synthetic workflows.
2. Confirm the user jobs and updated view in Arabic and English before implementing it.
3. Check keyboard task completion, control names, focus restoration, and narrow layout at 100% zoom. Add assistive-technology and touch checks where the interaction depends on them.
4. Compare the same tasks and states before and after. Record changed contracts and known limitations.
5. Run existing regressions and verify the slice preserves tenant, role, record, field, audit, export and credential behaviors. Use any additional tests required by the affected interaction.
6. Request review of the single slice before advancing.

The roadmap leaves the completed Dynamic Fields work in place. Its existing settings, signed preview, secure CSV export, and archive behavior form baseline acceptance fixtures. Phase 0 adds reports and screenshots only.
