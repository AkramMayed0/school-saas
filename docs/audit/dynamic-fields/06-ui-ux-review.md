# 06 — UI/UX Review (`Dynamic ERP Fields`)

**Scope:** `CustomFieldsSettingsPanel.tsx`, `DynamicFieldsForm.tsx`, `AddStudentDrawer.tsx`, `StudentDetailDrawer.tsx`, `dashboard/page.tsx`.  
**Consistency:** Matches the existing Academic ERP design system (`Surface`, `Input`, `Select`, `Button`, `Badge`, Tailwind tokens), with clear RTL/LTR support.

---

## Findings

### `DF-UX-01` — No Edit Modal/Drawer for Existing Custom Fields
- **Severity / Priority:** Medium / P1
- **Description:** `CustomFieldsSettingsPanel.tsx:435-490` supports creating, reordering, and archiving custom fields, **but has no UI button or modal to edit** an existing field's label, options, `isRequired`, `showInTable`, `visibility`, or `section`, even though `PATCH /api/custom-fields/:id` already exists in the backend.
- **Evidence:** `apps/admin-web/src/components/features/settings/CustomFieldsSettingsPanel.tsx:435-490` (action buttons only include `ArrowUp`, `ArrowDown`, `Archive`).
- **Affected Entities & Modules:** `CustomFieldsSettingsPanel`.
- **Business & Security Impact:** To fix a typo or change visibility/options, an admin must archive the field and recreate a new one (generating a new `key` and orphaning old data).
- **Recommended Solution:** Add an Edit button (`Pencil`) per field row opening an inline editor or `Modal` wired to `PATCH /api/custom-fields/:id` (locking `fieldType`).
- **Acceptance Criteria:** Admin can edit label, options, section, visibility, required, and `showInTable` without archiving.
- **Verification Status:** VERIFIED.

### `DF-UX-02` — No Live Form Preview & No Preset Field Preview
- **Severity / Priority:** Medium / P2
- **Description:** Admins cannot preview how the student registration form will look while configuring fields/overrides, nor inspect which exact fields a preset (`identity_admission`, `medical_emergency`, `services_uniform`) will add before clicking `+ إضافة القالب`.
- **Evidence:** `apps/admin-web/src/components/features/settings/CustomFieldsSettingsPanel.tsx:335-367`.
- **Affected Entities & Modules:** `CustomFieldsSettingsPanel`.
- **Business & Security Impact:** Admins may accidentally add duplicate/unwanted fields or misorder sections.
- **Recommended Solution:** Add a collapsible "Live Form Preview" panel using `DynamicFieldsForm` in read-only/preview mode, and show preset field lists before confirming.
- **Acceptance Criteria:** Admin sees live form layout and preset contents prior to applying.
- **Verification Status:** VERIFIED.

### `DF-UX-03` — `StudentDetailDrawer` Ignores `fieldOverrides` and Hides Custom Fields in `overview` Tab
- **Severity / Priority:** Medium / P1
- **Description:**
  1. `StudentDetailDrawer.tsx:685-745` always renders `birthDate`, `district`, `address`, `guardianPhone`, `studentPhone` even if the school hid them via `SchoolFieldOverride` (whereas `AddStudentDrawer.tsx` hides them).
  2. `StudentDetailDrawer` only shows `customFields` inside the `profile` edit tab, not in the `overview` summary tab.
- **Evidence:** `apps/admin-web/src/components/features/students/StudentDetailDrawer.tsx:685-745`; `AddStudentDrawer.tsx:36-47`.
- **Affected Entities & Modules:** `StudentDetailDrawer`.
- **Business & Security Impact:** Inconsistent UX between enrolling and editing a student; staff must switch to `profile` tab just to read a student's blood type or emergency phone.
- **Recommended Solution:** Pass `fieldOverrides` to `StudentDetailDrawer` and render a read-only `customFields` summary card in the `overview` tab.
- **Acceptance Criteria:** Hidden core fields remain hidden in Edit mode; `overview` tab displays non-empty custom fields.
- **Verification Status:** VERIFIED.

### `DF-UX-04` — Scalability, Separation & Accessibility Improvements in Settings Panel
- **Severity / Priority:** Low / P2
- **Description:**
  1. `CustomFieldsSettingsPanel.tsx` stacks 4 sections vertically (Presets, Add Form, Active/Archived List, Core Overrides); with 20+ fields, scrolling becomes long.
  2. `showInExport` has no toggle in the Create form (`CustomFieldsSettingsPanel.tsx:369-433`).
  3. Ordering uses Up/Down buttons rather than drag-and-drop (accessible via keyboard, though drag-and-drop or explicit section grouping would help at 20+ fields).
  4. Native `<input type="checkbox">` elements lack `aria-label` or `id` associations in some rows (`CustomFieldsSettingsPanel.tsx:522-540`).
- **Evidence:** `apps/admin-web/src/components/features/settings/CustomFieldsSettingsPanel.tsx:369-545`.
- **Affected Entities & Modules:** `CustomFieldsSettingsPanel`.
- **Recommended Solution:** Group active fields by `section`, add `showInExport` toggle, add search/filter in Settings when >10 fields, and add accessible `id`/`htmlFor` labels.
- **Acceptance Criteria:** Settings panel remains navigable with 30+ fields and passes keyboard/screen-reader label checks.
- **Verification Status:** VERIFIED.
