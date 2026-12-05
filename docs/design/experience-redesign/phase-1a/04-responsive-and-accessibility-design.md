# 04 — Responsive and accessibility design

## Responsive proposal

| Viewport at 100% | Treatment |
| --- | --- |
| Desktop, 1,440 CSS px | Keep the school navigation context and allow the Directory work area to use the available width. Align names to logical start and actions to logical end. C allocates a follow-up rail only when space remains for a useful table. |
| Tablet, 900 CSS px | The standalone prototype removes the illustrative rail and wraps the toolbar and C worksets. A production slice may use the existing shell collapse behavior or a Directory-only width option. Keep constrained horizontal table scroll when needed, with keyboard access and a visible scroll affordance. |
| Narrow, 390 CSS px | Keep enrollment and key controls visible. Stack other filters, place codes, classroom and status below the name, and lead into the detail action for secondary fields. The narrow prototype hides secondary columns and keeps the row action available. |
| Bilingual text | Set both `lang` and `dir`. Use logical spacing and direction-specific navigation labels. Isolate Latin academic IDs using `bdi dir="ltr"` and mixed names using `bdi`. Keep pagination fractions in logical order, avoid Arabic letter spacing, and retain room labels as separate meaningful fields. |

[Balanced Arabic narrow view](mockups/b-narrow-ar.png) · [Balanced English narrow view](mockups/b-narrow-en.png)

## Accessibility acceptance for Phase 1B

- Reach the search, each filter, column controls, student-name actions, row actions, selection and pagination with Tab and Shift+Tab. Visible focus must survive both directions and zoom. Focus returns to its trigger on close, or to the results if the trigger disappeared.
- Provide scoped table headers and distinct names for row and select-page checkboxes. Mixed selection must be announced. Enter and Space activate button controls. Use text alongside status color and avoid hover-only actions.
- Announce result counts and loading politely, and read errors with retry placement. Validate focus behavior after changing filters and pages, refreshing data, or closing the existing student drawer. Preserve a usable narrow view when names wrap.
- Review screen-reader semantics, target sizes, contrast including focus boundaries and disabled styling, real touch behavior and browser zoom/reflow beyond 100%. The Edge prototype checks are representative, not a production accessibility certification.

## IBM Plex Sans Arabic self-hosting

The current app imports the font from Google Fonts in `apps/admin-web/src/app/globals.css`. The offline mockups use the official Regular, Medium and SemiBold TTF files locally with the accompanying OFL. Together the three files total 722,640 bytes before transfer compression, making them useful for verifying visual feasibility but heavier than a production font budget would usually justify. Only the faces used by a view need to load. [Font upstream and license](https://github.com/google/fonts/tree/main/ofl/ibmplexsansarabic)

For approval after this phase, compare version-pinned, license-compliant WOFF2 assets via existing Next.js `next/font/local` and same-origin `@font-face` with current delivery. Prefer local assets if they meet typography and payload budgets because there is no third-party runtime or build-time font transfer. Preload only the critical face, use a measured fallback and `font-display: swap`, and check Arabic joining, numerals, Latin identifiers, line wrapping, font licensing notices, cold-cache delivery and layout shift. Next's Google font option self-hosts at runtime but still fetches during build. An app-wide font loader change would require separate approval outside the Directory slice. [Next.js Font Module](https://nextjs.org/docs/app/api-reference/components/font)

## Verified prototype behavior

Microsoft Edge rendered all six desktop captures at 1,440 × 900 CSS pixels with device scale factor 1 and visual viewport scale 1. The same eight academic IDs appeared in the same order in every capture. All three layouts in both directions were also checked at 900 and 390 CSS px with no page-level horizontal overflow at those widths. Locally bundled IBM Plex Sans Arabic loaded in an offline browser context.

The mock interaction checks covered grade filtering and chips, clear filters, visible-page selection and reset on page change, keyboard opening and Escape for the record handoff, column toggling, C's illustrative workset, and error retry. This verifies static prototype behavior only. Production authorization, real API behavior and full assistive-technology testing remain gated until implementation approval.

## D prototype verification

Microsoft Edge verified the four D desktop captures at 1,440 × 900 CSS px, 100% browser zoom, scale 1 and device pixel ratio 1. D uses the same first-page IDs in the same order as A. Ordinary cells computed to 14 px. Keyboard activation switched density and opened follow-up, while the table retained its width. The checks also covered quick view results, the extra filter, column visibility and ID placement, sticky headers during desktop scrolling, and no page-level horizontal overflow at 900 and 390 px in both directions.
