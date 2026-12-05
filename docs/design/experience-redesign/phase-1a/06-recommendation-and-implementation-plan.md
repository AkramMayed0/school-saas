# 06 — Recommendation and approval plan

## Recommendation

Choose **B — Balanced Academic Workspace** for the first implementation. It keeps the register central, makes enrollment, import/export and follow-up discoverable, and gives keyboard navigation and viewport changes a consistent structure. A's density could be tested as a later display preference. C is appropriate for a follow-up-heavy workflow once scoped queries and policy are available.

## Proposed Phase 1B sequence, pending approval

1. Confirm the alternative, canonical terminology and initial column set with the product owner. Decide the placement of existing privileged invitation actions and accept the classroom-assisted Grade control, or authorize a separate grade-wide API discussion.
2. Isolate the Directory presentation from its dashboard orchestration. Reuse existing list and export criteria, custom-field filtering, existing import and enrollment entry points, and details handoff. Add semantic names, focus management, clear and retry controls, and the Directory-only width treatment.
3. Verify with synthetic accounts for admin and restricted roles. Compare representative lookup, classroom filter, missing-value navigation, pagination, import entry, export, keyboard details, narrow layout and error recovery. Run the existing regression suite, then targeted browser tests for the approved changes.
4. Obtain acceptance for the Directory before touching another module. Any changes to server filters, returned fields, bulk behavior, or app-wide typography receive their own approval.

## Approval questions

- Which of A, B or C should govern the pilot?
- Should the compact density be reconsidered after the pilot, and which existing actions belong in the row menu?
- Should existing invitation actions remain behind a privileged Directory disclosure for compatibility, or move only if the current record workflow already supports them?
- Can Grade begin as a classroom-picker aid? Grade-wide listing/export and C's parent-link query are separate candidates.

Phase 1A ends at this decision. The artifacts live under `docs/design/experience-redesign/phase-1a/`. No application dependencies, API contracts, schemas, or production components changed.

## D as an approval option

D offers a fuller synthesis for an administrator who alternates between ordinary registration work and periodic follow-up. It can be approved as a single Directory direction with comfortable default, compact switch, contextual filters, and an expandable follow-up band. Release the unlinked-parent quick view only after separate approval of a server-side predicate. Retain B as the simpler baseline when the added controls do not justify their cost. No approval is presumed.
