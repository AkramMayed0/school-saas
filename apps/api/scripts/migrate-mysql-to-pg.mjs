#!/usr/bin/env node
import { createHash } from 'node:crypto';

/**
 * Safe, verifiable MySQL -> PostgreSQL data migration helper.
 * Supports --dry-run (pre-flight case-collision check), --verify-only (row count + content check),
 * and full topological copy (read-only on source MySQL) with pre-commit verification.
 */

export const MIGRATION_TABLE_ORDER = [
  'ModuleDefinition',
  'School',
  'User',
  'SchoolModule',
  'CustomRole',
  'SchoolMembership',
  'SchoolMembershipRole',
  'SchoolMembershipCustomRole',
  'SupervisorScope',
  'AcademicYear',
  'Grade',
  'Classroom',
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

/**
 * Detects case-insensitive identifier collisions in source rows before inserting into PostgreSQL.
 */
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

/**
 * Compares per-table row counts between source MySQL and target PostgreSQL.
 */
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

/**
 * Normalizes a cell value across MySQL and PostgreSQL drivers (Date, JSON, Boolean, BigInt, null)
 * so content digests match deterministically.
 */
export function canonicalizeValue(val) {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'bigint') return val.toString();
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      try {
        return canonicalizeValue(JSON.parse(trimmed));
      } catch {
        return val;
      }
    }
    return val;
  }
  if (Array.isArray(val)) {
    return val.map((item) => canonicalizeValue(item));
  }
  if (typeof val === 'object') {
    const out = {};
    for (const key of Object.keys(val).sort()) {
      out[key] = canonicalizeValue(val[key]);
    }
    return out;
  }
  return String(val);
}

/**
 * Computes a deterministic SHA-256 digest over all rows of a table (order-independent).
 */
export function computeTableContentDigest(rows, columns) {
  const serializedRows = rows
    .map((row) => {
      const normalized = {};
      for (const col of [...columns].sort()) {
        normalized[col] = canonicalizeValue(row[col]);
      }
      return JSON.stringify(normalized);
    })
    .sort();
  return createHash('sha256').update(serializedRows.join('\n')).digest('hex');
}

/**
 * Copies tables from source MySQL into PostgreSQL inside a single transaction,
 * verifying both row counts and row content digests BEFORE committing.
 * Never uses ON CONFLICT DO NOTHING so any unexpected conflict aborts and rolls back.
 */
export async function migrateMysqlToPostgres({
  querySource,
  pg,
  tables = MIGRATION_TABLE_ORDER,
  batchSize = 250,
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
                const rawVal = row[col];
                const meta = colTypeMap.get(col);
                if (meta?.dataType === 'jsonb' && rawVal !== null && rawVal !== undefined) {
                  params.push(typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal));
                  return `$${params.length}::jsonb`;
                }
                if (meta?.dataType === 'USER-DEFINED' && rawVal !== null && rawVal !== undefined) {
                  params.push(String(rawVal));
                  return `$${params.length}::"${meta.udtName}"`;
                }
                params.push(rawVal);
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

      // Pre-commit verification inside transaction: row count + row content digest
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
        const expectedDigest = computeTableContentDigest(rows, columns);
        const actualDigest = tamperDigestForTest
          ? tamperDigestForTest(table, computeTableContentDigest(tgtRows, columns))
          : computeTableContentDigest(tgtRows, columns);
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

  const mysql = await import('mysql2/promise').catch(() => null);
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

  try {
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
        const [srcRows] = await conn.query(`SELECT * FROM \`${table}\``);
        const tgtData = await pg.$queryRawUnsafe(`SELECT * FROM "${table}"`);
        const cols = Object.keys(srcRows[0]);
        if (
          computeTableContentDigest(srcRows, cols) !==
          computeTableContentDigest(tgtData, cols)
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

    console.log('Pre-flight checks passed. Copying tables into PostgreSQL with pre-commit verification...');
    const result = await migrateMysqlToPostgres({
      querySource: async (sql) => {
        const [rows] = await conn.query(sql);
        return rows;
      },
      pg,
    });
    console.log('Migration and pre-commit count + content verification succeeded:', result.targetCounts);
  } finally {
    await conn.end();
    await pg.$disconnect();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
