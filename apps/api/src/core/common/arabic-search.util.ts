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
