# 03 — UI and UX inconsistencies

## Verified findings

| Priority | Finding | Evidence | Design consequence |
| --- | --- | --- | --- |
| High | Overlay keyboard behavior varies by component. | `components/ui/index.tsx` lines 175–340. Only `Modal` with `manageFocus` implements dialog semantics, Escape, containment and focus restoration. The enrollment `Drawer` had no dialog role and stayed open after Escape in Edge. | The same visual pattern signals different behavior. |
| High | The student row detail action has a pointer-only entry point. | `app/dashboard/page.tsx` student table uses an `onClick` on its row. In Edge the sampled row had `tabIndex=-1` and the first cell had no focusable link or button. Invite actions are separate controls. | Keyboard users cannot open details through the primary row action. |
| High | Timetable has a dense grid with visual drag targets. | `components/features/timetable/TimetablePanel.tsx` lines 442–610. The layout is a CSS grid with a 740 px minimum. It uses native drag handlers, no keyboard sorting contract, and distinct create/edit controls. | The full timetable requires horizontal scrolling on narrow screens and drag shortcuts need an equivalent operation. |
| Medium | Small labels, compact targets and icon actions vary. | `components/ui/index.tsx` defines 28 px small and 36 px regular buttons. Timetable periods include 9–11 px labels. Settings and tables add small icon actions, some using only `title`. | Dense layouts work for trained staff, but the smallest controls need explicit accessible names and more comfortable spacing on touch. |
| Medium | Navigation and module headers use different conventions. | `components/ui/AppShell.tsx` uses button-based tab navigation with selection expressed in styling. `CustomFieldsSettingsPanel` adds `aria-current` to its section navigation. `app/dashboard/page.tsx` uses in-memory module tabs, while Login and Super Admin are routes. | Selected state, deep links, restoration and browser Back behave differently across the portal. |
| Medium | State announcements and recovery vary. | `ErrorBanner` has `role="alert"`; toast cards use `role="status"`. `LoadingState` has a spinner and text. Directory loading exposes a status, while several panels use local loading messages or spinner markup. `EmptyState` accepts title and description only. | Standardize the experience while retaining local retry and empty-state actions. |
| Medium | Form labels and directionality are uneven. | `DynamicFieldsForm` connects labels and help text by IDs. `AddStudentDrawer` and `AddStaffDrawer` include independently assembled labels. The shell uses logical positioning, and some visible icon-control names default to English. Page-level locale is restored on mount. | Test labels with accessible-name queries and handle mixed Arabic, Latin usernames, codes and dates explicitly. |
| Medium | Table layout and viewport allocation are feature-specific. | Native tables in Dashboard, Parents, Attendance and Finance have separate toolbars and overflow wrappers. The same 1,152 px main maximum applies to dense and narrow tasks. | A shared table frame and width policy can preserve domain columns while improving scan rhythm. |

## Recommendations

Resolve keyboard entry, dialog semantics, and focus return before replacing visuals. Treat the student's name as a semantic action and keep invite or export controls separately named and authorized. Use a consistent placement for filter, result count, pagination and contextual bulk actions. Keep tables horizontally scrollable when comparison matters, and offer narrow representations only where the workflow retains its meaning.

Use separate states for loading, first-use emptiness, no filter matches, resource failure, and save success. An error should leave a viable next action. A success message should accompany durable visible state when feasible.

## Evidence limits

This was a read-only audit using synthetic data. It did not submit changes, commit a drag operation, or exercise production data, real touch hardware, assistive technology combinations, inaccessible feature gates, or every error path. Source findings across the inventory and browser observations below have distinct evidence.

## Browser observations at 100% zoom

Microsoft Edge through Playwright, fresh desktop context, device scale factor 1 and visual viewport scale 1. Tested 1,440, 900 and 390 CSS px at 960 px height with a synthetic administrator. Both directions fit the viewport at page level in the samples. Measurements are fixture-dependent. The configured IBM Plex Sans Arabic font passed the browser font check for the sampled Arabic text.

| Surface | Width | RTL content / scroll container | LTR content / scroll container |
| --- | ---: | ---: | ---: |
| Student directory | 1,440 px | 1,102 / 1,102 px | 1,102 / 1,102 px |
| Student directory | 900 px | 797 / 610 px | 856 / 610 px |
| Student directory | 390 px | 797 / 356 px | 856 / 356 px |
| Timetable | 1,440 px | 1,102 / 1,102 px | 1,102 / 1,102 px |
| Timetable | 390 px | 740 / 356 px | 740 / 356 px |

At 900 px the rail leaves 660 px for the main frame before padding; below the breakpoint, the mobile menu frees the frame width. English table contents took more horizontal space in this fixture. This supports contained horizontal scrolling and a deliberate wide work-area variant. It does not establish that every permitted column combination fits.

- [Arabic overview, desktop](screenshots/overview-1440-ar.png) and [English overview, desktop](screenshots/overview-1440-en.png)
- [Arabic directory, desktop](screenshots/students-1440-ar.png), [English directory, tablet](screenshots/students-900-en.png), [Arabic directory, narrow](screenshots/students-390-ar.png), and [English directory, narrow](screenshots/students-390-en.png)
- [Arabic enrollment drawer, desktop](screenshots/enrollment-drawer-1440-ar.png)
- [English timetable, desktop](screenshots/timetable-1440-en.png) and [Arabic timetable, narrow](screenshots/timetable-390-ar.png)
- [Arabic customization, desktop](screenshots/customization-1440-ar.png)

## Additional verified browser checks

- The staff, parents, groups and communication navigation buttons opened visible main content in the synthetic administrator session. These were navigation smoke checks.
- An unmatched directory search displayed the no-results state. The sampled view offered no dedicated inline clear action for the search. A browser-intercepted synthetic 503 displayed the API error in an alert, and the sampled directory offered no dedicated retry button.
- The custom-field builder closed on Escape and restored focus to its opener. This is the existing positive reference for aligning overlay behavior.
- The narrow Arabic directory uses a legacy CSV-only label even though `BulkImportStudentsPanel` accepts CSV and XLSX. The filter and action stack also fills much of the initial viewport before records appear. See the [narrow directory screenshot](screenshots/students-390-ar.png).
