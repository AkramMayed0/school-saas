# 08 — UI/UX and Product Experience Audit

Evaluated via **both** full source-code inspection and live read-only browser testing on `http://localhost:3000` (desktop `1280×800` and narrow `862×698`) and `http://localhost:8081` (Expo Web).

---

## 1. Admin & Staff Web Portal (`@school-saas/admin-web`)

### Strengths
- Clean, calm academic design system (`#F7F7F3` background, `#204D3B` forest green accent, crisp `1px` borders), coherent component library (`Surface`, `Badge`, `Drawer`, `Modal`, `ConfirmDialog`, `Toast`).
- Thoughtful productivity features: bulk daily attendance roll call with live counters, drag-and-drop timetable builder with teacher conflict preview, student detail drawer with printable report card (`print.ts`), printable payment receipts, and Excel-compatible UTF-8 BOM CSV export.
- Bilingual `AR` (RTL) / `EN` (LTR) toggle persisted cleanly.

### Findings

#### UX-WEB-01 — Severe Narrow-Viewport (`862×698`) Layout Squeezing & Double Scrollbars
- **Finding ID:** `UX-WEB-01` | **Module:** `admin-web` (`AppShell`, `TimetablePanel`, `GroupsPanel`, `FinancePanel`) | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed — Live Browser)`
- **Current Behavior:** Observed live at `862×698`:
  - Sidebar width (`w-60`) remains permanently visible at `md` (`>=768px`), triggering internal sidebar scrolling (pushing `الإعدادات` below the fold) alongside main-page vertical scrolling (**two simultaneous scrollbars**).
  - Sidebar footer truncates role/username (`مدير ال...`).
  - `TimetablePanel` squeezes all 7 period columns so tightly that period time ranges clip and subject/teacher cells truncate to ~2 characters.
  - `GroupsPanel` narrow sidebar truncates channel names (`نادي العلوم والإب...`) and wraps the `قناة فصل` badge onto 2 lines.
- **Expected Behavior:** Collapse sidebar cleanly or give Timetable horizontal scroll (`min-w-[820px]`), keep action bars compact, and avoid nested vertical scrollbars on tablet widths (`768px–1024px`).
- **Evidence:** Live browser inspection at `862×698` vs `1280×800`; `apps/admin-web/src/components/ui/AppShell.tsx#L164-L195`; `apps/admin-web/src/components/features/timetable/TimetablePanel.tsx`.
- **Business Impact:** Teachers and admins on tablets or 13" split-screen windows cannot read timetable periods or easily reach Settings.
- **Recommended Solution:** Switch persistent sidebar breakpoint from `md:` to `lg:` (`1024px`), add `min-w-[780px]` inside `overflow-x-auto` for the timetable matrix, and prevent badge line wrapping (`whitespace-nowrap`).
- **Complexity:** Low | **Dependencies:** None.

#### UX-WEB-02 — Impossible First-Time Academic Year Creation on New Schools
- **Finding ID:** `UX-WEB-02` | **Module:** `AcademicStructurePanel` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed)`
- **Current Behavior:** When a Super Admin creates a brand-new school, zero `AcademicYear`s exist. In `AcademicStructurePanel.tsx:264-292`, both `Add Classroom` and `Year Rollover` buttons are **disabled** when `academicYears.length === 0`, and **there is no "Add Academic Year" button or modal** in the UI (even though `POST /school-admin/academic-years` and `/activate` exist on the backend!).
- **Expected Behavior:** Provide an "Add Academic Year" button + "Set Current Year" control directly in `AcademicStructurePanel`.
- **Evidence:** `apps/admin-web/src/components/features/academic/AcademicStructurePanel.tsx#L263-L292`; `apps/api/src/core/school-admin/school-admin.controller.ts#L72-L86`.
- **Business Impact:** Any newly provisioned tenant school is deadlocked and cannot create classrooms or enroll students into classes from the UI.
- **Recommended Solution:** Add a "New Academic Year" modal calling `POST /school-admin/academic-years` and an "Activate" toggle on year filter pills.
- **Complexity:** Low | **Dependencies:** None.

#### UX-WEB-03 — RTL Negative Currency Formatting & Non-Localized Dates
- **Finding ID:** `UX-WEB-03` | **Module:** `FinancePanel`, `AttendancePanel` | **Priority:** `P2` | **Classification:** `Improvement` | **Confidence:** `High (Confirmed — Live Browser)`
- **Current Behavior:** In `FinancePanel.tsx:510`, remaining balances render `-{rem.toLocaleString()}` inside an RTL container, which Chrome renders as `350-` and `1,000-` due to bidirectional text rules. Also, native `<input type="date">` in `AttendancePanel` renders `MM/DD/YYYY` in English-locale browsers even in Arabic mode.
- **Expected Behavior:** Wrap numeric balances with `dir="ltr"` (or display explicit label `"متبقي: 350"` instead of a bare minus sign).
- **Evidence:** Live browser observation on `localhost:3000` Finance & Attendance tabs; `apps/admin-web/src/components/features/modules/FinancePanel.tsx#L510`.
- **Business Impact:** Trailing minus signs look unpolished and can be misread in financial tables.
- **Recommended Solution:** Use explicit `"متبقي"` / `"Remaining"` text or `dir="ltr"` `inline-block` spans on signed numbers.
- **Complexity:** Low | **Dependencies:** None.

#### UX-WEB-04 — Destructive Deletions Without Confirmation & Silent Permission Mismatches
- **Finding ID:** `UX-WEB-04` | **Module:** `FinancePanel`, `HomeworkPanel`, `TransportPanel`, `TimetablePanel`, `dashboard/page.tsx` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:**
  - `FinancePanel` (`removeInvoice`), `HomeworkPanel` (`removeHomework`, `removeGrade`), and `TransportPanel` (`removeBus`) execute `DELETE` **immediately on single icon click** without `ConfirmDialog`.
  - `TimetablePanel` shows Create/Edit/Delete buttons even to `TEACHER` / `SUPERVISOR` users who receive `403` from the API.
  - `dashboard/page.tsx:934` renders the `regenerate-code` button for `TEACHER` / `SUPERVISOR` without a `try/catch` or role guard (`canManageSchool`), causing an unhandled promise rejection on click.
  - `AppShell.tsx:182-192` omits the Smart Alerts bell button from the mobile top header, hiding alerts when the sidebar is closed on phones.
- **Expected Behavior:** Require `ConfirmDialog` before all destructive deletes, hide write controls when the user's role lacks permission (`canManageSchool`), and include the alert indicator in the mobile top bar.
- **Evidence:** `apps/admin-web/src/components/features/modules/FinancePanel.tsx#L547-L554`, `HomeworkPanel.tsx#L641-L648, L795-L802`, `TransportPanel.tsx#L406-L413`, `dashboard/page.tsx#L934-L945`, `AppShell.tsx#L182-L192`.
- **Business Impact:** One accidental click permanently wipes an invoice with all payment history or deletes an entire classroom's homework submissions.
- **Recommended Solution:** Reuse existing `ConfirmDialog` across all delete actions and gate admin-only buttons with `canManageSchool`.
- **Complexity:** Low | **Dependencies:** None.

---

## 2. User Mobile & Expo Web App (`@school-saas/app`)

### Strengths
- Genuine consumer-grade chat UX: Telegram-style bubbles, smooth animated `Drawer`, swipe-to-reply (`SwipeToReply.tsx`), blurred context action sheet (`MessageActionSheet.tsx`), pinned post jump banner, and clean parent multi-child switcher.
- Tested live at `localhost:8081`: `0` console errors, responsive mobile shell framing on desktop web.

### Findings

#### UX-MOB-01 — No Session Persistence, No Password Change, & Silent Error Swallowing
- **Finding ID:** `UX-MOB-01` | **Module:** `@school-saas/app` (`App.tsx`) | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed)`
- **Current Behavior:**
  - Authentication token is held only in `useState` (`App.tsx:56`) — refreshing Expo Web or restarting the mobile app forces re-login every time.
  - `mustChangePassword` is ignored, and there is no Change Password screen anywhere in `apps/app`.
  - All 9 initial/background `appFetch` calls in `App.tsx:184-260` swallow errors with `.catch(() => {})`, so expired sessions (`401`) or server outages fail silently.
- **Expected Behavior:** Persist JWT safely (`expo-secure-store` on iOS/Android, session/storage on web), handle `401` by returning to login with a message, prompt `mustChangePassword` users on first login, and show offline/error banners cleanly.
- **Evidence:** `apps/app/App.tsx#L56-L58, L184-L260`.
- **Business Impact:** Daily parent/student friction is unacceptably high if every app restart requires retyping credentials, and offline users see stale/empty screens with no feedback.
- **Recommended Solution:** Add `expo-secure-store` token persistence + `/auth/me` hydration on startup + Change Password modal + centralized 401/network error state.
- **Complexity:** Medium | **Dependencies:** None.

#### UX-MOB-02 — Unread Notifications Can Never Be Marked Read & Web Accessibility Gaps
- **Finding ID:** `UX-MOB-02` | **Module:** `NotificationsScreen`, `AcademicScreen`, `apps/app` | **Priority:** `P1` | **Classification:** `Essential` | **Confidence:** `High (Confirmed — Source + Live Browser)`
- **Current Behavior:**
  - `NotificationsScreen.tsx` renders notification cards as plain `<View>`s — tapping a notification does not call `PATCH /communication/notifications/:id/read` or navigate to the referenced chat/attendance screen, so the red unread badge in `App.tsx:316` never clears!
  - Live check at `localhost:8081` observed `<html lang="en">` with no `dir="rtl"` on document root, pressable `<div>`s without `<button>` semantics, and in `الأكاديمي → الجدول` at `862×698` the 7th period card sits flush behind/against the fixed bottom tab bar until scrolled.
  - `StudentSummaryScreen.tsx` renders an empty `الرسوم والفواتير: لا توجد فواتير.` section for students even when invoices exist for their parent, and omits `dueDate` / `OVERDUE` badges for parents.
- **Expected Behavior:** Tap-to-mark-read + "Mark all read" on notifications, proper bottom `paddingBottom` clearance in `ScrollView`, role-appropriate student summary cards, and semantic accessibility roles.
- **Evidence:** `apps/app/src/screens/NotificationsScreen.tsx#L12-L35`; `apps/app/src/screens/StudentSummaryScreen.tsx#L178-L208`; live browser audit of `http://localhost:8081`.
- **Business Impact:** Permanent stuck notification badges reduce trust in alerts, and screen-reader/keyboard navigation fails on web.
- **Recommended Solution:** Make notification cards `TouchableOpacity` calling `PATCH /communication/notifications/:id/read` + route switching, add `paddingBottom: 24` to `ScrollView` content, and hide Finance section when `!roles.includes('PARENT')`.
- **Complexity:** Low | **Dependencies:** None.

#### UX-MOB-03 — Live Production Risk: Hardcoded Demo Credentials on Both Login Screens
- **Finding ID:** `UX-MOB-03` | **Module:** `admin-web/login`, `app/LoginScreen` | **Priority:** `P0` | **Classification:** `Critical` | **Confidence:** `High (Confirmed — Source + Live Browser)`
- **Current Behavior:** Both `apps/admin-web/src/app/login/page.tsx:146-217` and `apps/app/src/screens/LoginScreen.tsx:155-193` unconditionally render 1-click quick-fill buttons containing hardcoded usernames and passwords (`superadmin`/`admin123456`, `noor_admin`/`noor123456`, etc.). Moreover, `noor_vp` (web) and `abu_ahmed` (mobile) don't even match `seed.ts`.
- **Expected Behavior:** Quick-fill demo credentials must be strictly gated behind an explicit non-production flag (e.g., `process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === 'true'`) and never ship in production builds.
- **Evidence:** `apps/admin-web/src/app/login/page.tsx#L146-L217`; `apps/app/src/screens/LoginScreen.tsx#L155-L193`.
- **Business Impact:** Severe credential exposure and immediate unauthorized login risk if deployed with seeded or similarly named accounts.
- **Recommended Solution:** Gate demo login helpers behind an explicit env flag (`false` by default).
- **Complexity:** Low | **Dependencies:** None.
