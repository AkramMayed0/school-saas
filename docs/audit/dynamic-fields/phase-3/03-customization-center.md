# Student customization center

The student settings surface has five sections for custom fields, core fields, presets, form preview, and archive. The registry filters by localized label or key, field type, section, and visibility. Row actions retain the server's ordering and archive endpoints. Archived fields can be restored explicitly from their own section. Unsupported entities are absent from the interface.

Required and optional fields carry separate status text. Protected identity fields are described in the core policy view. Hiding a configurable field clears its required draft flag, and the API remains authoritative. The core policy explains how a newly required field affects future enrollment without filling historical records.

Preset previews use metadata from the existing role-restricted schema endpoint. They show field type, required status, visibility, export eligibility, and existing keys. Application requires confirmation and uses the existing duplicate handling.
