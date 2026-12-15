import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, StudentStatus } from '@prisma/client';
import { MinistryPermissions, normalizeMinistryPermissions } from '@school-saas/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { searchStudentIdsPaginated } from '../common/arabic-search.util';
import { AuthUserPayload } from '../decorators/current-user.decorator';

@Injectable()
export class MinistryService {
  constructor(private readonly prisma: PrismaService) {}

  private getPermissions(user: AuthUserPayload): MinistryPermissions {
    if (user.isSuperAdmin) {
      return {
        canViewSchoolsStats: true,
        canSearchAllStudents: true,
        canViewAcademicRecords: true,
        canViewAttendance: true,
        canViewFinanceSummary: true,
        canExportReports: true,
      };
    }
    return normalizeMinistryPermissions(user.ministryPermissions);
  }

  private assertPermission(
    user: AuthUserPayload,
    key: keyof MinistryPermissions,
    label: string,
  ) {
    const perms = this.getPermissions(user);
    if (!perms[key]) {
      throw new ForbiddenException(`Ministry account lacks permission: ${label}`);
    }
    return perms;
  }

  async getOverview(user: AuthUserPayload) {
    this.assertPermission(user, 'canViewSchoolsStats', 'canViewSchoolsStats');

    const [schools, totalStudents, regularCount, homeschoolCount, boysCount, girlsCount, statusGroups] =
      await Promise.all([
        this.prisma.school.findMany({
          select: {
            id: true,
            name: true,
            code: true,
            isActive: true,
            createdAt: true,
            _count: {
              select: {
                studentProfiles: true,
                classrooms: true,
                memberships: true,
              },
            },
          },
          orderBy: { name: 'asc' },
        }),
        this.prisma.studentProfile.count(),
        this.prisma.studentProfile.count({ where: { studyMode: 'REGULAR' } }),
        this.prisma.studentProfile.count({ where: { studyMode: 'HOMESCHOOL' } }),
        this.prisma.studentProfile.count({ where: { genderTrack: 'BOYS' } }),
        this.prisma.studentProfile.count({ where: { genderTrack: 'GIRLS' } }),
        this.prisma.studentProfile.groupBy({
          by: ['status'],
          _count: { _all: true },
        }),
      ]);

    const scholarshipStudentsCount = await this.prisma.studentProfile.count({
      where: { scholarshipJson: { not: Prisma.JsonNull } },
    });

    return {
      summary: {
        totalSchools: schools.length,
        activeSchools: schools.filter((s) => s.isActive).length,
        totalStudents,
        regularCount,
        homeschoolCount,
        boysCount,
        girlsCount,
        scholarshipStudentsCount,
        byStatus: statusGroups.map((g) => ({
          status: g.status,
          count: g._count._all,
        })),
      },
      schools,
    };
  }

  async getSchoolDetail(user: AuthUserPayload, schoolId: string) {
    const perms = this.assertPermission(user, 'canViewSchoolsStats', 'canViewSchoolsStats');

    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        id: true,
        name: true,
        code: true,
        isActive: true,
        createdAt: true,
        grades: {
          orderBy: { order: 'asc' },
          select: {
            id: true,
            name: true,
            order: true,
            classrooms: {
              select: {
                id: true,
                name: true,
                _count: { select: { students: true } },
              },
            },
          },
        },
        _count: {
          select: {
            studentProfiles: true,
            memberships: true,
            classrooms: true,
          },
        },
      },
    });

    if (!school) {
      throw new NotFoundException('School not found');
    }

    const [byStatus, byStudyMode, byGenderTrack] = await Promise.all([
      this.prisma.studentProfile.groupBy({
        by: ['status'],
        where: { schoolId },
        _count: { _all: true },
      }),
      this.prisma.studentProfile.groupBy({
        by: ['studyMode'],
        where: { schoolId },
        _count: { _all: true },
      }),
      this.prisma.studentProfile.groupBy({
        by: ['genderTrack'],
        where: { schoolId },
        _count: { _all: true },
      }),
    ]);

    let financeSummary: {
      totalInvoices: number;
      unpaidInvoices: number;
      activePledges: number;
    } | null = null;

    if (perms.canViewFinanceSummary) {
      const [totalInvoices, unpaidInvoices, activePledges] = await Promise.all([
        this.prisma.feeInvoice.count({ where: { schoolId } }),
        this.prisma.feeInvoice.count({
          where: { schoolId, status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] } },
        }),
        this.prisma.exitPledge.count({
          where: { schoolId, status: { in: ['OPEN', 'OVERDUE'] } },
        }),
      ]);
      financeSummary = { totalInvoices, unpaidInvoices, activePledges };
    }

    return {
      school,
      breakdown: {
        byStatus: byStatus.map((x) => ({ status: x.status, count: x._count._all })),
        byStudyMode: byStudyMode.map((x) => ({ studyMode: x.studyMode, count: x._count._all })),
        byGenderTrack: byGenderTrack.map((x) => ({
          genderTrack: x.genderTrack,
          count: x._count._all,
        })),
      },
      financeSummary,
    };
  }

  async searchStudents(
    user: AuthUserPayload,
    query: {
      q?: string;
      schoolId?: string;
      status?: string;
      studyMode?: string;
      genderTrack?: string;
      hasScholarship?: string;
      page?: string;
      limit?: string;
    },
  ) {
    this.assertPermission(user, 'canSearchAllStudents', 'canSearchAllStudents');

    const page = Math.max(1, Number(query.page || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit || 25) || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.StudentProfileWhereInput = {};
    if (query.schoolId) {
      where.schoolId = query.schoolId;
    }
    if (query.status && Object.values(StudentStatus).includes(query.status as StudentStatus)) {
      where.status = query.status as StudentStatus;
    }
    if (query.studyMode === 'REGULAR' || query.studyMode === 'HOMESCHOOL') {
      where.studyMode = query.studyMode;
    }
    if (query.genderTrack === 'BOYS' || query.genderTrack === 'GIRLS') {
      where.genderTrack = query.genderTrack;
    }
    if (query.hasScholarship === 'true') {
      where.scholarshipJson = { not: Prisma.JsonNull };
    }

    const q = query.q?.trim();
    let totalOverride: number | null = null;
    let skipInPrisma = skip;
    let takeInPrisma = limit;
    if (q) {
      const pageResult = await searchStudentIdsPaginated(this.prisma, {
        schoolId: query.schoolId?.trim() || null,
        rawQuery: q,
        status: query.status || null,
        genderTrack: query.genderTrack || null,
        hasScholarship: query.hasScholarship === 'true',
        orderBy: 'id_desc',
        skip,
        take: limit,
      });
      where.id = { in: pageResult.ids };
      totalOverride = pageResult.total;
      skipInPrisma = 0;
      takeInPrisma = Math.max(pageResult.ids.length, 1);
    }

    const [total, items] = await Promise.all([
      totalOverride !== null
        ? Promise.resolve(totalOverride)
        : this.prisma.studentProfile.count({ where }),
      this.prisma.studentProfile.findMany({
        where,
        skip: skipInPrisma,
        take: takeInPrisma,
        orderBy: [{ id: 'desc' }],
        select: {
          id: true,
          academicCode: true,
          enrollmentNumber: true,
          status: true,
          genderTrack: true,
          studyMode: true,
          enrollmentType: true,
          seatBookedPaid: true,
          scholarshipJson: true,
          graduatedYear: true,
          user: {
            select: {
              id: true,
              fullName: true,
              username: true,
            },
          },
          school: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          classroom: {
            select: {
              id: true,
              name: true,
              grade: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      items,
    };
  }

  async getStudentDossier(user: AuthUserPayload, studentId: string) {
    const perms = this.assertPermission(user, 'canSearchAllStudents', 'canSearchAllStudents');

    const student = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        schoolId: true,
        academicCode: true,
        enrollmentNumber: true,
        status: true,
        genderTrack: true,
        studyMode: true,
        enrollmentType: true,
        seatBookedPaid: true,
        scholarshipJson: true,
        graduatedYear: true,
        birthDate: true,
        district: true,
        user: {
          select: {
            id: true,
            fullName: true,
            username: true,
          },
        },
        school: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
        classroom: {
          select: {
            id: true,
            name: true,
            grade: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!student) {
      throw new NotFoundException('Student not found');
    }

    const grades = perms.canViewAcademicRecords
      ? await this.prisma.examGrade.findMany({
          where: { studentProfileId: student.id },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            subjectName: true,
            term: true,
            score: true,
            maxScore: true,
            createdAt: true,
          },
        })
      : null;

    const attendance = perms.canViewAttendance
      ? await this.prisma.attendanceRecord.findMany({
          where: { studentProfileId: student.id },
          orderBy: { date: 'desc' },
          take: 30,
          select: {
            id: true,
            date: true,
            status: true,
          },
        })
      : null;

    const finance = perms.canViewFinanceSummary
      ? await Promise.all([
          this.prisma.feeInvoice.findMany({
            where: { studentProfileId: student.id },
            orderBy: { dueDate: 'desc' },
            select: {
              id: true,
              title: true,
              amount: true,
              status: true,
              dueDate: true,
            },
          }),
          this.prisma.exitPledge.findMany({
            where: { studentProfileId: student.id },
            orderBy: { dueDate: 'desc' },
            select: {
              id: true,
              remainingAmount: true,
              dueDate: true,
              status: true,
              signedByName: true,
            },
          }),
        ]).then(([invoices, pledges]) => ({ invoices, pledges }))
      : null;

    return {
      student,
      grades,
      attendance,
      finance,
    };
  }
}
