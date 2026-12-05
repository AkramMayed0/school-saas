# Student feature completion

The registry, lifecycle, option validation and field authorization are implemented in `apps/api/src/core/custom-fields/custom-fields.service.ts`. Active field definitions support Arabic and optional English labels, immutable keys, placeholders, help text, section and ordering, required settings, table/export visibility and archive/restore. Definition edits guard against incompatible type changes when student values exist. Choice IDs survive label changes and archived selections remain readable on historical records.

New students and imports must satisfy required definitions. Existing records are not backfilled. An unrelated core update can leave a record incomplete. A submitted custom-field update must satisfy the current required definition set.

The dashboard and settings components in `apps/admin-web/src` render authorized table fields and translated option labels. The completeness report shows eligible students, missing required fields and per-field coverage. Its missing-value action applies the same server-side custom filter used by the student list. Zero, false and an explicitly empty optional selection count as provided. A required multiselect needs a selection.

The API uses parameterized JSON paths and existing classroom and role gates. Student updates use row locking and a version check for custom JSON writes.
