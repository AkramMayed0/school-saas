# Design and implementation plan

Use the school's existing green, type scale and border tokens. Treat customization as a registry that administrators scan before entering an editor. Use five task-based views and one field builder for create and edit. Keep meaningful status and lifecycle controls on the registry rows, and move field-specific detail into labeled sections.

1. Build the student customization views, search and type, section and privacy filtering around the current schema endpoints.
2. Use shared form rendering for an isolated, bilingual preview. Keep Core Field visibility consistent with required settings.
3. Expose the existing signed import modes with preview invalidation whenever the inputs or policy change.
4. Give the directory a clear applied-filter state, server pagination and a bounded choice of readable columns.
5. Verify the existing authorization boundaries, regression suite and synthetic desktop, tablet and narrow layouts.

The plan preserves the approved student storage, permissions, and school ERP shell.
