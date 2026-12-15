#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Safe, verifiable MySQL -> PostgreSQL data migration helper.
 * Supports --dry-run (pre-flight case-collision check), --verify-only (row count + content check),
 * and full topological copy (read-only consistent snapshot on source MySQL) with pre-commit verification.
 */

export const DEFAULT_BATCH_SIZE = 250;

export const MIGRATION_TABLE_ORDER = [
  'ModuleDefinition',
  'School',
  'User',
  'SchoolModule',
  'CustomRole',
  'SchoolMembership',
  'SchoolMembershipRole',
  'SchoolMembershipCustomRole',
  'AcademicYear',
  'Grade',
  'Classroom',
  'SupervisorScope',
  'Subject',
  'TeacherSubjectAssignment',
  'TimetableSlot',
  'StudentProfile',
  'StudentEnrollment',
  'ParentStudentLink',
  'Group',
  'GroupMember',
  'GroupPost',
  'PostComment',
  'TeacherChatSettings',
  'Conversation',
  'ConversationParticipant',
  'DirectMessage',
  'Notification',
  'DeviceToken',
  'AttendanceRecord',
  'BehaviorNote',
  'Homework',
  'HomeworkSubmission',
  'ExamGrade',
  'Bus',
  'BusAssignment',
  'BusTripEvent',
  'FeeInvoice',
  'FeePayment',
  'ExitPledge',
  'CustomFieldDefinition',
  'SchoolFieldOverride',
  'AuditLog',
];

export function findCaseInsensitiveCollisions(rows, field) {
  const seen = new Map();
  const collisions = [];
  for (const row of rows) {
    const raw = row?.[field];
    if (typeof raw !== 'string') continue;
    const norm = raw.trim().toLowerCase();
    if (seen.has(norm)) {
      collisions.push({ normalized: norm, values: [seen.get(norm), raw] });
    } else {
      seen.set(norm, raw);
    }
  }
  return collisions;
}

export function verifyRowCounts(sourceCounts, targetCounts) {
  const mismatches = [];
  for (const table of Object.keys(sourceCounts)) {
    const src = Number(sourceCounts[table] ?? 0);
    const tgt = Number(targetCounts[table] ?? 0);
    if (src !== tgt) {
      mismatches.push({ table, source: src, target: tgt });
    }
  }
  return { ok: mismatches.length === 0, mismatches };
}

function sortJsonKeys(val) {
  if (val === null || val === undefined || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(sortJsonKeys);
  const out = {};
  for (const k of Object.keys(val).sort()) {
    out[k] = sortJsonKeys(val[k]);
  }
  return out;
}

/**
 * Converts a MySQL cell value strictly according to the target PostgreSQL column type
 * (never guessing type from string content).
 */
export function convertValueForPgColumn(rawVal, colMeta) {
  if (rawVal === null || rawVal === undefined) return null;
  const dataType = (colMeta?.dataType || '').toLowerCase();

  if (dataType === 'boolean') {
    if (typeof rawVal === 'boolean') return rawVal;
    if (rawVal === 1 || rawVal === '1' || rawVal === 'true') return true;
    if (rawVal === 0 || rawVal === '0' || rawVal === 'false') return false;
    throw new Error(`Invalid boolean value "${String(rawVal)}"`);
  }

  if (dataType === 'jsonb' || dataType === 'json') {
    const parsed = typeof rawVal === 'string' ? JSON.parse(rawVal) : rawVal;
    return JSON.stringify(parsed);
  }

  if (dataType.startsWith('timestamp') || dataType === 'date') {
    const d = rawVal instanceof Date ? rawVal : new Date(rawVal);
    if (Number.isNaN(d.getTime())) {
      throw new Error(`Invalid DateTime value "${String(rawVal)}"`);
    }
    return d;
  }

  if (dataType === 'integer' || dataType === 'smallint') {
    const n = Number(rawVal);
    if (!Number.isFinite(n)) throw new Error(`Invalid integer value "${String(rawVal)}"`);
    return Math.trunc(n);
  }

  if (dataType === 'bigint') {
    return typeof rawVal === 'bigint' ? rawVal.toString() : String(rawVal);
  }

  if (dataType === 'double precision' || dataType === 'real' || dataType === 'numeric') {
    const n = Number(rawVal);
    if (!Number.isFinite(n)) throw new Error(`Invalid numeric value "${String(rawVal)}"`);
    return n;
  }

  if (dataType === 'user-defined') {
    return String(rawVal);
  }

  // Plain text / varchar / uuid: preserve exact string without JSON parsing
  return typeof rawVal === 'string' ? rawVal : String(rawVal);
}

/**
 * Canonicalizes a cell value strictly according to its PostgreSQL column type
 * so plain text that looks like JSON is NEVER parsed as JSON.
 */
export function canonicalizeValueForColumn(val, colMeta) {
  if (val === null || val === undefined) return null;
  const dataType = (colMeta?.dataType || '').toLowerCase();

  if (dataType === 'boolean') {
    if (typeof val === 'boolean') return val;
    if (val === 1 || val === '1' || val === 'true') return true;
    if (val === 0 || val === '0' || val === 'false') return false;
    return Boolean(val);
  }

  if (dataType === 'jsonb' || dataType === 'json') {
    const parsed = typeof val === 'string' ? JSON.parse(val) : val;
    return sortJsonKeys(parsed);
  }

  if (dataType.startsWith('timestamp') || dataType === 'date') {
    const d = val instanceof Date ? val : new Date(val);
    return d.toISOString();
  }

  if (
    dataType === 'integer' ||
    dataType === 'smallint' ||
    dataType === 'double precision' ||
    dataType === 'real' ||
    dataType === 'numeric'
  ) {
    return Number(val);
  }

  if (typeof val === 'bigint') return val.toString();
  return typeof val === 'string' ? val : String(val);
}

/**
 * Computes a deterministic SHA-256 digest over all rows of a table using column types.
 */
export function computeTableContentDigest(rows, columns, colTypeMap = new Map()) {
  const serializedRows = rows
    .map((row) => {
      const normalized = {};
      for (const col of [...columns].sort()) {
        normalized[col] = canonicalizeValueForColumn(row[col], colTypeMap.get(col));
      }
      return JSON.stringify(normalized);
    })
    .sort();
  return createHash('sha256').update(serializedRows.join('\n')).digest('hex');
}

/**
 * Copies tables from source MySQL into PostgreSQL inside a single transaction,
 * converting values and computing content digests strictly by PostgreSQL column type,
 * and verifying both row counts and content digests BEFORE committing.
 */
export async function migrateMysqlToPostgres({
  querySource,
  pg,
  tables = MIGRATION_TABLE_ORDER,
  batchSize = DEFAULT_BATCH_SIZE,
  verifyInsertedIdsOnly = false,
  tamperDigestForTest = null,
}) {
  const sourceCounts = {};
  const sourceRowsByTable = {};
  for (const table of tables) {
    const rows = await querySource(`SELECT * FROM \`${table}\``, table);
    sourceCounts[table] = rows.length;
    sourceRowsByTable[table] = rows;
  }

  return pg.$transaction(async (tx) => {
    const targetCounts = {};
    for (const table of tables) {
      const rows = sourceRowsByTable[table];
      const colTypesRows = await tx.$queryRawUnsafe(
        `SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
        table,
      );
      const colTypeMap = new Map(
        colTypesRows.map((c) => [c.column_name, { dataType: c.data_type, udtName: c.udt_name }]),
      );

      if (rows.length > 0) {
        const columns = Object.keys(rows[0]);
        const quotedCols = columns.map((c) => `"${c}"`).join(', ');
        for (let i = 0; i < rows.length; i += batchSize) {
          const chunk = rows.slice(i, i + batchSize);
          const params = [];
          const valuesSql = chunk
            .map((row) => {
              const placeholders = columns.map((col) => {
                const meta = colTypeMap.get(col);
                const converted = convertValueForPgColumn(row[col], meta);
                params.push(converted);
                if (converted !== null && (meta?.dataType === 'jsonb' || meta?.dataType === 'json')) {
                  return `$${params.length}::jsonb`;
                }
                if (converted !== null && meta?.dataType === 'USER-DEFINED') {
                  return `$${params.length}::"${meta.udtName}"`;
                }
                return `$${params.length}`;
              });
              return `(${placeholders.join(', ')})`;
            })
            .join(', ');
          await tx.$executeRawUnsafe(
            `INSERT INTO "${table}" (${quotedCols}) VALUES ${valuesSql}`,
            ...params,
          );
        }
      }

      // Pre-commit verification inside transaction: row count + type-aware content digest
      let tgtRows;
      if (verifyInsertedIdsOnly && rows.length > 0 && 'id' in rows[0]) {
        const ids = rows.map((r) => r.id);
        tgtRows = await tx.$queryRawUnsafe(
          `SELECT * FROM "${table}" WHERE id = ANY($1::text[])`,
          ids,
        );
      } else {
        tgtRows = await tx.$queryRawUnsafe(`SELECT * FROM "${table}"`);
      }
      targetCounts[table] = tgtRows.length;
      if (tgtRows.length !== rows.length) {
        throw new Error(
          `Pre-commit row count mismatch on ${table}: source=${rows.length}, target=${tgtRows.length}`,
        );
      }
      if (rows.length > 0) {
        const columns = Object.keys(rows[0]);
        const expectedDigest = computeTableContentDigest(rows, columns, colTypeMap);
        const actualDigest = tamperDigestForTest
          ? tamperDigestForTest(table, computeTableContentDigest(tgtRows, columns, colTypeMap))
          : computeTableContentDigest(tgtRows, columns, colTypeMap);
        if (actualDigest !== expectedDigest) {
          throw new Error(
            `Pre-commit content digest mismatch on ${table}: expected=${expectedDigest}, actual=${actualDigest}`,
          );
        }
      }
    }

    return { sourceCounts, targetCounts };
  });
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const verifyOnly = args.has('--verify-only');

  const sourceUrl = process.env.SOURCE_MYSQL_URL;
  const targetUrl = process.env.TARGET_PG_URL;
  if (!sourceUrl || !targetUrl) {
    console.error(
      'SOURCE_MYSQL_URL and TARGET_PG_URL are explicitly required (DATABASE_URL fallback is disabled).',
    );
    process.exit(1);
  }

  let mysql = await import('mysql2/promise').catch(() => null);
  if (!mysql && process.env.NODE_PATH) {
    try {
      const req = createRequire(import.meta.url);
      const resolved = req.resolve('mysql2/promise', { paths: process.env.NODE_PATH.split(path.delimiter) });
      mysql = await import(pathToFileURL(resolved).href);
    } catch {
      mysql = null;
    }
  }
  const { PrismaClient } = await import('@prisma/client');
  if (!mysql) {
    console.error(
      'Install mysql2 temporarily or in migration environment to connect to SOURCE_MYSQL_URL.',
    );
    process.exit(1);
  }

  const conn = await mysql.createConnection(sourceUrl);
  const pg = new PrismaClient({ datasources: { db: { url: targetUrl } } });
  await pg.$connect();

  let snapshotStarted = false;
  try {
    // Open a consistent read-only snapshot on MySQL across all tables
    await conn.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    snapshotStarted = true;

    const [users] = await conn.query('SELECT id, username FROM User');
    const [schools] = await conn.query('SELECT id, code, slug FROM School');
    const userCollisions = findCaseInsensitiveCollisions(users, 'username');
    const codeCollisions = findCaseInsensitiveCollisions(schools, 'code');
    const slugCollisions = findCaseInsensitiveCollisions(schools, 'slug');

    if (userCollisions.length || codeCollisions.length || slugCollisions.length) {
      console.error('Case-insensitive identifier collisions detected:', {
        userCollisions,
        codeCollisions,
        slugCollisions,
      });
      process.exit(2);
    }

    const sourceCounts = {};
    const targetCounts = {};
    const contentMismatches = [];
    for (const table of MIGRATION_TABLE_ORDER) {
      const [[srcRow]] = await conn.query(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
      const tgtRows = await pg.$queryRawUnsafe(`SELECT COUNT(*)::int AS cnt FROM "${table}"`);
      sourceCounts[table] = Number(srcRow.cnt);
      targetCounts[table] = Number(tgtRows[0]?.cnt ?? 0);

      if (verifyOnly && sourceCounts[table] > 0) {
        const colTypesRows = await pg.$queryRawUnsafe(
          `SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
          table,
        );
        const colTypeMap = new Map(
          colTypesRows.map((c) => [c.column_name, { dataType: c.data_type, udtName: c.udt_name }]),
        );
        const [srcRows] = await conn.query(`SELECT * FROM \`${table}\``);
        const tgtData = await pg.$queryRawUnsafe(`SELECT * FROM "${table}"`);
        const cols = Object.keys(srcRows[0]);
        if (
          computeTableContentDigest(srcRows, cols, colTypeMap) !==
          computeTableContentDigest(tgtData, cols, colTypeMap)
        ) {
          contentMismatches.push(table);
        }
      }
    }

    if (dryRun) {
      console.log('Dry-run pre-flight passed. Source counts:', sourceCounts);
      return;
    }

    if (verifyOnly) {
      const report = verifyRowCounts(sourceCounts, targetCounts);
      if (!report.ok || contentMismatches.length > 0) {
        console.error('Verification failed:', {
          rowCountMismatches: report.mismatches,
          contentMismatches,
        });
        process.exit(3);
      }
      console.log('Verification passed: all table row counts and content digests match.', sourceCounts);
      return;
    }

    console.log('Pre-flight checks passed. Copying tables from consistent MySQL snapshot into PostgreSQL...');
    const result = await migrateMysqlToPostgres({
      querySource: async (sql) => {
        const [rows] = await conn.query(sql);
        return rows;
      },
      pg,
    });
    console.log('Migration and pre-commit count + content verification succeeded:', result.targetCounts);
  } finally {
    if (snapshotStarted) {
      await conn.query('COMMIT').catch(() => {});
    }
    await conn.end();
    await pg.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
