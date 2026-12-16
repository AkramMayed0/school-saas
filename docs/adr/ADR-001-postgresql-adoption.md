# ADR-001: Adoption of PostgreSQL 16 as Canonical Database

- **Status:** Accepted
- **Date:** 2026-12-15
- **Supersedes:** MySQL 8.0 baseline in `apps/api/prisma/schema.prisma` (PR #66)

## Context
`school-saas` originally targeted MySQL 8.0 (`utf8mb4_unicode_ci`). During R0 hardening and production-readiness review, the team formally adopted **PostgreSQL 16** as the canonical relational database for:
- Stronger transactional DDL/DML semantics and `SAVEPOINT` support under concurrency.
- Richer indexing (`LOWER(...)` functional unique indexes, GIN/JSONB indexing for dynamic fields).
- Native `FOR UPDATE` row-locking semantics and alignment with cloud-managed PostgreSQL targets.

## Decision
1. **Primary Database Engine:** PostgreSQL 16 (`provider = "postgresql"` in `apps/api/prisma/schema.prisma`).
2. **Case-Insensitive Identifiers:** Because PostgreSQL `TEXT` comparisons are case-sensitive (unlike MySQL `utf8mb4_unicode_ci`), case-insensitive uniqueness is enforced at the database level via `BEFORE INSERT OR UPDATE` triggers (`trg_user_username_ci`, `trg_school_identifiers_ci`) in migration `0015_pg_ci_unique_and_arabic_search` (preserving Prisma `migrate diff` parity) alongside case-insensitive lookups in application services.
3. **Arabic Search Normalization:** Because PostgreSQL `ILIKE` does not fold Arabic hamza forms (`أ/إ/آ/ٱ` → `ا`), `ى` → `ي`, `ة` → `ه`, or strip diacritics (tashkeel), migration `0015` defines an immutable `normalize_arabic(text)` SQL function used by student search queries (`school-admin` and `ministry`), paired with `normalizeArabicText()` in `apps/api/src/core/common/arabic-search.util.ts`.
4. **Concurrency & Transaction Error Handling:** PostgreSQL aborts the current transaction block (`25P02`) after any failed statement (such as `P2002` unique constraint violation). Concurrent write paths (`applyPreset`, `createDefinition`, `initialize-defaults`, school config updates) must serialize on row locks (`SELECT ... FOR UPDATE`) and/or use explicit `SAVEPOINT`s before catching `P2002`.

## Consequences
- **Local Developer Environments:** Developers must run PostgreSQL 16 on port `5432` (configured via `apps/api/.env` using `postgresql://postgres:postgres@localhost:5432/school_saas?schema=public`). `start-all.sh` and `start-all.bat` check port `5432`.
- **CI Pipeline:** `.github/workflows/ci.yml` provisions `postgres:16-alpine` for `prisma migrate deploy`, `prisma migrate diff --exit-code`, and the full API E2E suite.
- **Data Migration:** Existing MySQL deployments must follow [docs/engineering/mysql-to-postgresql-migration.md](../engineering/mysql-to-postgresql-migration.md) using `apps/api/scripts/migrate-mysql-to-pg.mjs` with pre-flight collision checks, row-count verification, and pre-cutover backups.
