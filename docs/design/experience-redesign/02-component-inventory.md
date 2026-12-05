# 02 — Component inventory

Paths below are relative to `apps/admin-web/src` unless specified.

| Area | Existing components and references | Verified architecture / reuse boundary |
| --- | --- | --- |
| Routes and navigation | `app/page.tsx`, `app/login/page.tsx`, `app/dashboard/page.tsx`, `app/super-admin/page.tsx`, `components/ui/AppShell.tsx` | Next App Router routes frame the portals. Most school modules live behind local tab state inside Dashboard. Dashboard owns school membership, module gates, global fetches, and cross-panel coordination. |
| Core controls | `Button`, `Input`, `Select`, `Badge`, `Surface`, `PageHeader` in `components/ui/index.tsx` | Small shared primitives with locally composed features. `Input` and `Select` wrap native controls. Labels, validation messages, and layout remain caller responsibilities. |
| Feedback | `ErrorBanner`, `LoadingState`, `EmptyState` in `components/ui/index.tsx`. `toast`, `ToastCard`, `ToastViewport` in `components/ui/Toast.tsx` | Shared conventions cover basic states. The layout mounts the toast viewport. Feature panels still own pending, recovery, success, and local validation logic. |
| Overlays | `Drawer`, `Modal`, `ConfirmDialog` in `components/ui/index.tsx` | Three visual wrappers. `Modal` has opt-in focus management. `Drawer` and `ConfirmDialog` have separate markup and interaction responsibilities. |
| Overview and academic structure | `OverviewPanel`, `AcademicStructurePanel`, `ClassroomDetailDrawer` in `components/features/overview` and `components/features/academic` | Overview links users into work. Academic structure composes year, grade, and classroom views with local dialogs. |
| Directories and records | Student table in `app/dashboard/page.tsx`; `AddStudentDrawer`, `StudentDetailDrawer`, `BulkImportStudentsPanel`; `StaffPanel`, `AddStaffDrawer`, `StaffDetailDrawer`; `ParentsPanel` | School directories combine native tables, custom toolbars, and drawers. Student search, filters, and pagination are server-driven. The import flow has its own validated preview and confirmation contract. |
| Student configuration | `CustomFieldsSettingsPanel`, `DynamicFieldsForm` in `components/features/settings` | The registry is organized by task. The same custom-field renderer supports enrollment, record editing and sample preview. Keep these semantics and their server-side field permissions during redesign. |
| Timetable | `TimetablePanel`, `TimetableModals` in `components/features/timetable` | Native HTML drag events compose with React payload state, local slot editors and server mutations. Timetable is a distinct grid workflow, not a generic directory table. |
| Communication | `GroupsPanel`, `CommunicationPanel` in `components/features/groups` and `components/features/modules` | List/detail and message interactions with module-specific selection, dialogs, events and recovery. `lib/socket.ts` manages the existing real-time client connection. |
| Service modules | `AttendancePanel`, `HomeworkPanel`, `FinancePanel`, `TransportPanel` in `components/features/modules` | Domain-specific forms, statuses, lists and actions. Attendance has batch entry, Finance has existing invoice workflows, and transport controls have their own domain states. |
| Client infrastructure | `lib/api.ts`, `lib/design-tokens.ts`, `lib/csv.ts`, `lib/student-import-limits.ts`, `lib/print.ts` | Session headers and authenticated requests, locale persistence, spreadsheet protections, and specialized export/print behavior. These boundaries should stay in their respective layers. |

## Verified duplication and gaps

- `dashboard/page.tsx`, `ParentsPanel`, `AttendancePanel`, and `FinancePanel` each render table structure and row styling. There is no shared table implementation in the exported UI primitives.
- `AddStudentDrawer` and `AddStaffDrawer` reuse the same wrapper but independently compose repeated form groups, validation and submission layouts. Keep domain-specific requirements separate from common form framing.
- Feature-specific raw buttons and selectors coexist with shared controls, especially in timetable cells, navigation, toggle strips and the Super Admin view. Some are appropriate interaction-specific elements. The duplicated sizing and focus behavior warrant a consistency pass.
- Feature state lives mostly in React component state and custom effects over `apiFetch`. The app does not need a global state migration to standardize row actions, form fields and status messages.

## Dependency fit

The installed manifest specifies Next 15, React 19, Tailwind 3, Lucide React, TypeScript, Socket.IO client, read-excel-file and the shared workspace package. It has no direct general-purpose grid or drag/drop package. Existing primitives, native controls, and React state are sufficient for a first directory pilot. Keep the Excel dependency dedicated to the import path and the socket client dedicated to live communication. See [interaction patterns](04-interaction-patterns.md) for library evaluation criteria.
