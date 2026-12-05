# 05 — Proposed design system

## Recommendations for review

Use the visual language of a school register. Make the table, timetable, or form the main work area. Put filters above the records they affect, place actions next to the selected item, and give exceptions clear text and a clear next action. Keep supporting surfaces quiet.

| Proposed base role | Initial value | Rationale |
| --- | --- | --- |
| Action | `#204D3B` | Preserve existing academic green for the strongest action and visible focus |
| Canvas | `#F7F7F3` | Preserve warm working background |
| Surface | `#FFFFFF` | Use for the primary work area |
| Text | `#222824` | Preserve ink on neutral backgrounds |
| Secondary text | `#687169` | Use at full opacity for short supporting text on tested surfaces |
| Border | `#E0E3DD` | Use light dividers for organization; test stronger boundaries where essential |

Retain brass as a supporting accent. Define selected, danger, warning, success, and information roles with text and icons alongside color. Keep one canonical source for CSS variables and expose their roles through Tailwind. Retain IBM Plex Sans Arabic as the initial shared family. Verify Arabic and English glyph rendering and font delivery before choosing any second family. Keep mono for short codes and numeric identifiers. Start with 12 px supporting text, 14 px ordinary controls and body copy, 16 px section headings, and 20–24 px page headings. Verify Arabic line height and mixed-script truncation in both directions.

Use the existing 4 px spacing rhythm, 4–6 px radii, and subtle borders. Pilot 36 px regular controls and larger hit areas for touch or isolated icon actions. Keep compact density for scanning or desktop grids. Use space and hierarchy before cards and decoration. Limit shadows to temporary overlays. Honor reduced motion.

| Layout | Proposed behavior |
| --- | --- |
| Desktop | Navigation rail, start-aligned title, directional action slot, persistent filtered work area, scoped detail surface |
| Tablet | Preserve the work area when a rail would crowd the table. Let the tool strip wrap and use a clear horizontal scroll container for dense comparison. |
| Narrow | Compact menu, stacked controls, task-specific card or list views where comparison remains meaningful. Preserve column access for the timetable and important tables through contained scrolling. |
| RTL and mixed script | Use logical margins, padding, and borders. Mirror only directional icons. Use explicit text isolation for foreign names, usernames, references, and date ranges. |

Proposed reusable primitives are a form field wrapper with label/help/error IDs, a directory toolbar and table frame, contextual and bulk-action bars, a predictable dialog/drawer contract, and a standard status surface. Use proper button and link semantics, accessible names, visible focus, keyboard equivalents, focus restoration, and explicit loading/error announcements. Keep permission checks on the server.

The handoff acceptance criteria are keyboard completion of the task, no page-level overflow at agreed widths, a controlled visual density, clear error recovery, and preserved authorization. Validate with real school tasks and representative bilingual content before component adoption.
