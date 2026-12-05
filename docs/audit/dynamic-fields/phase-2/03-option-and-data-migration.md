# Option and data migration

`apps/api/prisma/migrations/0004_phase2_student_dynamic_fields/migration.sql` adds definition validation rules and help text. It does not rewrite student JSON. All four migrations applied in a fresh isolated synthetic database and Prisma detected no schema drift.

The tenant-scoped `POST /api/custom-fields/migrate-options` operation converts supported legacy definitions and then replaces uniquely matched labels with stable IDs in student records. Existing IDs are retained. Ambiguous, unmatched and invalid values remain available for administrator reconciliation. The response reports the affected student and field and the audit log stores counts. The settings UI displays counts without printing raw student values. Compare-and-update guards report conflicting definition and student writes for retry. Student migration increments the existing optimistic version.

The API regression fixture exercises legacy SELECT conversion together with rename, archive and restore. A full-volume migration with representative historical exceptions and concurrent edits remains outstanding. No existing database or real student values were used for migration verification.
