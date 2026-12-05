# 01 — Student Directory workflow

## Verified baseline

Phase 0 observed the existing directory in Edge at 100% zoom. At 1,440 CSS px the table fit its 1,102 px scroll container. At 900 px it needed 797 px in Arabic and 856 px in English inside a 610 px container. At 390 px the container was 356 px. The student detail action was attached to a non-focusable row. No-results and a synthetic failure had no dedicated clear-search or retry action in the sampled view. Current screen references are in [Discovery evidence](../03-ui-ux-inconsistencies.md).

The current directory already provides server search, classroom and status controls, a custom-field operator editor, configurable eligible columns, 25-row pagination, an authorized completeness report and audited export. The title foregrounds parent invitation codes, and the directory displays the codes alongside copy and regenerate actions. Relevant sources are `apps/admin-web/src/app/dashboard/page.tsx` around `directoryParams`, `exportStudentsCSV`, and the student table, and `apps/api/src/core/school-admin/school-admin.controller.ts` around the list, export and completeness handlers.

## Proposed task flow

1. **Find a student.** Enter a name or academic ID. Use grade to locate the classroom, then apply classroom, status, or an authorized custom-field criterion. Show applied criteria as removable chips and reset to page 1 when criteria change.
2. **Open a student record.** Activate the student name with pointer or keyboard. Keep the existing details workflow and restore directory context on return.
3. **Enroll or import.** Use one primary **Enroll student** action. Start the existing import wizard from **Import**. The mockups demonstrate the entry points with inert explanations.
4. **Follow up on missing data.** Open the completeness report and apply an existing authorized missing-value filter. Parent-link status is an indicator. View or manage the relationship through an eligible existing workflow.
5. **Export matching records.** Review the active criteria, then use audited CSV export. Keep export scope distinct from visible-page selection. Display applicable existing bounds and errors before interpreting the output as complete.
6. **Recover.** Clear filters after no results. Retry a failed read without losing filters or column preferences. Keep a stable range and total as pages change.

## Task comparison

The table compares designed affordances and the verified baseline. It is a walkthrough with synthetic records, without user timing or measured productivity claims.

| Task | Current interface | A — Compact Register | B — Balanced Academic Workspace | C — Operations Workspace |
| --- | --- | --- | --- | --- |
| Locate ST-1048 | Search works, then pointer row action | Search, dense row, named action | Search, clearer hierarchy, named action | Search within workset, with queue visible |
| Find an unfilled allowed custom field | Completeness report and missing action | Directory actions menu, then completeness | Direct completeness action and visible filter chips | Missing-activity workset and direct completeness |
| Review parent-link status | Codes and copy/regenerate tools are prominent | Compact link state | Text status beside grade and academic ID | Link state plus illustrative follow-up queue |
| Prepare a filtered export | Direct audited CSV action | Open action menu, then export | Direct export next to Import | Direct export with workset scope to review |
| Recover after an unsuccessful search | Change or delete query manually | Clear filters within dense tools | Clear in toolbar and results | Clear criteria or leave the workset |

All alternatives display the same fictional 12 students, with eight rows for comparison on the desktop first page. The production page size, report limits and permissions remain Phase 1B acceptance criteria.

## D walkthrough additions

| Task | D — Adaptive Academic Workspace |
| --- | --- |
| Locate ST-1048 | Search supports the academic ID. The ID is shown under the named record action in the default view. |
| Scan several IDs | Switch to Compact, then use Columns to move the ID to a separate column for comparison. |
| Follow up a permitted missing value | Use the Missing activity quick view or open the collapsible panel to reach completeness. |
| Review unlinked parents | Try the synthetic quick view. Production availability depends on server and permission approval. |
| Keep context while scrolling | The desktop table retains its column headers. Follow-up can be collapsed without changing table width. |
