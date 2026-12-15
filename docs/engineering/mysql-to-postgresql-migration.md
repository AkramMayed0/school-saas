# MySQL to PostgreSQL Data Migration & Rollback Runbook

## 1. Pre-Migration Checks
1. **Take Backups (Mandatory):**
   - Source MySQL: `mysqldump --single-transaction --routines --triggers school_saas > mysql_backup_$(date +%F).sql`
   - Target PostgreSQL (if non-empty): `pg_dump -Fc "$TARGET_PG_URL" -f pg_pre_migration_$(date +%F).dump`
2. **Apply PostgreSQL Schema Migrations:**
   ```bash
   DATABASE_URL="$TARGET_PG_URL" pnpm --filter @school-saas/api exec prisma migrate deploy
   ```
3. **Dry-Run & Case-Insensitive Identifier Pre-Flight:**
   Run `apps/api/scripts/migrate-mysql-to-pg.mjs` in `--dry-run` mode to detect any case-insensitive duplicates (`User.username`, `School.code`, `School.slug`) in MySQL before writing to PostgreSQL:
   ```bash
   SOURCE_MYSQL_URL="mysql://..." TARGET_PG_URL="postgresql://..." node apps/api/scripts/migrate-mysql-to-pg.mjs --dry-run
   ```

## 2. Data Migration Execution
- Source MySQL is opened **read-only**; it is never modified or deleted during migration.
- Execute the migration in topological foreign-key order (`MIGRATION_TABLE_ORDER`):
  ```bash
  SOURCE_MYSQL_URL="mysql://..." TARGET_PG_URL="postgresql://..." node apps/api/scripts/migrate-mysql-to-pg.mjs
  ```

## 3. Integrity Verification
Verify that every migrated table matches row counts between source MySQL and target PostgreSQL:
```bash
SOURCE_MYSQL_URL="mysql://..." TARGET_PG_URL="postgresql://..." node apps/api/scripts/migrate-mysql-to-pg.mjs --verify-only
```
Confirm exit code `0` and zero mismatches before switching `DATABASE_URL` in production.

## 4. Rollback Procedure
Because source MySQL is never mutated during migration:
1. **Before cutover:** Restore PostgreSQL from `pg_pre_migration_*.dump` (`pg_restore --clean --if-exists -d "$TARGET_PG_URL" ...`) or re-point `DATABASE_URL` back to MySQL if application cutover has not occurred.
2. **After cutover:** Switch application `DATABASE_URL` back to the preserved MySQL instance (if no post-cutover PG writes need backporting) or restore the PostgreSQL snapshot taken prior to the failed step.
