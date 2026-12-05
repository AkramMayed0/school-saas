# 03 — Proposed component specifications

All specifications below are proposals. Reuse the existing Admin Web components where their behavior meets the specification.

| Component | Proposal and states |
| --- | --- |
| Directory header | **دليل الطلاب / Student Directory**. Supporting text explains finding and reviewing enrollment records. **تسجيل طالب / Enroll student** is the primary action. Use **Import** for CSV/XLSX and show format choices inside the existing wizard. **Export results** and **Data completeness** have lower priority. A places these in a single actions disclosure. |
| Search and filters | One labeled search with a short debounce on the real list. Grade narrows the classroom picker to authorized rooms. Classroom and status use their existing query semantics. Custom fields appear only when authorized and permitted by operator/type. The mock exposes one harmless custom choice field and its missing state. Production retains the existing type/operator editor and validation. |
| Filter chips | Write readable labels for applied values and operators. Individual removal and **Clear filters** reset pagination. Preserve authorized defaults after reset and distinguish pending filters from applied export scope. |
| Register | Use native table semantics, a stable name column, academic ID, grade/classroom, status, parent-link indicator, and eligible custom columns. The name opens the existing detail view and has a reachable focus target and meaningful localized name. |
| Columns | Keep the identity and row-action affordances available. Offer optional authorized columns, retain the currently approved bounded custom-column behavior, and support reset to defaults. UI preferences control presentation only. Column hiding never grants or revokes access. |
| Row actions | Provide a named action disclosure tied to the student. Show only existing actions appropriate to current permissions and scope. The mock displays Open record as the baseline action. Invite copy/regeneration stays apart from normal table scanning and only appears through an existing authorized workflow. |
| Selection | Header checkbox selects visible rows on the current page, with mixed state for partial selection. Count selected rows and offer clear selection. Clear selection on any page or query change. The bar is a contextual slot for a separately approved action, with no new bulk mutation or selection-export mode in Phase 1A. |
| Pagination | Announce current range and authorized count. Buttons have clear previous/next names and boundary states. Keep the production server page size of 25 and existing authenticated criteria. Preserve focus when moving between pages. The mock uses eight rows so the whole pattern fits in a review image. |
| Parent-link state | Display **Linked / Unlinked** only for authorized viewers with reliable relationship data. Show **Unavailable** if the response cannot establish that fact. A generated invitation code does not establish a link. |
| State surface | Initial load has text and reserved table space. During refresh maintain the previous applied scope or clearly mark stale rows while waiting. Genuine empty state offers permitted enrollment/import. No matches offers clear filters. Error preserves criteria and offers retry. Keep actions appropriately unavailable while scope or data is unresolved. |

## Visual rules

Use #204D3B actions; #F7F7F3 canvas; #FFFFFF surface; #222824 ink; #687169 secondary ink; #E0E3DD borders; #B49A65 accents. Use the existing 4 px rhythm and 4–6 px corners. Use IBM Plex Sans Arabic, with 28–32 px title, 14 px body, 12–13 px supporting text, and 38 px standard toolbar controls as starting values. Keep styling differences focused on the density and placement of actual work.

## D-specific component options

- Comfortable is the default. Compact reduces row padding and action height while keeping 14 px ordinary table text. Measure long labels, row focus and touch targets before selecting persistence.
- The follow-up section opens above the table without taking a side column. The quick-view group sits outside the disclosure and keeps selection state with an accessible pressed indicator.
- Additional fields opens the sample allowed choice picker. A real slice would reuse the existing type and operator controls behind the disclosure. A chosen value appears as an applied chip.
- Columns includes a name-and-ID placement switch as well as column visibility. The name remains a semantic action. The displayed ID can be hidden or moved to its own column without changing the identifier or search contract.
- Sticky headers are scoped to the desktop table scroll region. Keyboard scrolling must keep the focused row visible. Narrow layouts use the document scroll and stacked identifying details.
