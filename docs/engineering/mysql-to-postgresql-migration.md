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
- Source MySQL is opened **read-only** under a **Consistent Snapshot** (`SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ` + `START TRANSACTION WITH CONSISTENT SNAPSHOT`), and a maintenance write-freeze on the application is required during cutover.
- Execute the migration in topological foreign-key order (`MIGRATION_TABLE_ORDER`):
  ```bash
  SOURCE_MYSQL_URL="mysql://..." TARGET_PG_URL="postgresql://..." node apps/api/scripts/migrate-mysql-to-pg.mjs
  ```

### Memory Usage & Isolation Boundaries
- **Memory Limits:** Inserts are batched at `DEFAULT_BATCH_SIZE = 250` rows per SQL statement (`O(batchSize * avgRowBytes)` per insert batch). Because `migrateMysqlToPostgres` preloads source tables into memory (`sourceRowsByTable`) for pre-commit SHA-256 content verification (`O(totalRowsAcrossAllTables * avgRowBytes)`), run with `NODE_OPTIONS="--max-old-space-size=4096"` for large datasets (e.g., >500k total rows).
- **Advisory Lock Isolation Level:** `enforce_ci_user_username()` and `enforce_ci_school_identifiers()` use `pg_advisory_xact_lock` and are verified under PostgreSQL's default **`READ COMMITTED`** isolation level. Snapshot isolation (`REPEATABLE READ` / `SERIALIZABLE`) cannot observe post-snapshot commits from triggers and is not supported for concurrent `User`/`School` writes without DB-level expression indexes.

## 3. Integrity Verification
Verify that every migrated table matches row counts between source MySQL and target PostgreSQL:
```bash
SOURCE_MYSQL_URL="mysql://..." TARGET_PG_URL="postgresql://..." node apps/api/scripts/migrate-mysql-to-pg.mjs --verify-only
```
Confirm exit code `0` and zero mismatches before switching `DATABASE_URL` in production.

## 4. Rollback Procedure
Because source MySQL is never mutated during migration, a safe rollback requires **both** schema/binary compatibility and post-cutover data handling:
1. **Before cutover:** Restore PostgreSQL from `pg_pre_migration_*.dump` (`pg_restore --clean --if-exists -d "$TARGET_PG_URL" ...`); `TARGET_PG_URL` is explicitly required and never falls back to `DATABASE_URL`.
2. **After cutover:**
   - Put the application in maintenance/read-only mode so no further writes occur during rollback.
   - **Reconcile post-cutover writes:** Export/backport any new or modified rows written to PostgreSQL after cutover into the preserved MySQL instance (or explicitly confirm zero post-cutover writes).
   - **Deploy the MySQL-compatible application release:** Roll back the application build/commit to the last MySQL-compatible Prisma schema/provider release (the PostgreSQL Prisma provider build cannot connect to MySQL).
   - Point `DATABASE_URL` back to MySQL, run smoke verification, and exit maintenance mode.
