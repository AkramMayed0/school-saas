# Student workflows

Directory search, classroom, status, and custom filters are sent to the authorized server endpoint. Directory pages contain at most 25 students. Administrators can pick from eligible custom columns, with a maximum of six visible at once. The applied filter has its own reset. Export uses the same applied filter parameters and the existing audited server CSV endpoint.

Completeness presents an eligible record count, required student gaps, per-field coverage and missing counts. The missing action clears narrower directory criteria and applies the authorized field filter. Required and optional fields are labeled separately.

The import flow shows mapped keys, a validation sample, errors, and a choice between skip-invalid and all-or-nothing. Selecting a different mode invalidates the preview until the new mode receives its own server signature. Both confirmation modes use existing API validation and deduplication. Temporary credentials require an explicit reveal and are excluded from screenshots and error reports.
