# Phase 2 implementation plan

Preserve the existing student schema and store dynamic values in the student JSON document. Keep tenant and role checks on every API operation. Keep the shared field contracts in `packages/shared/src/dynamic-fields.ts`.

1. Validate the API environment and apply the same explicit origin policy to HTTP and Socket.IO.
2. Introduce stable choice IDs and retain an explicit tenant-scoped migration for legacy labels.
3. Extend the field registry and validation in `apps/api/src/core/custom-fields`.
4. Route student list, import, export and completeness operations through the registry and staff access scope.
5. Run migrations, security and regression tests, builds and a synthetic SQL benchmark. Record defects and release limits in this directory.

The phase covers students. Mobile custom-field screens, FILE uploads, additional entities and conditional or calculated fields remain outside this phase.
