import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  BusEventType,
  CustomFieldEntity,
  CustomFieldVisibility,
  InvoiceStatus,
  ModuleKey,
  Prisma,
  SchoolRole,
  StudentStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import type { AuditActorContext } from '../custom-fields/custom-fields.service';
import { getJwtSecret } from '../config/security-config';
import {
  CustomFieldFilterInput,
  formatCustomFieldDisplayValue,
  normalizeEnrollmentConfig,
  SchoolEnrollmentConfig,
  normalizeStudentPolicyConfig,
} from '@school-saas/shared';
import { AccessScopeService } from '../access-scope/access-scope.service';
import {
  notifyUsersRevoked,
  revokeUserSessionsTx,
} from '../auth/session-revocation';
import { AuditLogService } from '../audit-log/audit-log.service';
import {
  findMatchingStudentIdsByArabicSearch,
  searchStudentIdsPaginated,
} from '../common/arabic-search.util';
import { serializeCsv } from '../common/csv.util';
import { CustomFieldsService } from '../custom-fields/custom-fields.service';
import { resolveEffectivePermissions } from '../roles/custom-roles.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AutoAssignClassroomsDto,
  BulkImportStudentsDto,
  CreateAcademicYearDto,
  CreateClassroomDto,
  CreateGradeDto,
  CreateStaffDto,
  CreateStudentDto,
  CreateSubjectDto,
  CreateTimetableSlotDto,
  ResetStudentPasswordDto,
  RolloverAcademicYearDto,
  SaveDashboardLayoutDto,
  SwapTimetableSlotsDto,
  UpdateClassroomDto,
  UpdateClassroomPeriodsDto,
  UpdateEnrollmentConfigDto,
  UpdateStaffDto,
  UpdateStudentDto,
  UpdateStudentLifecycleDto,
  UpdateStudentPolicyDto,
  UpdateTimetableSlotDto,
} from './dto/school-admin.dto';

@Injectable()
export class SchoolAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly customFieldsService: CustomFieldsService,
    private readonly auditLog: AuditLogService,
    private readonly accessScope: AccessScopeService,
  ) {}

  private async getScopedClassroomIds(
    schoolId: string,
    userId?: string,
  ): Promise<string[] | null> {
    if (!userId) return null;
    const membership = await this.prisma.schoolMembership.findFirst({
      where: { schoolId, userId },
      include: {
        user: { select: { fullName: true } },
        roles: true,
        supervisorScopes: true,
      },
    });
    if (!membership) return [];
    const roleSet = new Set(membership.roles.map((r) => r.role));
    if (
      roleSet.has(SchoolRole.SCHOOL_ADMIN) ||
      roleSet.has(SchoolRole.VICE_PRINCIPAL)
    ) {
      return null;
    }

    const ids = new Set<string>();

    if (roleSet.has(SchoolRole.SUPERVISOR)) {
      if (membership.supervisorScopes.some((s) => s.allClassrooms)) {
        return null;
      }
      const gradeIds = membership.supervisorScopes
        .map((s) => s.gradeId)
        .filter((g): g is string => Boolean(g));
      for (const sc of membership.supervisorScopes) {
        if (sc.classroomId) ids.add(sc.classroomId);
      }
      if (gradeIds.length > 0) {
        const gradeRooms = await this.prisma.classroom.findMany({
          where: { schoolId, gradeId: { in: gradeIds } },
          select: { id: true },
        });
        for (const r of gradeRooms) ids.add(r.id);
      }
    }

    if (roleSet.has(SchoolRole.TEACHER)) {
      const [homerooms, slotRooms, assignedRooms] = await Promise.all([
        this.prisma.classroom.findMany({
          where: { schoolId, homeroomTeacherId: userId },
          select: { id: true },
        }),
        this.prisma.timetableSlot.findMany({
          where: {
            schoolId,
            OR: [
              { teacherUserId: userId },
              {
                teacherName: {
                  equals: membership.user.fullName,
                  mode: 'insensitive',
                },
              },
            ],
          },
          select: { classroomId: true },
        }),
        this.prisma.teacherSubjectAssignment.findMany({
          where: { schoolId, teacherUserId: userId },
          select: { classroomId: true },
        }),
      ]);
      for (const r of homerooms) ids.add(r.id);
      for (const s of slotRooms) ids.add(s.classroomId);
      for (const a of assignedRooms) ids.add(a.classroomId);
    }

    return Array.from(ids);
  }

  async getOverview(
    schoolId: string,
    userId?: string,
    schoolRoles: SchoolRole[] = [SchoolRole.SCHOOL_ADMIN],
  ) {
    const scopedRoomIds = await this.getScopedClassroomIds(schoolId, userId);

    const [school, academicYears, grades, classrooms, staffCount, studentCount] =
      await Promise.all([
        this.prisma.school.findUnique({
          where: { id: schoolId },
          include: { modules: true },
        }),
        this.prisma.academicYear.findMany({ where: { schoolId } }),
        this.prisma.grade.findMany({ where: { schoolId }, orderBy: { order: 'asc' } }),
        this.prisma.classroom.findMany({
          where: {
            schoolId,
            ...(scopedRoomIds !== null ? { id: { in: scopedRoomIds } } : {}),
          },
          include: { grade: true, academicYear: true, _count: { select: { students: true } } },
        }),
        this.prisma.schoolMembership.count({
          where: {
            schoolId,
            roles: {
              some: {
                role: {
                  in: [
                    SchoolRole.SCHOOL_ADMIN,
                    SchoolRole.VICE_PRINCIPAL,
                    SchoolRole.SUPERVISOR,
                    SchoolRole.TEACHER,
                  ],
                },
              },
            },
          },
        }),
        this.prisma.studentProfile.count({
          where: {
            schoolId,
            status: StudentStatus.ACTIVE,
            ...(scopedRoomIds !== null ? { classroomId: { in: scopedRoomIds } } : {}),
          },
        }),
      ]);

    const now = new Date();
    const activeModuleSet = new Set(
      (school?.modules ?? [])
        .filter((m) => m.isActive && (!m.expiresAt || m.expiresAt > now))
        .map((m) => m.moduleKey),
    );
    const isAdminOrVp =
      schoolRoles.includes(SchoolRole.SCHOOL_ADMIN) ||
      schoolRoles.includes(SchoolRole.VICE_PRINCIPAL);
    const isSupervisorOrAdmin =
      isAdminOrVp || schoolRoles.includes(SchoolRole.SUPERVISOR);

    const todayStr = now.toISOString().slice(0, 10);
    const todayDate = new Date(todayStr);
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    const [
      attendanceGrouped,
      homeworkCounts,
      transportCounts,
      financeData,
      completenessReport,
      callerMembership,
    ] = await Promise.all([
      activeModuleSet.has(ModuleKey.ATTENDANCE)
        ? this.prisma.attendanceRecord.groupBy({
            by: ['status'],
            where: {
              schoolId,
              date: todayDate,
              ...(scopedRoomIds !== null ? { classroomId: { in: scopedRoomIds } } : {}),
            },
            _count: { _all: true },
          })
        : Promise.resolve(null),
      activeModuleSet.has(ModuleKey.HOMEWORK)
        ? Promise.all([
            this.prisma.homework.count({
              where: {
                schoolId,
                ...(scopedRoomIds !== null ? { classroomId: { in: scopedRoomIds } } : {}),
                OR: [{ dueDate: null }, { dueDate: { gte: todayStart } }],
              },
            }),
            this.prisma.homeworkSubmission.count({
              where: {
                homework: {
                  schoolId,
                  ...(scopedRoomIds !== null ? { classroomId: { in: scopedRoomIds } } : {}),
                },
              },
            }),
            this.prisma.homeworkSubmission.count({
              where: {
                grade: null,
                homework: {
                  schoolId,
                  ...(scopedRoomIds !== null ? { classroomId: { in: scopedRoomIds } } : {}),
                },
              },
            }),
          ])
        : Promise.resolve(null),
      activeModuleSet.has(ModuleKey.TRANSPORT) && isSupervisorOrAdmin
        ? Promise.all([
            this.prisma.bus.count({ where: { schoolId } }),
            this.prisma.busAssignment.count({ where: { bus: { schoolId } } }),
            this.prisma.busTripEvent.groupBy({
              by: ['eventType'],
              where: { bus: { schoolId }, timestamp: { gte: todayStart } },
              _count: { _all: true },
            }),
          ])
        : Promise.resolve(null),
      activeModuleSet.has(ModuleKey.FINANCE) && isAdminOrVp
        ? this.prisma.feeInvoice.findMany({
            where: { schoolId },
            select: {
              amount: true,
              status: true,
              dueDate: true,
              payments: { select: { amount: true } },
            },
          })
        : Promise.resolve(null),
      isAdminOrVp
        ? this.customFieldsService
            .getStudentCompletenessReport(schoolId, schoolRoles, scopedRoomIds)
            .catch(() => null)
        : Promise.resolve(null),
      userId
        ? this.prisma.schoolMembership.findUnique({
            where: { userId_schoolId: { userId, schoolId } },
            select: { dashboardLayout: true },
          })
        : Promise.resolve(null),
    ]);

    let attendanceToday: {
      date: string;
      totalRecorded: number;
      present: number;
      absent: number;
      late: number;
      excused: number;
      attendanceRate: number;
    } | null = null;
    if (attendanceGrouped) {
      const counts = new Map(
        attendanceGrouped.map((g) => [g.status, g._count._all]),
      );
      const present = counts.get(AttendanceStatus.PRESENT) ?? 0;
      const absent = counts.get(AttendanceStatus.ABSENT) ?? 0;
      const late = counts.get(AttendanceStatus.LATE) ?? 0;
      const excused = counts.get(AttendanceStatus.EXCUSED) ?? 0;
      const totalRecorded = present + absent + late + excused;
      const attendanceRate =
        totalRecorded > 0
          ? Math.round(((present + late) / totalRecorded) * 100)
          : 0;
      attendanceToday = {
        date: todayStr,
        totalRecorded,
        present,
        absent,
        late,
        excused,
        attendanceRate,
      };
    }

    const homeworkSummary = homeworkCounts
      ? {
          activeHomeworks: homeworkCounts[0],
          totalSubmissions: homeworkCounts[1],
          pendingGrading: homeworkCounts[2],
        }
      : null;

    let transportToday: {
      busCount: number;
      assignedCount: number;
      boardedToday: number;
      droppedOffToday: number;
    } | null = null;
    if (transportCounts) {
      const eventMap = new Map(
        transportCounts[2].map((e) => [e.eventType, e._count._all]),
      );
      transportToday = {
        busCount: transportCounts[0],
        assignedCount: transportCounts[1],
        boardedToday: eventMap.get(BusEventType.BOARDED) ?? 0,
        droppedOffToday: eventMap.get(BusEventType.DROPPED_OFF) ?? 0,
      };
    }

    let financeSummary: {
      billed: number;
      paid: number;
      remaining: number;
      overdueCount: number;
      overdueAmount: number;
      collectionRate: number;
    } | null = null;
    if (financeData) {
      let billed = 0;
      let paid = 0;
      let overdueCount = 0;
      let overdueAmount = 0;
      for (const inv of financeData) {
        const invAmount = Number(inv.amount);
        const invPaid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
        billed += invAmount;
        paid += invPaid;
        const isOverdue =
          inv.status === InvoiceStatus.OVERDUE ||
          (inv.status !== InvoiceStatus.PAID && inv.dueDate < todayStart);
        if (isOverdue && invAmount > invPaid) {
          overdueCount += 1;
          overdueAmount += invAmount - invPaid;
        }
      }
      const remaining = Math.max(0, billed - paid);
      const collectionRate =
        billed > 0 ? Math.min(100, Math.round((paid / billed) * 100)) : 0;
      financeSummary = {
        billed,
        paid,
        remaining,
        overdueCount,
        overdueAmount,
        collectionRate,
      };
    }

    let completeness: {
      totalStudents: number;
      missingRequiredStudentsCount: number;
      completionRate: number;
      requiredFieldsCount: number;
    } | null = null;
    if (completenessReport) {
      const reqFields = completenessReport.fields.filter((f) => f.isRequired);
      const avgCompletion =
        reqFields.length > 0
          ? Math.round(
              reqFields.reduce((s, f) => s + f.completionPercent, 0) /
                reqFields.length,
            )
          : completenessReport.fields.length > 0
            ? Math.round(
                completenessReport.fields.reduce(
                  (s, f) => s + f.completionPercent,
                  0,
                ) / completenessReport.fields.length,
              )
            : 100;
      completeness = {
        totalStudents: completenessReport.totalStudents,
        missingRequiredStudentsCount:
          completenessReport.missingRequiredStudentsCount,
        completionRate: avgCompletion,
        requiredFieldsCount: reqFields.length,
      };
    }

    return {
      school,
      stats: { staffCount, studentCount, classroomCount: classrooms.length },
      academicYears,
      grades,
      classrooms,
      dashboardLayout: callerMembership?.dashboardLayout ?? null,
      insights: {
        attendanceToday,
        homeworkSummary,
        transportToday,
        financeSummary,
        completeness,
      },
    };
  }

  async getDashboardLayout(schoolId: string, userId: string) {
    const membership = await this.prisma.schoolMembership.findUnique({
      where: { userId_schoolId: { userId, schoolId } },
      select: { dashboardLayout: true },
    });
    return { layout: membership?.dashboardLayout ?? null };
  }

  async saveDashboardLayout(
    schoolId: string,
    userId: string,
    dto: SaveDashboardLayoutDto,
  ) {
    const seen = new Set<string>();
    const normalized = dto.widgets
      .filter((w) => {
        if (seen.has(w.id)) return false;
        seen.add(w.id);
        return true;
      })
      .map((w, idx) => ({
        id: w.id,
        zone: w.zone,
        order: Number.isFinite(w.order) ? w.order : idx,
        hidden: Boolean(w.hidden),
      }));

    const payload = { widgets: normalized };
    await this.prisma.schoolMembership.update({
      where: { userId_schoolId: { userId, schoolId } },
      data: { dashboardLayout: payload as Prisma.InputJsonValue },
    });
    return { layout: payload };
  }

  async resetDashboardLayout(schoolId: string, userId: string) {
    await this.prisma.schoolMembership.update({
      where: { userId_schoolId: { userId, schoolId } },
      data: { dashboardLayout: Prisma.JsonNull },
    });
    return { layout: null };
  }

  async getSmartAlerts(schoolId: string, userId: string) {
    const scopedRoomIds = await this.getScopedClassroomIds(schoolId, userId);
    const isUnrestricted = scopedRoomIds === null;
    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [absentGrouped, pendingSubmissions, overdueInvoices, unassignedCount] =
      await Promise.all([
        this.prisma.attendanceRecord.groupBy({
          by: ['studentProfileId'],
          where: {
            schoolId,
            status: 'ABSENT',
            date: { gte: twoWeeksAgo },
            ...(scopedRoomIds !== null
              ? { studentProfile: { classroomId: { in: scopedRoomIds } } }
              : {}),
          },
          _count: { id: true },
          having: { id: { _count: { gte: 3 } } },
        }),
        this.prisma.homeworkSubmission.count({
          where: {
            grade: null,
            homework: {
              schoolId,
              ...(scopedRoomIds !== null
                ? { classroomId: { in: scopedRoomIds } }
                : {}),
            },
          },
        }),
        isUnrestricted
          ? this.prisma.feeInvoice.count({
              where: {
                schoolId,
                status: { not: 'PAID' },
                dueDate: { lt: todayStart },
              },
            })
          : Promise.resolve(0),
        isUnrestricted
          ? this.prisma.studentProfile.count({
              where: {
                schoolId,
                status: StudentStatus.ACTIVE,
                classroomId: null,
              },
            })
          : Promise.resolve(0),
      ]);

    const alerts: {
      id: string;
      severity: 'danger' | 'warning' | 'info';
      titleAr: string;
      titleEn: string;
      detailAr: string;
      detailEn: string;
      targetTab: string;
    }[] = [];

    if (absentGrouped.length > 0) {
      alerts.push({
        id: 'repeated-absences',
        severity: 'danger',
        titleAr: `${absentGrouped.length} طالب لديهم غياب متكرر`,
        titleEn: `${absentGrouped.length} students with repeated absences`,
        detailAr: 'غياب 3 أيام فأكثر خلال آخر 14 يوماً — يُنصح بالمتابعة.',
        detailEn: 'Absent 3+ days in the last 14 days.',
        targetTab: 'attendance',
      });
    }

    if (overdueInvoices > 0) {
      alerts.push({
        id: 'overdue-invoices',
        severity: 'warning',
        titleAr: `${overdueInvoices} فاتورة متأخرة عن السداد`,
        titleEn: `${overdueInvoices} overdue invoices`,
        detailAr: 'تجاوزت تاريخ الاستحقاق ولم تُسدد بالكامل بعد.',
        detailEn: 'Past due date and not fully paid.',
        targetTab: 'finance',
      });
    }

    if (pendingSubmissions > 0) {
      alerts.push({
        id: 'pending-submissions',
        severity: 'info',
        titleAr: `${pendingSubmissions} تسليم واجب بانتظار التصحيح`,
        titleEn: `${pendingSubmissions} homework submissions pending review`,
        detailAr: 'تسليمات طلاب تحتاج رصد درجة وملاحظة.',
        detailEn: 'Student submissions awaiting grading.',
        targetTab: 'homework',
      });
    }

    if (unassignedCount > 0) {
      alerts.push({
        id: 'unassigned-students',
        severity: 'warning',
        titleAr: `${unassignedCount} طالب نشط بدون فصل دراسي`,
        titleEn: `${unassignedCount} active students without a classroom`,
        detailAr: 'يرجى توزيعهم على الفصول من صفحة الطلاب.',
        detailEn: 'Assign them to classrooms.',
        targetTab: 'students',
      });
    }

    return {
      count: alerts.length,
      alerts,
    };
  }

  async createAcademicYear(schoolId: string, dto: CreateAcademicYearDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.isCurrent) {
        await tx.academicYear.updateMany({
          where: { schoolId },
          data: { isCurrent: false },
        });
      }
      return tx.academicYear.create({
        data: {
          schoolId,
          name: dto.name.trim(),
          isCurrent: dto.isCurrent ?? false,
        },
      });
    });
  }

  async activateAcademicYear(schoolId: string, yearId: string) {
    const year = await this.prisma.academicYear.findFirst({
      where: { id: yearId, schoolId },
    });
    if (!year) {
      throw new NotFoundException('Academic year not found');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.academicYear.updateMany({
        where: { schoolId },
        data: { isCurrent: false },
      });
      return tx.academicYear.update({
        where: { id: yearId },
        data: { isCurrent: true },
      });
    });
  }

  async getEnrollmentConfig(schoolId: string): Promise<SchoolEnrollmentConfig> {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { enrollmentConfig: true },
    });
    if (!school) {
      throw new NotFoundException('School not found');
    }
    return normalizeEnrollmentConfig(school.enrollmentConfig);
  }

  async updateEnrollmentConfig(
    schoolId: string,
    dto: UpdateEnrollmentConfigDto,
    actor?: AuditActorContext,
  ): Promise<SchoolEnrollmentConfig> {
    if (!actor?.actorUserId) {
      throw new BadRequestException('Audit actor context is required');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${schoolId} FOR UPDATE`;
      const school = await tx.school.findUnique({
        where: { id: schoolId },
        select: { enrollmentConfig: true },
      });
      if (!school) {
        throw new NotFoundException('School not found');
      }
      const current = normalizeEnrollmentConfig(school.enrollmentConfig);
      const next = normalizeEnrollmentConfig({ ...current, ...dto });
      await tx.school.update({
        where: { id: schoolId },
        data: { enrollmentConfig: next as unknown as Prisma.InputJsonValue },
      });
      await this.auditLog.log(
        {
          schoolId,
          actorUserId: actor.actorUserId,
          action: 'ENROLLMENT_CONFIG_UPDATED',
          entityType: 'School',
          entityId: schoolId,
          metadata: { before: current, after: next },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        },
        tx,
      );
      return next;
    });
  }

  async rolloverAcademicYear(schoolId: string, dto: RolloverAcademicYearDto) {
    const sourceYear = await this.prisma.academicYear.findFirst({
      where: { id: dto.sourceYearId, schoolId },
    });
    if (!sourceYear) {
      throw new NotFoundException('Source academic year not found');
    }

    const copyClassrooms = dto.copyClassrooms !== false;
    const promoteStudents = dto.promoteStudents !== false;
    const repeatSet = new Set(dto.repeatStudentIds ?? []);
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { enrollmentConfig: true },
    });
    const enrollmentConfig = normalizeEnrollmentConfig(school?.enrollmentConfig);
    const rolloverTargetStatus = enrollmentConfig.rolloverTargetStatus as StudentStatus;
    const { config: policy } = await this.getStudentPolicy(schoolId);
    const now = new Date();
    const holdSet = new Set(dto.holdStudentIds ?? []);
    const withdrawnSet = new Set(dto.withdrawnStudentIds ?? []);
    const supplementarySet = new Set(dto.supplementaryStudentIds ?? []);

    return this.prisma.$transaction(async (tx) => {
      await tx.academicYear.updateMany({
        where: { schoolId },
        data: { isCurrent: false },
      });

      const newYear = await tx.academicYear.create({
        data: {
          schoolId,
          name: dto.newYearName.trim(),
          isCurrent: true,
        },
      });

      const [grades, sourceClassrooms] = await Promise.all([
        tx.grade.findMany({
          where: { schoolId },
          orderBy: { order: 'asc' },
        }),
        tx.classroom.findMany({
          where: { schoolId, academicYearId: sourceYear.id },
        }),
      ]);

      const oldToNewRoom = new Map<string, string>();
      const byGradeAndName = new Map<string, string>();
      const firstRoomByGrade = new Map<string, string>();
      const roomsByGrade = new Map<
        string,
        Array<{ id: string; name: string; capacity: number | null }>
      >();
      const newRoomCounts = new Map<string, number>();

      if (copyClassrooms) {
        for (const room of sourceClassrooms) {
          const created = await tx.classroom.create({
            data: {
              schoolId,
              academicYearId: newYear.id,
              gradeId: room.gradeId,
              name: room.name,
              capacity: room.capacity,
              homeroomTeacherId: room.homeroomTeacherId,
              homeroomTeacherName: room.homeroomTeacherName,
              periodsJson: room.periodsJson,
            },
          });
          oldToNewRoom.set(room.id, created.id);
          byGradeAndName.set(`${room.gradeId}::${room.name}`, created.id);
          if (!firstRoomByGrade.has(room.gradeId)) {
            firstRoomByGrade.set(room.gradeId, created.id);
          }
          const list = roomsByGrade.get(room.gradeId) || [];
          list.push({ id: created.id, name: created.name, capacity: created.capacity });
          roomsByGrade.set(room.gradeId, list);
          newRoomCounts.set(created.id, 0);
        }
      }

      let promotedCount = 0;
      let repeatedCount = 0;
      let graduatedCount = 0;

      if (promoteStudents && sourceClassrooms.length > 0) {
        const sourceRoomIds = sourceClassrooms.map((c) => c.id);
        const students = await tx.studentProfile.findMany({
          where: {
            schoolId,
            status: StudentStatus.ACTIVE,
            classroomId: { in: sourceRoomIds },
          },
          include: { classroom: true },
        });

        for (const st of students) {
          if (!st.classroom) continue;

          // Archive source year enrollment snapshot
          await tx.studentEnrollment.upsert({
            where: {
              studentProfileId_academicYearId: {
                studentProfileId: st.id,
                academicYearId: sourceYear.id,
              },
            },
            update: {
              classroomId: st.classroom.id,
              status: StudentStatus.ARCHIVED,
              archivedAt: now,
            },
            create: {
              schoolId,
              studentProfileId: st.id,
              academicYearId: sourceYear.id,
              classroomId: st.classroom.id,
              status: StudentStatus.ARCHIVED,
              archivedAt: now,
            },
          });

          if (withdrawnSet.has(st.id)) {
            await tx.studentProfile.update({
              where: { id: st.id },
              data: { status: StudentStatus.WITHDRAWN, classroomId: null },
            });
            continue;
          }

          if (holdSet.has(st.id)) {
            await tx.studentProfile.update({
              where: { id: st.id },
              data: { status: StudentStatus.ON_HOLD, classroomId: null },
            });
            continue;
          }

          if (repeatSet.has(st.id) || supplementarySet.has(st.id)) {
            const nextStatus = supplementarySet.has(st.id)
              ? StudentStatus.SUPPLEMENTARY
              : StudentStatus.REPEATING;
            const targetRoomId = oldToNewRoom.get(st.classroom.id) ?? null;
            await tx.studentProfile.update({
              where: { id: st.id },
              data: {
                classroomId: targetRoomId,
                status: nextStatus,
                enrollmentType: 'REPEATING',
              },
            });
            await tx.studentEnrollment.upsert({
              where: {
                studentProfileId_academicYearId: {
                  studentProfileId: st.id,
                  academicYearId: newYear.id,
                },
              },
              update: { classroomId: targetRoomId, status: nextStatus },
              create: {
                schoolId,
                studentProfileId: st.id,
                academicYearId: newYear.id,
                classroomId: targetRoomId,
                status: nextStatus,
              },
            });
            repeatedCount++;
            continue;
          }

          const currentGradeIdx = grades.findIndex((g) => g.id === st.classroom!.gradeId);
          const nextGrade =
            currentGradeIdx >= 0 && currentGradeIdx + 1 < grades.length
              ? grades[currentGradeIdx + 1]
              : null;

          if (!nextGrade) {
            await tx.studentProfile.update({
              where: { id: st.id },
              data: {
                status: StudentStatus.GRADUATED,
                graduatedYear: sourceYear.name,
                classroomId: null,
              },
            });
            await tx.studentEnrollment.upsert({
              where: {
                studentProfileId_academicYearId: {
                  studentProfileId: st.id,
                  academicYearId: sourceYear.id,
                },
              },
              update: { status: StudentStatus.GRADUATED },
              create: {
                schoolId,
                studentProfileId: st.id,
                academicYearId: sourceYear.id,
                classroomId: st.classroom.id,
                status: StudentStatus.GRADUATED,
              },
            });
            graduatedCount++;
          } else {
            const preferredRoomId =
              byGradeAndName.get(`${nextGrade.id}::${st.classroom.name}`) ??
              firstRoomByGrade.get(nextGrade.id) ??
              null;
            const gradeRooms = roomsByGrade.get(nextGrade.id) || [];
            let targetRoomId = preferredRoomId;

            if (targetRoomId && policy.autoOverflowToNextSection && gradeRooms.length > 0) {
              const prefRoom = gradeRooms.find((r) => r.id === targetRoomId);
              const prefCap = prefRoom?.capacity ?? policy.defaultClassroomCapacity;
              const prefCount = newRoomCounts.get(targetRoomId) ?? 0;

              if (prefCount >= prefCap || policy.autoAssignSectionStrategy === 'BALANCED') {
                const available = gradeRooms.filter(
                  (r) => (newRoomCounts.get(r.id) ?? 0) < (r.capacity ?? policy.defaultClassroomCapacity),
                );
                if (available.length > 0) {
                  if (policy.autoAssignSectionStrategy === 'BALANCED') {
                    available.sort(
                      (a, b) => (newRoomCounts.get(a.id) ?? 0) - (newRoomCounts.get(b.id) ?? 0),
                    );
                  }
                  targetRoomId = available[0].id;
                }
              }
            }

            if (targetRoomId) {
              newRoomCounts.set(targetRoomId, (newRoomCounts.get(targetRoomId) ?? 0) + 1);
            }

            await tx.studentProfile.update({
              where: { id: st.id },
              data: { classroomId: targetRoomId, status: rolloverTargetStatus },
            });
            await tx.studentEnrollment.upsert({
              where: {
                studentProfileId_academicYearId: {
                  studentProfileId: st.id,
                  academicYearId: newYear.id,
                },
              },
              update: {
                classroomId: targetRoomId,
                status: rolloverTargetStatus,
                ...(rolloverTargetStatus === StudentStatus.CONFIRMED
                  ? { confirmedAt: now }
                  : {}),
              },
              create: {
                schoolId,
                studentProfileId: st.id,
                academicYearId: newYear.id,
                classroomId: targetRoomId,
                status: rolloverTargetStatus,
                ...(rolloverTargetStatus === StudentStatus.CONFIRMED
                  ? { confirmedAt: now }
                  : {}),
              },
            });
            promotedCount++;
          }
        }
      }

      return {
        newYear,
        classroomsCreated: oldToNewRoom.size,
        promotedCount,
        repeatedCount,
        graduatedCount,
      };
    });
  }

  async previewRolloverByGrades(schoolId: string, sourceYearId: string) {
    const [school, sourceClassrooms] = await Promise.all([
      this.prisma.school.findUnique({
        where: { id: schoolId },
        select: { studentPolicyConfig: true },
      }),
      this.prisma.classroom.findMany({
        where: { schoolId, academicYearId: sourceYearId },
        include: { grade: true },
      }),
    ]);

    const policy = normalizeStudentPolicyConfig(school?.studentPolicyConfig);
    const roomIds = sourceClassrooms.map((c) => c.id);
    if (roomIds.length === 0) {
      return {
        threshold: policy.autoRolloverPassThreshold,
        autoRolloverByGrades: policy.autoRolloverByGrades,
        students: [],
      };
    }

    const students = await this.prisma.studentProfile.findMany({
      where: {
        schoolId,
        status: { in: [StudentStatus.ACTIVE, StudentStatus.CONFIRMED] },
        classroomId: { in: roomIds },
      },
      include: {
        user: { select: { fullName: true } },
        classroom: { include: { grade: true } },
        examGrades: { select: { score: true, maxScore: true } },
      },
    });

    const items = students.map((st) => {
      const grades = st.examGrades || [];
      let averagePercent: number | null = null;
      if (grades.length > 0) {
        const sumScore = grades.reduce((s, g) => s + Number(g.score || 0), 0);
        const sumMax = grades.reduce((s, g) => s + Number(g.maxScore || 0), 0);
        if (sumMax > 0) {
          averagePercent = Math.round((sumScore / sumMax) * 1000) / 10;
        }
      }

      let suggestedDecision: 'PROMOTED' | 'REPEATING' | 'SUPPLEMENTARY' = 'PROMOTED';
      if (policy.autoRolloverByGrades && averagePercent !== null) {
        if (averagePercent < policy.autoRolloverPassThreshold) {
          suggestedDecision =
            averagePercent >= policy.autoRolloverPassThreshold - 10
              ? 'SUPPLEMENTARY'
              : 'REPEATING';
        }
      }

      return {
        studentProfileId: st.id,
        fullName: st.user.fullName,
        classroomId: st.classroomId,
        classroomName: st.classroom?.name || '',
        gradeName: st.classroom?.grade.name || '',
        gradesCount: grades.length,
        averagePercent,
        suggestedDecision,
      };
    });

    return {
      threshold: policy.autoRolloverPassThreshold,
      autoRolloverByGrades: policy.autoRolloverByGrades,
      students: items,
    };
  }

  private async resolveAvailableClassroomId(params: {
    schoolId: string;
    preferredClassroomId?: string | null;
    gradeId?: string;
    academicYearId?: string;
    allowOverflow?: boolean;
  }): Promise<{
    classroomId: string | null;
    overflowed: boolean;
    classroomName: string | null;
  }> {
    const { schoolId, preferredClassroomId, gradeId, academicYearId, allowOverflow = true } = params;

    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { studentPolicyConfig: true },
    });
    const policy = normalizeStudentPolicyConfig(school?.studentPolicyConfig);

    let targetGradeId = gradeId;
    let targetYearId = academicYearId;
    let preferredRoom: {
      id: string;
      name: string;
      gradeId: string;
      academicYearId: string;
      capacity: number | null;
      _count: { students: number };
    } | null = null;

    if (preferredClassroomId) {
      preferredRoom = await this.prisma.classroom.findFirst({
        where: { id: preferredClassroomId, schoolId },
        include: { _count: { select: { students: true } } },
      });
      if (!preferredRoom) {
        throw new BadRequestException('Invalid classroomId for this school');
      }
      targetGradeId = preferredRoom.gradeId;
      targetYearId = preferredRoom.academicYearId;

      const prefCap = preferredRoom.capacity ?? policy.defaultClassroomCapacity;
      if (
        !allowOverflow ||
        !policy.autoOverflowToNextSection ||
        preferredRoom._count.students < prefCap
      ) {
        return {
          classroomId: preferredRoom.id,
          overflowed: false,
          classroomName: preferredRoom.name,
        };
      }
    }

    if (!targetGradeId) {
      return { classroomId: preferredClassroomId || null, overflowed: false, classroomName: null };
    }

    if (!targetYearId) {
      const currentYear = await this.prisma.academicYear.findFirst({
        where: { schoolId, isCurrent: true },
        select: { id: true },
      });
      targetYearId = currentYear?.id;
    }

    const siblings = await this.prisma.classroom.findMany({
      where: {
        schoolId,
        gradeId: targetGradeId,
        ...(targetYearId ? { academicYearId: targetYearId } : {}),
      },
      include: { _count: { select: { students: true } } },
      orderBy: { name: 'asc' },
    });

    if (siblings.length === 0) {
      return {
        classroomId: preferredRoom?.id || null,
        overflowed: false,
        classroomName: preferredRoom?.name || null,
      };
    }

    const available = siblings.filter(
      (r) => r._count.students < (r.capacity ?? policy.defaultClassroomCapacity),
    );

    let chosen = siblings[0];
    if (available.length > 0) {
      if (policy.autoAssignSectionStrategy === 'BALANCED') {
        available.sort((a, b) => a._count.students - b._count.students);
      }
      chosen = available[0];
    } else {
      const sorted = [...siblings].sort((a, b) => a._count.students - b._count.students);
      chosen = sorted[0];
    }

    return {
      classroomId: chosen.id,
      overflowed: Boolean(preferredRoom && chosen.id !== preferredRoom.id),
      classroomName: chosen.name,
    };
  }

  async autoAssignUnassignedStudents(schoolId: string, dto: AutoAssignClassroomsDto) {
    const [school, currentYear] = await Promise.all([
      this.prisma.school.findUnique({
        where: { id: schoolId },
        select: { studentPolicyConfig: true },
      }),
      this.prisma.academicYear.findFirst({
        where: { schoolId, ...(dto.academicYearId ? { id: dto.academicYearId } : { isCurrent: true }) },
      }),
    ]);

    if (!currentYear) {
      throw new BadRequestException('No active academic year found for auto-assignment');
    }

    const policy = normalizeStudentPolicyConfig(school?.studentPolicyConfig);
    const targetRooms = await this.prisma.classroom.findMany({
      where: {
        schoolId,
        academicYearId: currentYear.id,
        ...(dto.gradeId ? { gradeId: dto.gradeId } : {}),
      },
      include: { _count: { select: { students: true } } },
      orderBy: { name: 'asc' },
    });

    if (targetRooms.length === 0) {
      return { assignedCount: 0, message: 'No classrooms available in target scope' };
    }

    const unassigned = await this.prisma.studentProfile.findMany({
      where: {
        schoolId,
        classroomId: null,
        status: { in: [StudentStatus.ACTIVE, StudentStatus.CONFIRMED] },
      },
      orderBy: { id: 'asc' },
    });

    const roomCounts = new Map<string, number>(
      targetRooms.map((r) => [r.id, r._count.students]),
    );
    let assignedCount = 0;

    for (const st of unassigned) {
      const available = targetRooms.filter(
        (r) => (roomCounts.get(r.id) ?? 0) < (r.capacity ?? policy.defaultClassroomCapacity),
      );
      if (available.length === 0) break;

      if (policy.autoAssignSectionStrategy === 'BALANCED') {
        available.sort((a, b) => (roomCounts.get(a.id) ?? 0) - (roomCounts.get(b.id) ?? 0));
      }
      const chosen = available[0];
      await this.prisma.studentProfile.update({
        where: { id: st.id },
        data: { classroomId: chosen.id },
      });
      roomCounts.set(chosen.id, (roomCounts.get(chosen.id) ?? 0) + 1);
      assignedCount++;
    }

    return { assignedCount };
  }

  async createGrade(schoolId: string, dto: CreateGradeDto) {
    return this.prisma.grade.create({
      data: {
        schoolId,
        name: dto.name.trim(),
        order: dto.order ?? 0,
      },
    });
  }

  async createClassroom(schoolId: string, dto: CreateClassroomDto) {
    const [grade, year] = await Promise.all([
      this.prisma.grade.findFirst({ where: { id: dto.gradeId, schoolId } }),
      this.prisma.academicYear.findFirst({ where: { id: dto.academicYearId, schoolId } }),
    ]);

    if (!grade || !year) {
      throw new BadRequestException('Invalid gradeId or academicYearId for this school');
    }

    return this.prisma.classroom.create({
      data: {
        schoolId,
        name: dto.name.trim(),
        gradeId: dto.gradeId,
        academicYearId: dto.academicYearId,
        capacity: dto.capacity ?? null,
        homeroomTeacherId: dto.homeroomTeacherId || null,
        homeroomTeacherName: dto.homeroomTeacherName?.trim() || null,
      },
      include: { grade: true, academicYear: true },
    });
  }

  async updateClassroom(
    schoolId: string,
    classroomId: string,
    dto: UpdateClassroomDto,
  ) {
    const existing = await this.prisma.classroom.findFirst({
      where: { id: classroomId, schoolId },
    });
    if (!existing) {
      throw new NotFoundException('Classroom not found in this school');
    }
    return this.prisma.classroom.update({
      where: { id: classroomId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.gradeId !== undefined ? { gradeId: dto.gradeId } : {}),
        ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
        ...(dto.homeroomTeacherId !== undefined
          ? { homeroomTeacherId: dto.homeroomTeacherId || null }
          : {}),
        ...(dto.homeroomTeacherName !== undefined
          ? { homeroomTeacherName: dto.homeroomTeacherName?.trim() || null }
          : {}),
      },
      include: { grade: true, academicYear: true },
    });
  }

  async deleteClassroom(schoolId: string, classroomId: string) {
    await this.prisma.classroom.deleteMany({
      where: { id: classroomId, schoolId },
    });
    return { success: true };
  }

  async listStaff(schoolId: string) {
    return this.prisma.schoolMembership.findMany({
      where: {
        schoolId,
        OR: [
          {
            roles: {
              some: {
                role: {
                  in: [
                    SchoolRole.SCHOOL_ADMIN,
                    SchoolRole.VICE_PRINCIPAL,
                    SchoolRole.SUPERVISOR,
                    SchoolRole.TEACHER,
                  ],
                },
              },
            },
          },
          {
            customRoles: {
              some: {},
            },
          },
        ],
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            isActive: true,
          },
        },
        roles: true,
        customRoles: {
          include: {
            customRole: {
              select: {
                id: true,
                key: true,
                nameAr: true,
                nameEn: true,
                color: true,
              },
            },
          },
        },
        supervisorScopes: { include: { grade: true, classroom: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async assertCanDelegateStaffConfiguration(
    tx: Prisma.TransactionClient,
    schoolId: string,
    resultingRoles: SchoolRole[],
    resultingCustomRoleIds: string[],
    actorScope?: {
      userId?: string;
      schoolRoles: SchoolRole[];
      schoolPermissions: string[];
    },
    supervisorInput?: {
      allClassrooms?: boolean;
      gradeIds?: string[];
      classroomIds?: string[];
    },
  ): Promise<string[]> {
    if (
      !actorScope ||
      !Array.isArray(actorScope.schoolRoles) ||
      !Array.isArray(actorScope.schoolPermissions)
    ) {
      throw new ForbiddenException('Missing authorization context');
    }

    const uniqueCustomRoleIds = Array.from(new Set(resultingCustomRoleIds));
    const customRoles =
      uniqueCustomRoleIds.length > 0
        ? await tx.customRole.findMany({
            where: { id: { in: uniqueCustomRoleIds }, schoolId, isActive: true },
            select: { id: true, isActive: true, permissions: true },
          })
        : [];

    if (customRoles.length !== uniqueCustomRoleIds.length) {
      throw new BadRequestException(
        'One or more customRoleIds are invalid, inactive, or belong to another school',
      );
    }

    const isSchoolAdmin = actorScope.schoolRoles.includes(SchoolRole.SCHOOL_ADMIN);
    if (
      !isSchoolAdmin &&
      resultingRoles.some(
        (role) =>
          role === SchoolRole.SCHOOL_ADMIN || role === SchoolRole.VICE_PRINCIPAL,
      )
    ) {
      throw new ForbiddenException(
        'Only School Admin can assign SCHOOL_ADMIN or VICE_PRINCIPAL roles',
      );
    }

    if (!isSchoolAdmin) {
      const resultingEffectivePermissions = resolveEffectivePermissions(
        resultingRoles,
        customRoles,
      );
      const heldPermissions = new Set(actorScope.schoolPermissions);
      const unauthorized = resultingEffectivePermissions.filter(
        (p) => !heldPermissions.has(p),
      );
      if (unauthorized.length > 0) {
        throw new ForbiddenException(
          `Cannot delegate permissions you do not hold: ${unauthorized.join(', ')}`,
        );
      }
    }

    if (resultingRoles.includes(SchoolRole.SUPERVISOR) && supervisorInput) {
      const uniqueGradeIds = Array.from(new Set(supervisorInput.gradeIds ?? []));
      const uniqueClassroomIds = Array.from(
        new Set(supervisorInput.classroomIds ?? []),
      );

      if (uniqueGradeIds.length > 0) {
        const validGrades = await tx.grade.findMany({
          where: { id: { in: uniqueGradeIds }, schoolId },
          select: { id: true },
        });
        if (validGrades.length !== uniqueGradeIds.length) {
          throw new BadRequestException(
            'One or more gradeIds do not belong to this school',
          );
        }
      }

      if (uniqueClassroomIds.length > 0) {
        const validClassrooms = await tx.classroom.findMany({
          where: { id: { in: uniqueClassroomIds }, schoolId },
          select: { id: true },
        });
        if (validClassrooms.length !== uniqueClassroomIds.length) {
          throw new BadRequestException(
            'One or more classroomIds do not belong to this school',
          );
        }
      }

      if (
        !isSchoolAdmin &&
        !actorScope.schoolRoles.includes(SchoolRole.VICE_PRINCIPAL)
      ) {
        if (!actorScope.userId) {
          throw new ForbiddenException(
            'Missing actor identity for supervisor scope validation',
          );
        }
        const actorScopedRoomIds =
          await this.accessScope.getStaffScopedClassroomIds(
            schoolId,
            actorScope.userId,
            actorScope.schoolRoles,
          );
        if (actorScopedRoomIds !== null) {
          const allowedSet = new Set(actorScopedRoomIds);
          if (supervisorInput.allClassrooms) {
            throw new ForbiddenException(
              'Cannot assign all-classrooms supervisor scope beyond your own scope',
            );
          }
          for (const roomId of uniqueClassroomIds) {
            if (!allowedSet.has(roomId)) {
              throw new ForbiddenException(
                'Cannot assign supervisor classroom scope beyond your own scope',
              );
            }
          }
          if (uniqueGradeIds.length > 0) {
            const gradeRooms = await tx.classroom.findMany({
              where: { schoolId, gradeId: { in: uniqueGradeIds } },
              select: { id: true },
            });
            if (
              gradeRooms.length === 0 ||
              gradeRooms.some((room) => !allowedSet.has(room.id))
            ) {
              throw new ForbiddenException(
                'Cannot assign supervisor grade scope beyond your own scope',
              );
            }
          }
        }
      }
    }

    return uniqueCustomRoleIds;
  }

  async createStaff(
    schoolId: string,
    dto: CreateStaffDto,
    actorScope?: {
      userId?: string;
      schoolRoles: SchoolRole[];
      schoolPermissions: string[];
    },
  ) {
    const roles = Array.from(new Set(dto.roles ?? []));
    const customRoleIds = Array.from(new Set(dto.customRoleIds ?? []));
    if (roles.length === 0 && customRoleIds.length === 0) {
      throw new BadRequestException('يجب تحديد دور واحد على الأقل للموظف');
    }

    const username = dto.username.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { username } });
    if (existing) {
      throw new ConflictException('Username is already taken');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    return this.prisma.$transaction(async (tx) => {
      const validatedCustomRoleIds =
        await this.assertCanDelegateStaffConfiguration(
          tx,
          schoolId,
          roles,
          customRoleIds,
          actorScope,
          roles.includes(SchoolRole.SUPERVISOR)
            ? {
                allClassrooms: dto.allClassrooms,
                gradeIds: dto.gradeIds,
                classroomIds: dto.classroomIds,
              }
            : undefined,
        );

      const user = await tx.user.create({
        data: {
          username,
          passwordHash,
          initialPassword: null,
          fullName: dto.fullName.trim(),
          mustChangePassword: true,
        },
      });

      const membership = await tx.schoolMembership.create({
        data: {
          userId: user.id,
          schoolId,
        },
      });

      if (roles.length > 0) {
        await tx.schoolMembershipRole.createMany({
          data: roles.map((role) => ({
            membershipId: membership.id,
            role,
          })),
        });
      }

      if (validatedCustomRoleIds.length > 0) {
        await tx.schoolMembershipCustomRole.createMany({
          data: validatedCustomRoleIds.map((customRoleId) => ({
            membershipId: membership.id,
            customRoleId,
          })),
        });
      }

      if (roles.includes(SchoolRole.SUPERVISOR)) {
        if (dto.allClassrooms) {
          await tx.supervisorScope.create({
            data: { membershipId: membership.id, allClassrooms: true },
          });
        } else {
          const scopeRows: Array<{
            membershipId: string;
            gradeId?: string;
            classroomId?: string;
          }> = [];
          for (const gradeId of Array.from(new Set(dto.gradeIds || []))) {
            scopeRows.push({ membershipId: membership.id, gradeId });
          }
          for (const classroomId of Array.from(new Set(dto.classroomIds || []))) {
            scopeRows.push({ membershipId: membership.id, classroomId });
          }
          if (scopeRows.length > 0) {
            await tx.supervisorScope.createMany({ data: scopeRows });
          }
        }
      }

      return {
        membershipId: membership.id,
        user: { id: user.id, username: user.username, fullName: user.fullName },
        roles,
        customRoleIds: validatedCustomRoleIds,
      };
    });
  }

  async listParents(schoolId: string) {
    const memberships = await this.prisma.schoolMembership.findMany({
      where: {
        schoolId,
        roles: { some: { role: SchoolRole.PARENT } },
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            isActive: true,
            parentLinks: {
              where: { schoolId },
              include: {
                studentProfile: {
                  include: {
                    user: { select: { fullName: true } },
                    classroom: { include: { grade: true } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return memberships.map((m) => ({
      membershipId: m.id,
      userId: m.user.id,
      username: m.user.username,
      fullName: m.user.fullName,
      isActive: m.user.isActive && m.isActive,
      children: m.user.parentLinks.map((l) => ({
        studentProfileId: l.studentProfile.id,
        fullName: l.studentProfile.user.fullName,
        academicCode: l.studentProfile.academicCode,
        relation: l.relation,
        classroom: l.studentProfile.classroom
          ? `${l.studentProfile.classroom.grade.name} — ${l.studentProfile.classroom.name}`
          : null,
      })),
    }));
  }

  async resetParentPassword(
    schoolId: string,
    parentUserId: string,
    dto?: ResetStudentPasswordDto,
    actorUserId?: string,
  ) {
    const membership = await this.prisma.schoolMembership.findFirst({
      where: {
        schoolId,
        userId: parentUserId,
        roles: { some: { role: SchoolRole.PARENT } },
      },
      include: { user: { select: { id: true, username: true } } },
    });
    if (!membership) {
      throw new NotFoundException('Parent not found in this school');
    }

    const newPassword =
      dto?.newPassword?.trim() || randomBytes(4).toString('hex');
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.prisma.user.update({
      where: { id: membership.userId },
      data: {
        passwordHash,
        initialPassword: null,
        mustChangePassword: true,
        tokenVersion: { increment: 1 },
      },
    });

    notifyUsersRevoked([membership.userId]);

    if (actorUserId) {
      await this.auditLog.log({
        schoolId,
        actorUserId,
        action: 'USER_PASSWORD_RESET',
        entityType: 'User',
        entityId: membership.userId,
        metadata: { targetRole: SchoolRole.PARENT },
      });
    }

    return {
      username: membership.user.username,
      newPassword,
    };
  }

  private async buildStudentWhereClause(
    schoolId: string,
    userId: string | undefined,
    schoolRoles: SchoolRole[],
    query?: {
      classroomId?: string;
      status?: StudentStatus;
      search?: string;
      filters?: CustomFieldFilterInput[];
    },
  ): Promise<Prisma.StudentProfileWhereInput> {
    const scopedRoomIds = userId
      ? await this.accessScope.getStaffScopedClassroomIds(
          schoolId,
          userId,
          schoolRoles,
        )
      : null;

    if (
      query?.classroomId &&
      scopedRoomIds !== null &&
      !scopedRoomIds.includes(query.classroomId)
    ) {
      return { schoolId, id: '__forbidden_none__' };
    }

    let filteredIds = query?.filters?.length
      ? await this.customFieldsService.filterStudentIdsByCustomFields(
          schoolId,
          schoolRoles,
          query.filters,
          query.classroomId ? [query.classroomId] : scopedRoomIds,
          scopedRoomIds !== null ? StudentStatus.ACTIVE : query.status,
        )
      : null;

    const search = query?.search?.trim();
    let searchIds: string[] | null = null;
    if (search) {
      searchIds = await findMatchingStudentIdsByArabicSearch(
        this.prisma,
        schoolId,
        search,
      );
      if (filteredIds !== null) {
        const searchSet = new Set(searchIds);
        filteredIds = filteredIds.filter((id) => searchSet.has(id));
      } else {
        filteredIds = searchIds;
      }
    }

    return {
      schoolId,
      ...(scopedRoomIds !== null
        ? {
            status: StudentStatus.ACTIVE,
            classroomId: query?.classroomId
              ? query.classroomId
              : { in: scopedRoomIds },
          }
        : {
            ...(query?.classroomId ? { classroomId: query.classroomId } : {}),
            ...(query?.status ? { status: query.status } : {}),
          }),
      ...(filteredIds !== null ? { id: { in: filteredIds } } : {}),
    };
  }

  private sanitizeStudentRecord<
    T extends {
      initialPassword?: unknown;
      customFields?: unknown;
      birthDate?: unknown;
      district?: unknown;
      address?: unknown;
      guardianPhone?: unknown;
      studentPhone?: unknown;
    },
  >(
    student: T,
    customFieldDefs: Array<{ key: string; visibility: CustomFieldVisibility }>,
    actorRoles: SchoolRole[],
  ) {
    const { initialPassword: _omitInitialPassword, ...safeStudent } = student;
    const sanitizedCustomFields =
      this.customFieldsService.sanitizeCustomFieldsForRoles(
        customFieldDefs,
        student.customFields,
        actorRoles,
      );

    if (!this.accessScope.isAdminOrVP(actorRoles)) {
      const {
        birthDate: _omitBirthDate,
        district: _omitDistrict,
        address: _omitAddress,
        guardianPhone: _omitGuardianPhone,
        studentPhone: _omitStudentPhone,
        ...nonSensitiveStudent
      } = safeStudent;
      return {
        ...nonSensitiveStudent,
        customFields: sanitizedCustomFields,
      };
    }

    return {
      ...safeStudent,
      customFields: sanitizedCustomFields,
    };
  }

  private async getStudentCustomFieldVisibilityDefs(schoolId: string) {
    return this.prisma.customFieldDefinition.findMany({
      where: { schoolId, entityType: CustomFieldEntity.STUDENT, isActive: true },
      select: { key: true, visibility: true },
    });
  }

  async listStudents(
    schoolId: string,
    userId?: string,
    schoolRoles: SchoolRole[] = [SchoolRole.SCHOOL_ADMIN],
    query?: {
      classroomId?: string;
      status?: StudentStatus;
      search?: string;
      filters?: CustomFieldFilterInput[];
      page?: number;
      limit?: number;
      paginated?: boolean;
    },
  ) {
    const take = Math.min(Math.max(query?.limit ?? 500, 1), 500);
    const page = Math.max(query?.page ?? 1, 1);
    const skip = query?.paginated ? (page - 1) * take : 0;

    const search = query?.search?.trim();
    let where: Prisma.StudentProfileWhereInput;
    let totalOverride: number | null = null;
    let skipInPrisma = skip;
    let takeInPrisma = take;

    if (search) {
      const scopedRoomIds = userId
        ? await this.accessScope.getStaffScopedClassroomIds(
            schoolId,
            userId,
            schoolRoles,
          )
        : null;
      if (
        query?.classroomId &&
        scopedRoomIds !== null &&
        !scopedRoomIds.includes(query.classroomId)
      ) {
        where = { schoolId, id: '__forbidden_none__' };
        totalOverride = 0;
      } else {
        const customFieldFilteredIds = query?.filters?.length
          ? await this.customFieldsService.filterStudentIdsByCustomFields(
              schoolId,
              schoolRoles,
              query.filters,
              query.classroomId ? [query.classroomId] : scopedRoomIds,
              scopedRoomIds !== null ? StudentStatus.ACTIVE : query.status,
            )
          : null;
        const pageResult = await searchStudentIdsPaginated(this.prisma, {
          schoolId,
          rawQuery: search,
          classroomIds: query?.classroomId ? [query.classroomId] : scopedRoomIds,
          status: scopedRoomIds !== null ? StudentStatus.ACTIVE : (query?.status ?? null),
          allowedIds: customFieldFilteredIds,
          orderBy: 'academicCode_asc',
          skip,
          take,
        });
        where = { schoolId, id: { in: pageResult.ids } };
        totalOverride = pageResult.total;
        skipInPrisma = 0;
        takeInPrisma = Math.max(pageResult.ids.length, 1);
      }
    } else {
      where = await this.buildStudentWhereClause(
        schoolId,
        userId,
        schoolRoles,
        query,
      );
    }

    const [students, customFieldDefs, countedTotal] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where,
        include: {
          user: { select: { id: true, username: true, fullName: true, isActive: true } },
          classroom: { include: { grade: true } },
          enrollments: {
            include: {
              academicYear: true,
              classroom: { include: { grade: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
          parentLinks: {
            include: {
              parentUser: { select: { id: true, username: true, fullName: true } },
            },
          },
        },
        orderBy: [{ academicCode: 'asc' }, { id: 'asc' }],
        take: takeInPrisma,
        skip: skipInPrisma,
      }),
      this.prisma.customFieldDefinition.findMany({
        where: { schoolId, entityType: CustomFieldEntity.STUDENT, isActive: true },
        select: { key: true, visibility: true },
      }),
      totalOverride !== null
        ? Promise.resolve(totalOverride)
        : query?.paginated
          ? this.prisma.studentProfile.count({ where })
          : Promise.resolve(0),
    ]);
    const total = countedTotal;

    const mapped = students.map((s) =>
      this.sanitizeStudentRecord(s, customFieldDefs, schoolRoles),
    );

    if (query?.paginated) {
      return { items: mapped, total, page, limit: take };
    }
    return mapped;
  }

  async createStudent(
    schoolId: string,
    dto: CreateStudentDto,
    actorUserId?: string,
    actorRoles: SchoolRole[] = [SchoolRole.SCHOOL_ADMIN],
    transaction?: Prisma.TransactionClient,
    spreadsheet = false,
  ) {
    const school = await this.prisma.school.findUnique({ where: { id: schoolId } });
    if (!school) {
      throw new NotFoundException('School not found');
    }

    let resolvedClassroomId: string | null = dto.classroomId || null;
    if (dto.classroomId || dto.gradeId) {
      const resolved = await this.resolveAvailableClassroomId({
        schoolId,
        preferredClassroomId: dto.classroomId,
        gradeId: dto.gradeId,
        allowOverflow: true,
      });
      resolvedClassroomId = resolved.classroomId;
    }

    await this.customFieldsService.validateRequiredCoreOverrides(
      schoolId,
      CustomFieldEntity.STUDENT,
      {
        birthDate: dto.birthDate,
        district: dto.district,
        address: dto.address,
        guardianPhone: dto.guardianPhone,
        studentPhone: dto.studentPhone,
      },
    );

    const normalizedCustomFields =
      await this.customFieldsService.validateAndNormalizeValues(
        schoolId,
        CustomFieldEntity.STUDENT,
        dto.customFields,
        { isCreate: true, actorRoles, spreadsheet },
      );

    const suffix = randomBytes(3).toString('hex').toUpperCase();
    const academicCode = dto.academicCode?.trim() || `STU-${suffix}`;
    const username = `${school.code.toLowerCase()}_${academicCode.toLowerCase()}`.replace(
      /[^a-z0-9_]/g,
      '',
    );
    const tempPassword = randomBytes(4).toString('hex');
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const parentInviteCode = `PAR-${randomBytes(3).toString('hex').toUpperCase()}`;

    const persist = async (tx: Prisma.TransactionClient) => {
      const user = await tx.user.create({
        data: {
          username,
          passwordHash,
          initialPassword: null,
          fullName: dto.fullName.trim(),
          mustChangePassword: true,
        },
      });

      const membership = await tx.schoolMembership.create({
        data: {
          userId: user.id,
          schoolId,
        },
      });

      await tx.schoolMembershipRole.create({
        data: {
          membershipId: membership.id,
          role: SchoolRole.STUDENT,
        },
      });

      const enrollmentConfig = normalizeEnrollmentConfig(school.enrollmentConfig);
      const initialStatus: StudentStatus =
        dto.status ?? (enrollmentConfig.defaultNewStudentStatus as StudentStatus);
      const now = new Date();

      const profile = await tx.studentProfile.create({
        data: {
          schoolId,
          userId: user.id,
          academicCode,
          classroomId: resolvedClassroomId,
          parentInviteCode,
          inviteMaxUses: dto.inviteMaxUses ?? 2,
          initialPassword: null,
          status: initialStatus,
          birthDate: dto.birthDate?.trim() || null,
          district: dto.district?.trim() || null,
          address: dto.address?.trim() || null,
          studentPhone: dto.studentPhone?.trim() || null,
          guardianPhone: dto.guardianPhone?.trim() || null,
          enrollmentNumber: dto.enrollmentNumber?.trim() || null,
          genderTrack: dto.genderTrack?.trim() || null,
          studyMode: dto.studyMode?.trim() || 'REGULAR',
          enrollmentType: dto.enrollmentType?.trim() || 'NEW',
          seatBookedPaid: Boolean(dto.seatBookedPaid),
          scholarshipJson: dto.scholarshipJson
            ? (dto.scholarshipJson as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          customFields: normalizedCustomFields
            ? (normalizedCustomFields as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
        include: {
          classroom: { include: { grade: true } },
        },
      });

      const currentYear = await tx.academicYear.findFirst({
        where: { schoolId, isCurrent: true },
        select: { id: true },
      });
      if (currentYear) {
        await tx.studentEnrollment.create({
          data: {
            schoolId,
            studentProfileId: profile.id,
            academicYearId: currentYear.id,
            classroomId: dto.classroomId || null,
            status: initialStatus,
            ...(initialStatus === StudentStatus.CONFIRMED ? { confirmedAt: now } : {}),
            ...(initialStatus === StudentStatus.ACTIVE
              ? { confirmedAt: now, activatedAt: now }
              : {}),
          },
        });
      }

      if (dto.withReservationFee) {
        const feeAmount =
          dto.reservationFeeAmount !== undefined
            ? dto.reservationFeeAmount
            : enrollmentConfig.reservationFeeAmount;
        if (feeAmount > 0) {
          await tx.feeInvoice.create({
            data: {
              schoolId,
              studentProfileId: profile.id,
              title: 'رسوم حجز مقعد',
              amount: feeAmount,
              dueDate: now,
              status: InvoiceStatus.PENDING,
            },
          });
        }
      } else if (dto.registrationFeeAmount && dto.registrationFeeAmount > 0) {
        await tx.feeInvoice.create({
          data: {
            schoolId,
            studentProfileId: profile.id,
            title: 'رسوم التسجيل والحجز',
            amount: dto.registrationFeeAmount,
            dueDate: new Date(),
            status: dto.seatBookedPaid ? InvoiceStatus.PAID : InvoiceStatus.PENDING,
          },
        });
      }
      return { user, profile };
    };
    const student = transaction
      ? await persist(transaction)
      : await this.prisma.$transaction(persist);

    if (actorUserId) {
      await this.auditLog.log({
        schoolId,
        actorUserId,
        action: 'STUDENT_CREATED',
        entityType: 'StudentProfile',
        entityId: student.profile.id,
        metadata: {
          customFieldKeys: normalizedCustomFields
            ? Object.keys(normalizedCustomFields)
            : [],
        },
      });
    }

    return {
      studentProfileId: student.profile.id,
      fullName: student.user.fullName,
      academicCode: student.profile.academicCode,
      classroom: student.profile.classroom,
      credentials: {
        username: student.user.username,
        temporaryPassword: tempPassword,
      },
      parentInviteCode: student.profile.parentInviteCode,
    };
  }

  async updateStudent(
    schoolId: string,
    studentProfileId: string,
    dto: UpdateStudentDto,
    actorUserId?: string,
    actorRoles: SchoolRole[] = [SchoolRole.SCHOOL_ADMIN],
  ) {
    if (
      !this.accessScope.isAdminOrVP(actorRoles) &&
      (dto.birthDate !== undefined ||
        dto.district !== undefined ||
        dto.address !== undefined ||
        dto.guardianPhone !== undefined ||
        dto.studentPhone !== undefined)
    ) {
      throw new ForbiddenException(
        'Only School Admin or Vice Principal can modify sensitive student contact or identity fields',
      );
    }

    if (actorUserId) {
      await this.accessScope.assertCanAccessStudent(
        schoolId,
        actorUserId,
        actorRoles,
        studentProfileId,
      );
      if (dto.classroomId) {
        await this.accessScope.assertCanAccessStaffClassroom(
          schoolId,
          actorUserId,
          actorRoles,
          dto.classroomId,
        );
      }
    }

    let targetClassroomId = dto.classroomId;
    let overflowedToClassroomName: string | null = null;
    if (dto.classroomId) {
      const resolved = await this.resolveAvailableClassroomId({
        schoolId,
        preferredClassroomId: dto.classroomId,
        allowOverflow: dto.allowOverflow !== false,
      });
      targetClassroomId = resolved.classroomId;
      if (resolved.overflowed) {
        overflowedToClassroomName = resolved.classroomName;
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Lock the row inside transaction to prevent concurrent JSON lost-updates
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          userId: string;
          version: number;
          customFields: unknown;
          birthDate: string | null;
          district: string | null;
          address: string | null;
          studentPhone: string | null;
          guardianPhone: string | null;
        }>
      >`SELECT id, "userId", version, "customFields", "birthDate", district, address, "studentPhone", "guardianPhone" FROM "StudentProfile" WHERE id = ${studentProfileId} AND "schoolId" = ${schoolId} FOR UPDATE`;

      const profile = lockedRows[0];
      if (!profile) {
        throw new NotFoundException('Student not found in this school');
      }

      if (
        dto.expectedVersion !== undefined &&
        profile.version !== dto.expectedVersion
      ) {
        throw new ConflictException(
          'Student record was modified concurrently; please refresh and retry',
        );
      }

      await this.customFieldsService.validateRequiredCoreOverrides(
        schoolId,
        CustomFieldEntity.STUDENT,
        {
          birthDate:
            dto.birthDate !== undefined ? dto.birthDate : profile.birthDate,
          district:
            dto.district !== undefined ? dto.district : profile.district,
          address: dto.address !== undefined ? dto.address : profile.address,
          guardianPhone:
            dto.guardianPhone !== undefined
              ? dto.guardianPhone
              : profile.guardianPhone,
          studentPhone:
            dto.studentPhone !== undefined
              ? dto.studentPhone
              : profile.studentPhone,
        },
      );

      let parsedExisting: Record<string, unknown> | null = null;
      if (profile.customFields) {
        if (typeof profile.customFields === 'string') {
          try {
            parsedExisting = JSON.parse(profile.customFields) as Record<
              string,
              unknown
            >;
          } catch {
            parsedExisting = null;
          }
        } else if (
          typeof profile.customFields === 'object' &&
          !Array.isArray(profile.customFields)
        ) {
          parsedExisting = profile.customFields as Record<string, unknown>;
        }
      }

      const normalizedCustomFields =
        dto.customFields !== undefined
          ? await this.customFieldsService.validateAndNormalizeValues(
              schoolId,
              CustomFieldEntity.STUDENT,
              dto.customFields,
              { isCreate: false, existing: parsedExisting, actorRoles },
            )
          : undefined;

      if (dto.fullName !== undefined || dto.isActive !== undefined) {
        await tx.user.update({
          where: { id: profile.userId },
          data: {
            ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
            ...(dto.isActive === false ? { tokenVersion: { increment: 1 } } : {}),
          },
        });
      }

      return tx.studentProfile.update({
        where: { id: studentProfileId },
        data: {
          ...(targetClassroomId !== undefined ? { classroomId: targetClassroomId } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.graduatedYear !== undefined
            ? { graduatedYear: dto.graduatedYear?.trim() || null }
            : {}),
          ...(dto.birthDate !== undefined ? { birthDate: dto.birthDate?.trim() || null } : {}),
          ...(dto.district !== undefined ? { district: dto.district?.trim() || null } : {}),
          ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
          ...(dto.studentPhone !== undefined ? { studentPhone: dto.studentPhone?.trim() || null } : {}),
          ...(dto.guardianPhone !== undefined ? { guardianPhone: dto.guardianPhone?.trim() || null } : {}),
          ...(dto.enrollmentNumber !== undefined
            ? { enrollmentNumber: dto.enrollmentNumber?.trim() || null }
            : {}),
          ...(dto.genderTrack !== undefined
            ? { genderTrack: dto.genderTrack?.trim() || null }
            : {}),
          ...(dto.studyMode !== undefined
            ? { studyMode: dto.studyMode?.trim() || null }
            : {}),
          ...(dto.enrollmentType !== undefined
            ? { enrollmentType: dto.enrollmentType?.trim() || null }
            : {}),
          ...(dto.seatBookedPaid !== undefined
            ? { seatBookedPaid: dto.seatBookedPaid }
            : {}),
          ...(dto.scholarshipJson !== undefined
            ? {
                scholarshipJson: dto.scholarshipJson
                  ? (dto.scholarshipJson as Prisma.InputJsonValue)
                  : Prisma.JsonNull,
              }
            : {}),
          ...(normalizedCustomFields !== undefined
            ? {
                customFields: normalizedCustomFields
                  ? (normalizedCustomFields as Prisma.InputJsonValue)
                  : Prisma.JsonNull,
              }
            : {}),
          version: { increment: 1 },
        },
        include: {
          user: { select: { id: true, username: true, fullName: true, isActive: true } },
          classroom: { include: { grade: true } },
        },
      });
    });

    if (dto.isActive === false) {
      notifyUsersRevoked([updated.user.id]);
    }

    if (actorUserId && dto.customFields !== undefined) {
      await this.auditLog.log({
        schoolId,
        actorUserId,
        action: 'STUDENT_CUSTOM_FIELDS_UPDATED',
        entityType: 'StudentProfile',
        entityId: studentProfileId,
        metadata: {
          updatedKeys: dto.customFields ? Object.keys(dto.customFields) : [],
          version: updated.version,
        },
      });
    }

    const customFieldDefs = await this.getStudentCustomFieldVisibilityDefs(schoolId);
    const sanitized = this.sanitizeStudentRecord(
      updated,
      customFieldDefs,
      actorRoles,
    );

    return {
      ...sanitized,
      ...(overflowedToClassroomName ? { overflowedToClassroomName } : {}),
    };
  }

  async updateStudentLifecycle(
    schoolId: string,
    studentProfileId: string,
    dto: UpdateStudentLifecycleDto,
    actorUserId?: string,
    actorRoles: SchoolRole[] = [SchoolRole.SCHOOL_ADMIN],
  ) {
    if (actorUserId) {
      await this.accessScope.assertCanAccessStudent(
        schoolId,
        actorUserId,
        actorRoles,
        studentProfileId,
      );
      if (dto.classroomId) {
        await this.accessScope.assertCanAccessStaffClassroom(
          schoolId,
          actorUserId,
          actorRoles,
          dto.classroomId,
        );
      }
    }

    const existing = await this.prisma.studentProfile.findFirst({
      where: { id: studentProfileId, schoolId },
      select: { id: true, status: true, classroomId: true },
    });
    if (!existing) {
      throw new NotFoundException('Student not found in this school');
    }

    if (dto.classroomId) {
      const room = await this.prisma.classroom.findFirst({
        where: { id: dto.classroomId, schoolId },
        select: { id: true },
      });
      if (!room) {
        throw new BadRequestException('Invalid classroomId for this school');
      }
    }

    const now = new Date();
    const nextClassroomId =
      dto.classroomId !== undefined ? dto.classroomId : existing.classroomId;

    const updated = await this.prisma.$transaction(async (tx) => {
      const profile = await tx.studentProfile.update({
        where: { id: studentProfileId },
        data: {
          status: dto.status,
          ...(dto.classroomId !== undefined ? { classroomId: dto.classroomId } : {}),
          ...(dto.exitReason !== undefined
            ? { exitReason: dto.exitReason?.trim() || null }
            : {}),
          ...(dto.responsiveness !== undefined
            ? { responsiveness: dto.responsiveness?.trim() || null }
            : {}),
          ...(dto.certificateCollected !== undefined
            ? { certificateCollected: dto.certificateCollected }
            : {}),
          ...(dto.statusNote !== undefined
            ? { statusNote: dto.statusNote?.trim() || null }
            : {}),
          ...(dto.graduatedYear !== undefined
            ? { graduatedYear: dto.graduatedYear?.trim() || null }
            : {}),
        },
        include: {
          user: { select: { id: true, username: true, fullName: true } },
          classroom: { include: { grade: true } },
        },
      });

      const currentYear = await tx.academicYear.findFirst({
        where: { schoolId, isCurrent: true },
        select: { id: true },
      });

      if (currentYear) {
        await tx.studentEnrollment.upsert({
          where: {
            studentProfileId_academicYearId: {
              studentProfileId,
              academicYearId: currentYear.id,
            },
          },
          update: {
            status: dto.status,
            classroomId: nextClassroomId,
            ...(dto.exitReason !== undefined
              ? { exitReason: dto.exitReason?.trim() || null }
              : {}),
            ...(dto.responsiveness !== undefined
              ? { responsiveness: dto.responsiveness?.trim() || null }
              : {}),
            ...(dto.certificateCollected !== undefined
              ? { certificateCollected: dto.certificateCollected }
              : {}),
            ...(dto.statusNote !== undefined
              ? { statusNote: dto.statusNote?.trim() || null }
              : {}),
            ...(dto.status === StudentStatus.CONFIRMED ? { confirmedAt: now } : {}),
            ...(dto.status === StudentStatus.ACTIVE ? { activatedAt: now } : {}),
            ...(dto.status === StudentStatus.ARCHIVED ? { archivedAt: now } : {}),
          },
          create: {
            schoolId,
            studentProfileId,
            academicYearId: currentYear.id,
            classroomId: nextClassroomId,
            status: dto.status,
            exitReason: dto.exitReason?.trim() || null,
            responsiveness: dto.responsiveness?.trim() || null,
            certificateCollected: dto.certificateCollected ?? false,
            statusNote: dto.statusNote?.trim() || null,
            ...(dto.status === StudentStatus.CONFIRMED ? { confirmedAt: now } : {}),
            ...(dto.status === StudentStatus.ACTIVE
              ? { confirmedAt: now, activatedAt: now }
              : {}),
            ...(dto.status === StudentStatus.ARCHIVED ? { archivedAt: now } : {}),
          },
        });
      }

      return profile;
    });

    if (actorUserId) {
      await this.auditLog.log({
        schoolId,
        actorUserId,
        action: 'STUDENT_LIFECYCLE_UPDATED',
        entityType: 'StudentProfile',
        entityId: studentProfileId,
        metadata: {
          fromStatus: existing.status,
          toStatus: dto.status,
          exitReason: dto.exitReason ?? null,
          responsiveness: dto.responsiveness ?? null,
          certificateCollected: dto.certificateCollected ?? null,
        },
      });
    }

    const customFieldDefs = await this.getStudentCustomFieldVisibilityDefs(schoolId);
    return this.sanitizeStudentRecord(updated, customFieldDefs, actorRoles);
  }

  async regenerateParentCode(
    schoolId: string,
    studentProfileId: string,
    actorUserId?: string,
    actorRoles: SchoolRole[] = [SchoolRole.SCHOOL_ADMIN],
  ) {
    if (actorUserId) {
      await this.accessScope.assertCanAccessStudent(
        schoolId,
        actorUserId,
        actorRoles,
        studentProfileId,
      );
    } else {
      const profile = await this.prisma.studentProfile.findFirst({
        where: { id: studentProfileId, schoolId },
        select: { id: true },
      });
      if (!profile) {
        throw new NotFoundException('Student not found in this school');
      }
    }

    const parentInviteCode = `PAR-${randomBytes(3).toString('hex').toUpperCase()}`;
    return this.prisma.studentProfile.update({
      where: { id: studentProfileId },
      data: {
        parentInviteCode,
        inviteUsesCount: 0,
      },
      select: { id: true, parentInviteCode: true, inviteMaxUses: true },
    });
  }

  async resetStudentPassword(
    schoolId: string,
    studentProfileId: string,
    dto?: ResetStudentPasswordDto,
    actorUserId?: string,
    actorRoles: SchoolRole[] = [SchoolRole.SCHOOL_ADMIN],
  ) {
    if (actorUserId) {
      await this.accessScope.assertCanAccessStudent(
        schoolId,
        actorUserId,
        actorRoles,
        studentProfileId,
      );
    }

    const profile = await this.prisma.studentProfile.findFirst({
      where: { id: studentProfileId, schoolId },
      include: { user: { select: { id: true, username: true } } },
    });
    if (!profile) {
      throw new NotFoundException('Student not found in this school');
    }

    const newPassword =
      dto?.newPassword?.trim() || randomBytes(4).toString('hex');
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: profile.userId },
        data: {
          passwordHash,
          initialPassword: null,
          mustChangePassword: true,
          tokenVersion: { increment: 1 },
        },
      });
      await tx.studentProfile.update({
        where: { id: studentProfileId },
        data: { initialPassword: null },
      });
    });

    notifyUsersRevoked([profile.userId]);

    if (actorUserId) {
      await this.auditLog.log({
        schoolId,
        actorUserId,
        action: 'USER_PASSWORD_RESET',
        entityType: 'User',
        entityId: profile.userId,
        metadata: { targetRole: SchoolRole.STUDENT, studentProfileId },
      });
    }

    return {
      username: profile.user.username,
      newPassword,
    };
  }

  async exportStudentsCsv(
    schoolId: string,
    userId: string,
    schoolRoles: SchoolRole[],
    meta?: { ipAddress?: string | null; userAgent?: string | null },
    query?: {
      classroomId?: string;
      status?: StudentStatus;
      search?: string;
      filters?: CustomFieldFilterInput[];
    },
  ): Promise<{ filename: string; csv: string; recordCount: number }> {
    const MAX_EXPORT_ROWS = 5000;
    const where = await this.buildStudentWhereClause(
      schoolId,
      userId,
      schoolRoles,
      query,
    );

    const [students, customFieldDefs] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where,
        include: {
          user: { select: { username: true, fullName: true } },
          classroom: { include: { grade: true } },
        },
        orderBy: { academicCode: 'asc' },
        take: MAX_EXPORT_ROWS,
      }),
      this.prisma.customFieldDefinition.findMany({
        where: {
          schoolId,
          entityType: CustomFieldEntity.STUDENT,
          isActive: true,
          showInExport: true,
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    const permittedExportDefs = customFieldDefs.filter((def) =>
      this.customFieldsService.canRolesViewField(def.visibility, schoolRoles),
    );
    const isAdminOrVp = this.accessScope.isAdminOrVP(schoolRoles);

    const headers = [
      'Full Name',
      'Username',
      'Academic Code',
      'Classroom',
      ...(isAdminOrVp
        ? ['Date of Birth', 'District', 'Address', 'Guardian Phone', 'Student Phone']
        : []),
      ...permittedExportDefs.map((d) => d.labelEn || d.labelAr),
    ];

    const rows = students.map((s) => {
      const sanitizedCustom =
        this.customFieldsService.sanitizeCustomFieldsForRoles(
          permittedExportDefs,
          s.customFields,
          schoolRoles,
        ) ?? {};

      return [
        s.user.fullName,
        s.user.username,
        s.academicCode,
        s.classroom ? `${s.classroom.grade.name} - ${s.classroom.name}` : '',
        ...(isAdminOrVp
          ? [
              s.birthDate ?? '',
              s.district ?? '',
              s.address ?? '',
              s.guardianPhone ?? '',
              s.studentPhone ?? '',
            ]
          : []),
        ...permittedExportDefs.map((d) => {
          const val = sanitizedCustom[d.key];
          if (val === undefined || val === null || val === '') return '';
          return formatCustomFieldDisplayValue(d, val, false);
        }),
      ];
    });

    // Fail-closed: audit log must succeed before returning exported PII
    await this.auditLog.log({
      schoolId,
      actorUserId: userId,
      action: 'STUDENT_EXPORT_CSV',
      entityType: 'StudentProfile',
      metadata: {
        recordCount: students.length,
        exportedCustomFieldKeys: permittedExportDefs.map((d) => d.key),
        filterKeys: (query?.filters ?? []).map((f) => f.fieldKey),
      },
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    const csv = serializeCsv(headers, rows);
    const filename = `students-${new Date().toISOString().slice(0, 10)}.csv`;
    return { filename, csv, recordCount: students.length };
  }

  async getStudentCompletenessReport(
    schoolId: string,
    userId: string,
    schoolRoles: SchoolRole[],
    classroomId?: string,
  ) {
    const scopedRoomIds = await this.accessScope.getStaffScopedClassroomIds(
      schoolId,
      userId,
      schoolRoles,
    );
    return this.customFieldsService.getStudentCompletenessReport(
      schoolId,
      schoolRoles,
      scopedRoomIds,
      classroomId,
    );
  }

  async getStudentImportTemplateCsv(
    schoolId: string,
    schoolRoles: SchoolRole[],
  ): Promise<{ filename: string; csv: string }> {
    const defs = await this.prisma.customFieldDefinition.findMany({
      where: {
        schoolId,
        entityType: CustomFieldEntity.STUDENT,
        isActive: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    const allowedDefs = defs.filter((d) =>
      this.customFieldsService.canRolesViewField(d.visibility, schoolRoles),
    );
    const headers = [
      'الاسم الكامل [fullName]',
      'الرقم الأكاديمي [academicCode]',
      'تاريخ الميلاد [birthDate]',
      'المنطقة [district]',
      'السكن [address]',
      'جوال ولي الأمر [guardianPhone]',
      'جوال الطالب [studentPhone]',
      ...allowedDefs.map((d) => {
        const labels = [d.labelAr, d.labelEn].filter(Boolean).join(' / ');
        const hint = d.fieldType === 'MULTI_SELECT' ? ' (افصل الخيارات بـ | / separate with |)' : '';
        return `${labels}${hint} [${d.key}]`;
      }),
    ];
    const sampleRow = [
      'يوسف أحمد السالم',
      '',
      '2014-05-12',
      'النرجس',
      'شارع الأمير فيصل',
      '0501234567',
      '',
      ...allowedDefs.map(() => ''),
    ];
    return {
      filename: 'students-import-template.csv',
      csv: serializeCsv(headers, [sampleRow]),
    };
  }

  async previewBulkImportStudents(
    schoolId: string,
    dto: BulkImportStudentsDto,
    actorRoles: SchoolRole[] = [SchoolRole.SCHOOL_ADMIN],
    actorUserId?: string,
  ) {
    const seenBatchCodes = new Set<string>();
    const rows: Array<{
      rowNumber: number;
      fullName: string;
      academicCode?: string;
      status: 'VALID' | 'DUPLICATE' | 'INVALID';
      reason?: string;
    }> = [];

    for (let i = 0; i < dto.students.length; i++) {
      const item = dto.students[i];
      const code = item.academicCode?.trim();
      if (code) {
        if (seenBatchCodes.has(code)) {
          rows.push({
            rowNumber: i + 1,
            fullName: item.fullName,
            academicCode: code,
            status: 'DUPLICATE',
            reason: 'الرقم الأكاديمي مكرر داخل الملف',
          });
          continue;
        }
        seenBatchCodes.add(code);
        const existingProfile = await this.prisma.studentProfile.findUnique({
          where: { schoolId_academicCode: { schoolId, academicCode: code } },
          select: { id: true },
        });
        if (existingProfile) {
          rows.push({
            rowNumber: i + 1,
            fullName: item.fullName,
            academicCode: code,
            status: 'DUPLICATE',
            reason: 'الرقم الأكاديمي مسجل مسبقاً',
          });
          continue;
        }
      }

      try {
        if (item.classroomId) {
          const classroom = await this.prisma.classroom.findFirst({
            where: { id: item.classroomId, schoolId },
            select: { id: true },
          });
          if (!classroom) {
            throw new BadRequestException('Invalid classroomId for this school');
          }
        }
        await this.customFieldsService.validateRequiredCoreOverrides(
          schoolId,
          CustomFieldEntity.STUDENT,
          {
            birthDate: item.birthDate,
            district: item.district,
            address: item.address,
            guardianPhone: item.guardianPhone,
            studentPhone: item.studentPhone,
          },
        );
        await this.customFieldsService.validateAndNormalizeValues(
          schoolId,
          CustomFieldEntity.STUDENT,
          item.customFields,
          { isCreate: true, actorRoles, spreadsheet: true },
        );
        rows.push({
          rowNumber: i + 1,
          fullName: item.fullName,
          academicCode: code,
          status: 'VALID',
        });
      } catch (err) {
        rows.push({
          rowNumber: i + 1,
          fullName: item.fullName,
          academicCode: code,
          status: 'INVALID',
          reason: err instanceof Error ? err.message : 'بيانات غير صالحة',
        });
      }
    }

    const errorRows = rows
      .filter((r) => r.status !== 'VALID')
      .map((r) => [r.rowNumber, r.fullName, r.academicCode ?? '', r.status, r.reason ?? '']);

    const errorsCsv =
      errorRows.length > 0
        ? serializeCsv(
            ['Row', 'Full Name', 'Academic Code', 'Status', 'Reason'],
            errorRows,
          )
        : null;

    const batchId = randomUUID();
    return {
      ...(actorUserId ? {
        batchId,
        previewSignature: this.signImportPreview(schoolId, actorUserId, batchId, dto),
      } : {}),
      totalRows: rows.length,
      validCount: rows.filter((r) => r.status === 'VALID').length,
      duplicateCount: rows.filter((r) => r.status === 'DUPLICATE').length,
      invalidCount: rows.filter((r) => r.status === 'INVALID').length,
      rows,
      errorsCsv,
    };
  }

  private signImportPreview(
    schoolId: string,
    actorUserId: string,
    batchId: string,
    dto: BulkImportStudentsDto,
  ) {
    const payload = JSON.stringify(
      [schoolId, actorUserId, batchId, dto.mode ?? 'skip_invalid', dto.students],
      (_key, value: unknown) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
        return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
      },
    );
    return createHmac('sha256', getJwtSecret()).update('student-import-v1\0').update(payload).digest('hex');
  }

  async bulkImportStudents(
    schoolId: string,
    dto: BulkImportStudentsDto,
    actorUserId?: string,
    actorRoles: SchoolRole[] = [SchoolRole.SCHOOL_ADMIN],
  ) {
    if (dto.batchId || dto.previewSignature) {
      if (!actorUserId || !dto.batchId || !dto.previewSignature || !/^[a-f0-9]{64}$/.test(dto.previewSignature)) {
        throw new BadRequestException('Preview the student import before confirming');
      }
      const expected = this.signImportPreview(schoolId, actorUserId, dto.batchId, dto);
      if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(dto.previewSignature, 'hex'))) {
        throw new ConflictException('Import data changed. Preview the updated batch before confirming.');
      }
      // Blank academic codes remain stable when the same caller retries a batch.
      dto = {
        ...dto,
        students: dto.students.map((student, index) => ({
          ...student,
          academicCode: student.academicCode?.trim() || `STU-${createHash('sha256')
            .update(JSON.stringify([schoolId, actorUserId, dto.batchId, index]))
            .digest('hex').slice(0, 24).toUpperCase()}`,
        })),
      };
    }
    const atomic = dto.mode === 'all_or_nothing';
    if (atomic) {
      const preview = await this.previewBulkImportStudents(
        schoolId,
        dto,
        actorRoles,
      );
      if (preview.invalidCount > 0 || preview.duplicateCount > 0) {
        throw new BadRequestException({
          message: 'Bulk import aborted: one or more rows failed validation',
          invalidCount: preview.invalidCount,
          duplicateCount: preview.duplicateCount,
          errors: preview.rows.filter((r) => r.status !== 'VALID'),
        });
      }
    }

    const created: Array<{
      fullName: string;
      academicCode: string;
      username: string;
      temporaryPassword: string;
      parentInviteCode: string;
    }> = [];
    const skipped: Array<{
      fullName: string;
      academicCode?: string;
      reason: string;
    }> = [];

    const importRows = async (transaction?: Prisma.TransactionClient) => {
      for (const item of dto.students) {
        const code = item.academicCode?.trim();
        if (code) {
          const existingProfile = await (transaction ?? this.prisma).studentProfile.findUnique({
            where: { schoolId_academicCode: { schoolId, academicCode: code } },
          });
          if (existingProfile) {
            if (atomic) throw new ConflictException('An academic code is already registered');
            skipped.push({
              fullName: item.fullName,
              academicCode: code,
              reason: 'الرقم الأكاديمي مسجل مسبقاً',
            });
            continue;
          }
        }

        try {
          const res = await this.createStudent(
            schoolId,
            item,
            transaction ? undefined : actorUserId,
            actorRoles,
            transaction,
            true,
          );
          created.push({
            fullName: res.fullName,
            academicCode: res.academicCode,
            username: res.credentials.username,
            temporaryPassword: res.credentials.temporaryPassword,
            parentInviteCode: res.parentInviteCode,
          });
        } catch (err) {
          if (atomic) {
            if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
              throw new ConflictException('A student identifier is already registered');
            }
            throw err;
          }
          skipped.push({
            fullName: item.fullName,
            academicCode: code,
            reason: err instanceof HttpException ? err.message : 'فشل تسجيل الطالب',
          });
        }
      }
    };
    if (atomic) {
      await this.prisma.$transaction(importRows, { timeout: 120_000 });
    } else {
      await importRows();
    }

    if (actorUserId) {
      await this.auditLog.log({
        schoolId,
        actorUserId,
        action: 'STUDENT_BULK_IMPORTED',
        entityType: 'StudentProfile',
        metadata: {
          mode: dto.mode ?? 'skip_invalid',
          importedCount: created.length,
          skippedCount: skipped.length,
        },
      });
    }

    return {
      importedCount: created.length,
      skippedCount: skipped.length,
      students: created,
      skipped,
    };
  }

  async updateStaff(
    schoolId: string,
    membershipId: string,
    dto: UpdateStaffDto,
    actorScope?: {
      userId?: string;
      schoolRoles: SchoolRole[];
      schoolPermissions: string[];
    },
  ) {
    if (
      !actorScope ||
      !Array.isArray(actorScope.schoolRoles) ||
      !Array.isArray(actorScope.schoolPermissions)
    ) {
      throw new ForbiddenException('Missing authorization context');
    }

    const shouldRevoke =
      dto.isActive === false ||
      dto.roles !== undefined ||
      dto.customRoleIds !== undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "SchoolMembership" WHERE id = ${membershipId} AND "schoolId" = ${schoolId} FOR UPDATE`;
      if (!lockedRows[0]) {
        throw new NotFoundException('Staff membership not found');
      }

      const membership = await tx.schoolMembership.findFirst({
        where: { id: membershipId, schoolId },
        include: {
          roles: true,
          customRoles: {
            select: { customRoleId: true },
          },
        },
      });
      if (!membership) {
        throw new NotFoundException('Staff membership not found');
      }

      const isSchoolAdmin = actorScope.schoolRoles.includes(SchoolRole.SCHOOL_ADMIN);
      if (
        !isSchoolAdmin &&
        membership.roles.some((r) => r.role === SchoolRole.SCHOOL_ADMIN) &&
        (dto.roles !== undefined ||
          dto.customRoleIds !== undefined ||
          dto.isActive !== undefined)
      ) {
        throw new ForbiddenException(
          'Only School Admin can modify a School Admin account',
        );
      }

      const resultingRoles =
        dto.roles !== undefined
          ? Array.from(new Set(dto.roles))
          : membership.roles.map((r) => r.role);
      const resultingCustomRoleIds =
        dto.customRoleIds !== undefined
          ? Array.from(new Set(dto.customRoleIds))
          : membership.customRoles.map((cr) => cr.customRoleId);

      if (dto.roles !== undefined || dto.customRoleIds !== undefined) {
        if (resultingRoles.length === 0 && resultingCustomRoleIds.length === 0) {
          throw new BadRequestException('يجب تحديد دور واحد على الأقل للموظف');
        }
        await this.assertCanDelegateStaffConfiguration(
          tx,
          schoolId,
          resultingRoles,
          resultingCustomRoleIds,
          actorScope,
        );
      }

      if (dto.fullName !== undefined) {
        await tx.user.update({
          where: { id: membership.userId },
          data: { fullName: dto.fullName.trim() },
        });
      }

      if (dto.isActive !== undefined) {
        await tx.schoolMembership.update({
          where: { id: membershipId },
          data: { isActive: dto.isActive },
        });
      }

      if (dto.roles !== undefined) {
        await tx.schoolMembershipRole.deleteMany({ where: { membershipId } });
        if (resultingRoles.length > 0) {
          await tx.schoolMembershipRole.createMany({
            data: resultingRoles.map((role) => ({ membershipId, role })),
          });
        }
      }

      if (dto.customRoleIds !== undefined) {
        await tx.schoolMembershipCustomRole.deleteMany({
          where: { membershipId },
        });
        if (resultingCustomRoleIds.length > 0) {
          await tx.schoolMembershipCustomRole.createMany({
            data: resultingCustomRoleIds.map((customRoleId) => ({
              membershipId,
              customRoleId,
            })),
          });
        }
      }

      if (shouldRevoke) {
        await revokeUserSessionsTx(tx, membership.userId);
      }

      return tx.schoolMembership.findUnique({
        where: { id: membershipId },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              isActive: true,
            },
          },
          roles: true,
          customRoles: {
            include: {
              customRole: {
                select: {
                  id: true,
                  key: true,
                  nameAr: true,
                  nameEn: true,
                  color: true,
                },
              },
            },
          },
        },
      });
    });

    if (shouldRevoke && updated?.user?.id) {
      notifyUsersRevoked([updated.user.id]);
    }

    return updated;
  }

  async resetStaffPassword(
    schoolId: string,
    membershipId: string,
    dto?: ResetStudentPasswordDto,
    actorUserId?: string,
  ) {
    const membership = await this.prisma.schoolMembership.findFirst({
      where: { id: membershipId, schoolId },
      include: { user: { select: { id: true, username: true } } },
    });
    if (!membership) {
      throw new NotFoundException('Staff membership not found');
    }

    const newPassword = dto?.newPassword?.trim() || randomBytes(4).toString('hex');
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.prisma.user.update({
      where: { id: membership.userId },
      data: {
        passwordHash,
        initialPassword: null,
        mustChangePassword: true,
        tokenVersion: { increment: 1 },
      },
    });

    notifyUsersRevoked([membership.userId]);

    if (actorUserId) {
      await this.auditLog.log({
        schoolId,
        actorUserId,
        action: 'USER_PASSWORD_RESET',
        entityType: 'User',
        entityId: membership.userId,
        metadata: { targetRole: 'STAFF', membershipId },
      });
    }

    return {
      username: membership.user.username,
      newPassword,
    };
  }

  async listSubjects(schoolId: string) {
    return this.prisma.subject.findMany({
      where: { schoolId },
      orderBy: { name: 'asc' },
    });
  }

  async createSubject(schoolId: string, dto: CreateSubjectDto) {
    return this.prisma.subject.create({
      data: {
        schoolId,
        name: dto.name.trim(),
        code: dto.code?.trim() || null,
      },
    });
  }

  async deleteSubject(schoolId: string, subjectId: string) {
    await this.prisma.subject.deleteMany({
      where: { id: subjectId, schoolId },
    });
    return { success: true };
  }

  async updateClassroomPeriods(
    schoolId: string,
    classroomId: string,
    dto: UpdateClassroomPeriodsDto,
  ) {
    const classroom = await this.prisma.classroom.findFirst({
      where: { id: classroomId, schoolId },
    });
    if (!classroom) {
      throw new NotFoundException('Classroom not found in this school');
    }
    return this.prisma.classroom.update({
      where: { id: classroomId },
      data: { periodsJson: dto.periodsJson },
      select: { id: true, periodsJson: true },
    });
  }

  async listTimetable(schoolId: string, classroomId?: string) {
    return this.prisma.timetableSlot.findMany({
      where: {
        schoolId,
        ...(classroomId ? { classroomId } : {}),
      },
      include: {
        subject: true,
        classroom: { include: { grade: true } },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async createTimetableSlot(schoolId: string, dto: CreateTimetableSlotDto) {
    const [classroom, subject] = await Promise.all([
      this.prisma.classroom.findFirst({ where: { id: dto.classroomId, schoolId } }),
      this.prisma.subject.findFirst({ where: { id: dto.subjectId, schoolId } }),
    ]);

    if (!classroom || !subject) {
      throw new BadRequestException('Invalid classroomId or subjectId');
    }

    return this.prisma.timetableSlot.create({
      data: {
        schoolId,
        classroomId: dto.classroomId,
        subjectId: dto.subjectId,
        teacherUserId: dto.teacherUserId ?? null,
        teacherName: dto.teacherName?.trim() || null,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        room: dto.room?.trim() || null,
      },
      include: {
        subject: true,
        classroom: { include: { grade: true } },
      },
    });
  }

  async deleteTimetableSlot(schoolId: string, slotId: string) {
    await this.prisma.timetableSlot.deleteMany({
      where: { id: slotId, schoolId },
    });
    return { success: true };
  }

  async updateTimetableSlot(
    schoolId: string,
    slotId: string,
    dto: UpdateTimetableSlotDto,
  ) {
    const existing = await this.prisma.timetableSlot.findFirst({
      where: { id: slotId, schoolId },
    });
    if (!existing) {
      throw new NotFoundException('Timetable slot not found');
    }

    if (dto.subjectId) {
      const subject = await this.prisma.subject.findFirst({
        where: { id: dto.subjectId, schoolId },
      });
      if (!subject) {
        throw new BadRequestException('Invalid subjectId');
      }
    }

    return this.prisma.timetableSlot.update({
      where: { id: slotId },
      data: {
        ...(dto.subjectId !== undefined ? { subjectId: dto.subjectId } : {}),
        ...(dto.teacherName !== undefined ? { teacherName: dto.teacherName.trim() || null } : {}),
        ...(dto.dayOfWeek !== undefined ? { dayOfWeek: dto.dayOfWeek } : {}),
        ...(dto.startTime !== undefined ? { startTime: dto.startTime } : {}),
        ...(dto.endTime !== undefined ? { endTime: dto.endTime } : {}),
        ...(dto.room !== undefined ? { room: dto.room.trim() || null } : {}),
      },
      include: {
        subject: true,
        classroom: { include: { grade: true } },
      },
    });
  }

  async swapTimetableSlots(schoolId: string, dto: SwapTimetableSlotsDto) {
    const [slotA, slotB] = await Promise.all([
      this.prisma.timetableSlot.findFirst({
        where: { id: dto.slotAId, schoolId },
      }),
      this.prisma.timetableSlot.findFirst({
        where: { id: dto.slotBId, schoolId },
      }),
    ]);

    if (!slotA || !slotB) {
      throw new NotFoundException('One or both timetable slots not found');
    }

    await this.prisma.$transaction([
      this.prisma.timetableSlot.update({
        where: { id: slotA.id },
        data: {
          dayOfWeek: slotB.dayOfWeek,
          startTime: slotB.startTime,
          endTime: slotB.endTime,
        },
      }),
      this.prisma.timetableSlot.update({
        where: { id: slotB.id },
        data: {
          dayOfWeek: slotA.dayOfWeek,
          startTime: slotA.startTime,
          endTime: slotA.endTime,
        },
      }),
    ]);

    return { success: true };
  }

  async listTeacherAssignments(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
  ) {
    const isAdminOrVP =
      roles.includes(SchoolRole.SCHOOL_ADMIN) ||
      roles.includes(SchoolRole.VICE_PRINCIPAL);
    const isSupervisor = roles.includes(SchoolRole.SUPERVISOR);
    const scopedRoomIds = await this.getScopedClassroomIds(schoolId, userId);

    const assignments = await this.prisma.teacherSubjectAssignment.findMany({
      where: {
        schoolId,
        ...(scopedRoomIds !== null
          ? { classroomId: { in: scopedRoomIds } }
          : {}),
        ...(!isAdminOrVP && !isSupervisor ? { teacherUserId: userId } : {}),
      },
      include: {
        classroom: { include: { grade: true } },
        subject: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const teacherIds = Array.from(new Set(assignments.map((a) => a.teacherUserId)));
    const teachers =
      teacherIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: teacherIds } },
            select: { id: true, fullName: true, username: true },
          })
        : [];
    const teacherMap = new Map(teachers.map((t) => [t.id, t]));

    return assignments.map((a) => ({
      id: a.id,
      teacherUserId: a.teacherUserId,
      teacher: teacherMap.get(a.teacherUserId) ?? null,
      classroomId: a.classroomId,
      classroom: a.classroom,
      subjectId: a.subjectId,
      subject: a.subject,
      createdAt: a.createdAt,
    }));
  }

  async createTeacherAssignment(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    dto: { teacherUserId: string; classroomId: string; subjectId: string },
  ) {
    const isAdminOrVP =
      roles.includes(SchoolRole.SCHOOL_ADMIN) ||
      roles.includes(SchoolRole.VICE_PRINCIPAL);

    if (!isAdminOrVP) {
      const scopedRoomIds = await this.getScopedClassroomIds(schoolId, userId);
      if (scopedRoomIds !== null && !scopedRoomIds.includes(dto.classroomId)) {
        throw new ForbiddenException(
          'You do not have permission to assign teachers to this classroom',
        );
      }
    }

    const [teacherMem, classroom, subject] = await Promise.all([
      this.prisma.schoolMembership.findFirst({
        where: { schoolId, userId: dto.teacherUserId, isActive: true },
      }),
      this.prisma.classroom.findFirst({
        where: { id: dto.classroomId, schoolId },
      }),
      this.prisma.subject.findFirst({
        where: { id: dto.subjectId, schoolId },
      }),
    ]);

    if (!teacherMem || !classroom || !subject) {
      throw new BadRequestException(
        'Invalid teacher, classroom, or subject for this school',
      );
    }

    return this.prisma.teacherSubjectAssignment.upsert({
      where: {
        schoolId_teacherUserId_classroomId_subjectId: {
          schoolId,
          teacherUserId: dto.teacherUserId,
          classroomId: dto.classroomId,
          subjectId: dto.subjectId,
        },
      },
      update: {},
      create: {
        schoolId,
        teacherUserId: dto.teacherUserId,
        classroomId: dto.classroomId,
        subjectId: dto.subjectId,
      },
      include: {
        classroom: { include: { grade: true } },
        subject: true,
      },
    });
  }

  async deleteTeacherAssignment(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    id: string,
  ) {
    const existing = await this.prisma.teacherSubjectAssignment.findFirst({
      where: { id, schoolId },
    });
    if (!existing) {
      throw new NotFoundException('Assignment not found');
    }

    const isAdminOrVP =
      roles.includes(SchoolRole.SCHOOL_ADMIN) ||
      roles.includes(SchoolRole.VICE_PRINCIPAL);
    if (!isAdminOrVP) {
      const scopedRoomIds = await this.getScopedClassroomIds(schoolId, userId);
      if (scopedRoomIds !== null && !scopedRoomIds.includes(existing.classroomId)) {
        throw new ForbiddenException(
          'You do not have permission to remove this assignment',
        );
      }
    }

    await this.prisma.teacherSubjectAssignment.delete({ where: { id } });
    return { success: true };
  }

  async getStudentPolicy(schoolId: string) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { studentPolicyConfig: true },
    });
    return { config: normalizeStudentPolicyConfig(school?.studentPolicyConfig) };
  }

  async updateStudentPolicy(
    schoolId: string,
    dto: UpdateStudentPolicyDto,
    actor?: AuditActorContext,
  ) {
    if (!actor?.actorUserId) {
      throw new BadRequestException('Audit actor context is required');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${schoolId} FOR UPDATE`;
      const school = await tx.school.findUnique({
        where: { id: schoolId },
        select: { studentPolicyConfig: true },
      });
      if (!school) {
        throw new NotFoundException('School not found');
      }
      const before = normalizeStudentPolicyConfig(school.studentPolicyConfig);
      const next = normalizeStudentPolicyConfig({ ...before, ...dto });
      await tx.school.update({
        where: { id: schoolId },
        data: { studentPolicyConfig: next as unknown as Prisma.InputJsonValue },
      });
      await this.auditLog.log(
        {
          schoolId,
          actorUserId: actor.actorUserId,
          action: 'STUDENT_POLICY_UPDATED',
          entityType: 'School',
          entityId: schoolId,
          metadata: { before, after: next },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        },
        tx,
      );
      return { config: next };
    });
  }
}
