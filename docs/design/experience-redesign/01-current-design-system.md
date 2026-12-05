# 01 — Current design system

## Verified from source

Admin Web presents an Arabic-first school workspace with dark green primary actions, an off-white canvas, white work surfaces, and restrained brass accents. The same color values live in three places. Tailwind utilities use `apps/admin-web/tailwind.config.ts`, global CSS uses `apps/admin-web/src/app/globals.css`, and `TOKENS` repeats them in `apps/admin-web/src/lib/design-tokens.ts`. The source search found the declaration of `TOKENS` and no direct consumer in Admin Web. A token change currently requires a coordinated audit across these definitions.

| Role | Current value | Observed application |
| --- | --- | --- |
| Primary and hover | `#204D3B`, `#163B2D` | Primary actions, selected navigation text, global focus outline |
| Accent | `#B49A65` | Accent badges and selected supporting treatments |
| Canvas and surface | `#F7F7F3`, `#FFFFFF` | Workspace background and bordered panels |
| Body and muted ink | `#222824`, `#687169` | Text, helper copy, labels and secondary controls |
| Border and selection | `#E0E3DD`, `#E9F0EA` | Dividers, surfaces, selected controls and rows |

| System layer | Source evidence |
| --- | --- |
| Typography | Global CSS imports IBM Plex Sans Arabic from Google Fonts in 400–700 weights. The configured sans stack puts it before Geist Sans, Geist and the platform stack. The mono stack names Geist Mono and system fallbacks. The layout does not import Geist through Next font APIs. The Arabic and English views use the same configured stack. Actual font delivery depends on the browser and network. |
| Type scale | Shared controls use 12–13 px labels, `PageHeader` uses an 18 px title and 12 px supporting text, and sidebar group labels use 11 px. Feature screens frequently declare arbitrary 10–14 px sizes, so the scale is convention-based. Mono is used for identifiers, times, and some control chrome. |
| Spacing | The exported scale names 4, 8, 16 and 24 px. Views mostly use Tailwind steps plus fractional utilities such as `gap-2.5`. Standard inputs and buttons are 36 px high, and small buttons are 28 px. |
| Borders and radii | Shared controls generally use 4 px radii. `Surface` uses a 6 px radius with a subtle border. Dialogs vary through local wrappers and radius utilities. |
| Elevation and motion | Most work surfaces use borders. Overlay scrims, a shadow on toast cards, and hover transitions are the main depth and motion patterns. Tailwind extends transition duration to 150 ms. Feedback and intro animations are mostly local decisions. |
| Direction | `app/layout.tsx` starts with Arabic and RTL. Login, Dashboard and Super Admin apply saved language and direction from `school_saas_locale` after mounting. Components often use logical `start`, `end`, `ps` and `border-s`. |

`AppShell` in `components/ui/AppShell.tsx` defines a 240 px sticky desktop rail from Tailwind's `md` breakpoint, a compact top bar and off-canvas menu below that breakpoint, and a centered `max-w-6xl` main area. That cap provides readable forms and also caps the space available to dense tables. `PageHeader` accepts title, subtitle, and an actions slot, while modules with complex tools assemble additional action rows locally.

Calculated from the source color values, white on primary green reaches approximately 9.61:1, main ink on white 15.03:1, muted ink on white 5.05:1, and muted ink on the warm canvas 4.71:1. Those samples cover plain, fully opaque text. Opacity variants, disabled controls, placeholder text, and icon-only states need individual checks.

## Scope

The audit covers the Admin Web app routes, shared UI primitives, feature panels, and client helpers. Source findings are separated from browser observations and proposals. Browser evidence uses synthetic data and excludes credentials. See [UI inconsistencies](03-ui-ux-inconsistencies.md) for the viewport results and [the proposed system](05-proposed-design-system.md) for recommendations.
