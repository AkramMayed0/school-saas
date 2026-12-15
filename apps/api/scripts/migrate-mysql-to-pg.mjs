#!/usr/bin/env node
/**
 * Safe, verifiable MySQL -> PostgreSQL data migration helper.
 * Supports --dry-run (pre-flight case-collision check), --verify-only (row count check),
 * and full topological copy (read-only on source MySQL).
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
  'AcademicYear',
  'Grade',
  'Classroom',
  'Subject',
  'SupervisorScope',
  'StudentProfile',
  'StudentEnrollment',
  'ParentStudentLink',
  'CustomFieldDefinition',
  'SchoolFieldOverride',
  'AuditLog',
  'Group',
  'Conversation',
  'ConversationParticipant',
  'Message',
  'GroupPost',
  'Notification',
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

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const verifyOnly = args.has('--verify-only');

  const sourceUrl = process.env.SOURCE_MYSQL_URL;
  const targetUrl = process.env.TARGET_PG_URL || process.env.DATABASE_URL;
  if (!sourceUrl || !targetUrl) {
    console.error('SOURCE_MYSQL_URL and TARGET_PG_URL (or DATABASE_URL) are required.');
    process.exit(1);
  }

  const mysql = await import('mysql2/promise').catch(() => null);
  const { PrismaClient } = await import('@prisma/client');
  if (!mysql) {
    console.error('Install mysql2 temporarily or in migration environment to connect to SOURCE_MYSQL_URL.');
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
    for (const table of MIGRATION_TABLE_ORDER) {
      const [[srcRow]] = await conn.query(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
      const tgtRows = await pg.$queryRawUnsafe(`SELECT COUNT(*)::int AS cnt FROM "${table}"`);
      sourceCounts[table] = Number(srcRow.cnt);
      targetCounts[table] = Number(tgtRows[0]?.cnt ?? 0);
    }

    if (dryRun) {
      console.log('Dry-run pre-flight passed. Source counts:', sourceCounts);
      return;
    }

    if (verifyOnly) {
      const report = verifyRowCounts(sourceCounts, targetCounts);
      if (!report.ok) {
        console.error('Row count verification failed:', report.mismatches);
        process.exit(3);
      }
      console.log('Verification passed: all table row counts match.', sourceCounts);
      return;
    }

    console.log('Pre-flight checks passed. Copying tables into PostgreSQL in topological order...');
    const BATCH_SIZE = 250;
    await pg.$transaction(async (tx) => {
      for (const table of MIGRATION_TABLE_ORDER) {
        const [rows] = await conn.query(`SELECT * FROM \`${table}\``);
        if (!rows.length) continue;
        const columns = Object.keys(rows[0]);
        const quotedCols = columns.map((c) => `"${c}"`).join(', ');
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
          const chunk = rows.slice(i, i + BATCH_SIZE);
          const params = [];
          const valuesSql = chunk
            .map((row) => {
              const placeholders = columns.map((col) => {
                params.push(row[col]);
                return `$${params.length}`;
              });
              return `(${placeholders.join(', ')})`;
            })
            .join(', ');
          await tx.$executeRawUnsafe(
            `INSERT INTO "${table}" (${quotedCols}) VALUES ${valuesSql} ON CONFLICT DO NOTHING`,
            ...params,
          );
        }
      }
    });

    const postCounts = {};
    for (const table of MIGRATION_TABLE_ORDER) {
      const tgtRows = await pg.$queryRawUnsafe(`SELECT COUNT(*)::int AS cnt FROM "${table}"`);
      postCounts[table] = Number(tgtRows[0]?.cnt ?? 0);
    }
    const postReport = verifyRowCounts(sourceCounts, postCounts);
    if (!postReport.ok) {
      console.error('Post-migration row count verification failed:', postReport.mismatches);
      process.exit(3);
    }
    console.log('Migration and row-count verification succeeded:', postCounts);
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
