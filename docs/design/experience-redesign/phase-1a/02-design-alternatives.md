# 02 — Student Directory alternatives

## Review the mockups

[Open the standalone design reviewer](mockups/index.html). Its top bar switches the layout, language and sample state. All views use the same fictional records and static files. Navigation chrome is context only. Import, enrollment, export and detail actions explain the handoff and never call the application.

| Alternative | Arabic RTL desktop | English LTR desktop |
| --- | --- | --- |
| A — Compact Register | [Screenshot](mockups/a-desktop-ar.png) · [Open](mockups/index.html?layout=a&lang=ar) | [Screenshot](mockups/a-desktop-en.png) · [Open](mockups/index.html?layout=a&lang=en) |
| B — Balanced Academic Workspace | [Screenshot](mockups/b-desktop-ar.png) · [Open](mockups/index.html?layout=b&lang=ar) | [Screenshot](mockups/b-desktop-en.png) · [Open](mockups/index.html?layout=b&lang=en) |
| C — Operations Workspace | [Screenshot](mockups/c-desktop-ar.png) · [Open](mockups/index.html?layout=c&lang=ar) | [Screenshot](mockups/c-desktop-en.png) · [Open](mockups/index.html?layout=c&lang=en) |

### A — Compact Register

The table is the primary surface. Tight rows and a short header keep the register visible, with secondary operations grouped under **Directory actions**.

- **Workflow** — Search or filter, scan a dense register, then open a named record. Experienced users can work across adjacent rows with fewer vertical movements.
- **Advantage** — High scan density and minimal chrome.
- **Tradeoff** — Import, completeness and export take an additional disclosure. Smaller row spacing is less forgiving with long names and touch input.

### B — Balanced Academic Workspace

A restrained title, enrollment action and visible operational tools lead into one continuous filter-and-register surface. Moderate row spacing keeps names and statuses legible without dividing the directory into cards.

- **Workflow** — Search first, refine with filters, and open a record or choose a visible action. Applied chips keep the scope legible during export or follow-up.
- **Advantage** — Clear action hierarchy with a broad table and fewer surprises for occasional users.
- **Tradeoff** — Fewer rows fit than in A. Visible secondary actions must wrap cleanly on tablet.

### C — Operations Workspace

An inline-start follow-up rail sits beside the same register. It gives missing information and unlinked parent worksets a visible starting point. The brass accent belongs to the follow-up control rather than the general table.

- **Workflow** — Start from a working set, narrow with the same filters, and inspect records requiring follow-up.
- **Advantage** — Recurring operational follow-up is visible without reopening a report.
- **Tradeoff** — The rail reduces table width, and the unlinked-parent workset and its totals need a separately confirmed server-side query and authorization contract. The static counts are computed from the synthetic fixture only.

There are no decorative summary cards. The filtered match count is useful on every layout. C's additional counts have a stated task and would be omitted where scoped, trustworthy aggregates are unavailable. **B is recommended** for the initial pilot. The product owner chooses the final direction.

### D — Adaptive Academic Workspace

D keeps B's visible enrollment, import, export, and completeness actions. It adds A's compact mode as a reversible preference and brings C's follow-up work into a full-width disclosure above the register. Opening it uses vertical space while the table keeps its width. Three quick views remain accessible with the disclosure closed, and additional field filters sit behind a named toolbar disclosure. The table uses 14 px body text and a sticky top header in a bounded desktop scroll area.

| Arabic RTL | English LTR |
| --- | --- |
| [Comfortable desktop](mockups/d-desktop-ar.png) · [Compact with follow-up open](mockups/d-compact-follow-up-ar.png) · [Interactive](mockups/index.html?layout=d&lang=ar) | [Comfortable desktop](mockups/d-desktop-en.png) · [Compact with follow-up open](mockups/d-compact-follow-up-en.png) · [Interactive](mockups/index.html?layout=d&lang=en) |

- **Workflow** — Start in All students, then use search or a quick view. Open follow-up if the task calls for completeness. Switch to Compact during repeated scanning and use Columns to split academic ID from the name when comparing codes.
- **Advantage** — Useful shortcuts remain discoverable, with a working area as wide as B and optional density for experienced users. Moving the academic ID beneath the name makes room for status and authorized custom fields. Codes stay isolated in LTR and remain searchable.
- **Tradeoff** — The stacked ID makes the identity cell taller and can slow repeated column comparisons. The separate ID option supports that task. A bounded sticky table introduces a second scroll area and warrants focus and zoom checks in the real shell.
- **Approval boundary** — The mocked Unlinked parents view is an illustration. A production implementation needs a server-side, role-scoped predicate with consistent list, count and export rules. Missing activity represents the existing authorized missing-value operator on an eligible field. No parent-link aggregate, selected-row export or new bulk mutation is introduced by this proposal.
