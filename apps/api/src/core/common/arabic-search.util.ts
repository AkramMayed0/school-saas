import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Normalizes Arabic text for search by stripping tashkeel/tatweel and folding
 * hamza/alef-maksura/ta-marbuta variants to match PostgreSQL normalize_arabic().
 */
export function normalizeArabicText(input: string): string {
  return input
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

/**
 * Finds StudentProfile IDs matching a search query using PostgreSQL normalize_arabic()
 * across academicCode, enrollmentNumber, user.fullName, and user.username.
 */
export async function findMatchingStudentIdsByArabicSearch(
  prisma: PrismaService,
  schoolId: string | null,
  rawQuery: string,
): Promise<string[]> {
  const normalized = normalizeArabicText(rawQuery);
  if (!normalized) return [];
  const pattern = `%${normalized}%`;

  const schoolFilter = schoolId
    ? Prisma.sql`AND sp."schoolId" = ${schoolId}`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT sp.id
    FROM "StudentProfile" sp
    INNER JOIN "User" u ON u.id = sp."userId"
    WHERE (
      normalize_arabic(sp."academicCode") LIKE ${pattern}
      OR normalize_arabic(COALESCE(sp."enrollmentNumber", '')) LIKE ${pattern}
      OR normalize_arabic(u."fullName") LIKE ${pattern}
      OR normalize_arabic(u."username") LIKE ${pattern}
    )
    ${schoolFilter}
  `;

  return rows.map((r) => r.id);
}

/**
 * Executes Arabic search directly in PostgreSQL with SQL-level filtering,
 * ordering, and LIMIT/OFFSET pagination so only the requested page of IDs
 * is ever materialized in memory.
 */
export async function searchStudentIdsPaginated(
  prisma: PrismaService,
  params: {
    schoolId?: string | null;
    rawQuery: string;
    classroomIds?: string[] | null;
    status?: string | null;
    genderTrack?: string | null;
    hasScholarship?: boolean;
    allowedIds?: string[] | null;
    orderBy?: 'academicCode_asc' | 'id_desc';
    skip: number;
    take: number;
  },
): Promise<{ ids: string[]; total: number }> {
  const normalized = normalizeArabicText(params.rawQuery);
  if (!normalized) {
    return { ids: [], total: 0 };
  }
  if (params.allowedIds && params.allowedIds.length === 0) {
    return { ids: [], total: 0 };
  }
  if (params.classroomIds && params.classroomIds.length === 0) {
    return { ids: [], total: 0 };
  }

  const pattern = `%${normalized}%`;
  const conditions: Prisma.Sql[] = [
    Prisma.sql`(
      normalize_arabic(sp."academicCode") LIKE ${pattern}
      OR normalize_arabic(COALESCE(sp."enrollmentNumber", '')) LIKE ${pattern}
      OR normalize_arabic(u."fullName") LIKE ${pattern}
      OR normalize_arabic(u."username") LIKE ${pattern}
    )`,
  ];

  if (params.schoolId) {
    conditions.push(Prisma.sql`sp."schoolId" = ${params.schoolId}`);
  }
  if (params.status) {
    conditions.push(Prisma.sql`sp."status"::text = ${params.status}`);
  }
  if (params.classroomIds && params.classroomIds.length > 0) {
    conditions.push(Prisma.sql`sp."classroomId" IN (${Prisma.join(params.classroomIds)})`);
  }
  if (params.genderTrack) {
    conditions.push(Prisma.sql`sp."genderTrack"::text = ${params.genderTrack}`);
  }
  if (params.hasScholarship) {
    conditions.push(Prisma.sql`sp."scholarshipJson" IS NOT NULL`);
  }
  if (params.allowedIds && params.allowedIds.length > 0) {
    conditions.push(Prisma.sql`sp."id" IN (${Prisma.join(params.allowedIds)})`);
  }

  const whereSql = Prisma.join(conditions, ' AND ');
  const orderSql =
    params.orderBy === 'id_desc'
      ? Prisma.sql`ORDER BY sp."id" DESC`
      : Prisma.sql`ORDER BY sp."academicCode" ASC, sp."id" ASC`;

  const [countRows, pageRows] = await Promise.all([
    prisma.$queryRaw<Array<{ total: number }>>`
      SELECT COUNT(*)::int AS total
      FROM "StudentProfile" sp
      INNER JOIN "User" u ON u.id = sp."userId"
      WHERE ${whereSql}
    `,
    prisma.$queryRaw<Array<{ id: string }>>`
      SELECT sp.id
      FROM "StudentProfile" sp
      INNER JOIN "User" u ON u.id = sp."userId"
      WHERE ${whereSql}
      ${orderSql}
      LIMIT ${params.take} OFFSET ${params.skip}
    `,
  ]);

  return {
    ids: pageRows.map((r) => r.id),
    total: Number(countRows[0]?.total ?? 0),
  };
}
