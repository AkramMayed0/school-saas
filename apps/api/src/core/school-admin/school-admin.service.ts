import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SchoolRole, StudentStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import {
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
  SwapTimetableSlotsDto,
  UpdateClassroomDto,
  UpdateClassroomPeriodsDto,
  UpdateStaffDto,
  UpdateStudentDto,
  UpdateTimetableSlotDto,
} from './dto/school-admin.dto';

@Injectable()
export class SchoolAdminService {
  constructor(private readonly prisma: PrismaService) {}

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
      const [homerooms, slotRooms] = await Promise.all([
        this.prisma.classroom.findMany({
          where: { schoolId, homeroomTeacherId: userId },
          select: { id: true },
        }),
        this.prisma.timetableSlot.findMany({
          where: { schoolId, teacherName: membership.user.fullName },
          select: { classroomId: true },
        }),
      ]);
      for (const r of homerooms) ids.add(r.id);
      for (const s of slotRooms) ids.add(s.classroomId);
    }

    return Array.from(ids);
  }

  async getOverview(schoolId: string, userId?: string) {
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

    return {
      school,
      stats: { staffCount, studentCount, classroomCount: classrooms.length },
      academicYears,
      grades,
      classrooms,
    };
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

      if (copyClassrooms) {
        for (const room of sourceClassrooms) {
          const created = await tx.classroom.create({
            data: {
              schoolId,
              academicYearId: newYear.id,
              gradeId: room.gradeId,
              name: room.name,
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

          // Ensure historical enrollment exists for source year
          await tx.studentEnrollment.upsert({
            where: {
              studentProfileId_academicYearId: {
                studentProfileId: st.id,
                academicYearId: sourceYear.id,
              },
            },
            update: { classroomId: st.classroom.id, status: StudentStatus.ACTIVE },
            create: {
              schoolId,
              studentProfileId: st.id,
              academicYearId: sourceYear.id,
              classroomId: st.classroom.id,
              status: StudentStatus.ACTIVE,
            },
          });

          if (repeatSet.has(st.id)) {
            const targetRoomId = oldToNewRoom.get(st.classroom.id) ?? null;
            await tx.studentProfile.update({
              where: { id: st.id },
              data: { classroomId: targetRoomId },
            });
            await tx.studentEnrollment.upsert({
              where: {
                studentProfileId_academicYearId: {
                  studentProfileId: st.id,
                  academicYearId: newYear.id,
                },
              },
              update: { classroomId: targetRoomId, status: StudentStatus.ACTIVE },
              create: {
                schoolId,
                studentProfileId: st.id,
                academicYearId: newYear.id,
                classroomId: targetRoomId,
                status: StudentStatus.ACTIVE,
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
            const targetRoomId =
              byGradeAndName.get(`${nextGrade.id}::${st.classroom.name}`) ??
              firstRoomByGrade.get(nextGrade.id) ??
              null;

            await tx.studentProfile.update({
              where: { id: st.id },
              data: { classroomId: targetRoomId },
            });
            await tx.studentEnrollment.upsert({
              where: {
                studentProfileId_academicYearId: {
                  studentProfileId: st.id,
                  academicYearId: newYear.id,
                },
              },
              update: { classroomId: targetRoomId, status: StudentStatus.ACTIVE },
              create: {
                schoolId,
                studentProfileId: st.id,
                academicYearId: newYear.id,
                classroomId: targetRoomId,
                status: StudentStatus.ACTIVE,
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
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            initialPassword: true,
            isActive: true,
          },
        },
        roles: true,
        supervisorScopes: { include: { grade: true, classroom: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createStaff(schoolId: string, dto: CreateStaffDto) {
    const username = dto.username.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { username } });
    if (existing) {
      throw new ConflictException('Username is already taken');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username,
          passwordHash,
          initialPassword: dto.password,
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

      await tx.schoolMembershipRole.createMany({
        data: dto.roles.map((role) => ({
          membershipId: membership.id,
          role,
        })),
      });

      if (dto.roles.includes(SchoolRole.SUPERVISOR)) {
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
          for (const gradeId of dto.gradeIds || []) {
            scopeRows.push({ membershipId: membership.id, gradeId });
          }
          for (const classroomId of dto.classroomIds || []) {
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
        roles: dto.roles,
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
            initialPassword: true,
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
      initialPassword: m.user.initialPassword ?? null,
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
        initialPassword: newPassword,
        mustChangePassword: false,
      },
    });

    return {
      username: membership.user.username,
      newPassword,
    };
  }

  async listStudents(schoolId: string, userId?: string) {
    const scopedRoomIds = await this.getScopedClassroomIds(schoolId, userId);

    const students = await this.prisma.studentProfile.findMany({
      where: {
        schoolId,
        ...(scopedRoomIds !== null
          ? {
              status: StudentStatus.ACTIVE,
              classroomId: { in: scopedRoomIds },
            }
          : {}),
      },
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
      orderBy: { academicCode: 'asc' },
    });

    return students.map((s) => ({
      ...s,
      initialPassword: s.initialPassword ?? null,
    }));
  }

  async createStudent(schoolId: string, dto: CreateStudentDto) {
    const school = await this.prisma.school.findUnique({ where: { id: schoolId } });
    if (!school) {
      throw new NotFoundException('School not found');
    }

    if (dto.classroomId) {
      const classroom = await this.prisma.classroom.findFirst({
        where: { id: dto.classroomId, schoolId },
      });
      if (!classroom) {
        throw new BadRequestException('Invalid classroomId for this school');
      }
    }

    const suffix = randomBytes(3).toString('hex').toUpperCase();
    const academicCode = dto.academicCode?.trim() || `STU-${suffix}`;
    const username = `${school.code.toLowerCase()}_${academicCode.toLowerCase()}`.replace(
      /[^a-z0-9_]/g,
      '',
    );
    const tempPassword = randomBytes(4).toString('hex');
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const parentInviteCode = `PAR-${randomBytes(3).toString('hex').toUpperCase()}`;

    const student = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username,
          passwordHash,
          initialPassword: tempPassword,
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

      const profile = await tx.studentProfile.create({
        data: {
          schoolId,
          userId: user.id,
          academicCode,
          classroomId: dto.classroomId || null,
          parentInviteCode,
          inviteMaxUses: dto.inviteMaxUses ?? 2,
          initialPassword: tempPassword,
          birthDate: dto.birthDate?.trim() || null,
          district: dto.district?.trim() || null,
          address: dto.address?.trim() || null,
          studentPhone: dto.studentPhone?.trim() || null,
          guardianPhone: dto.guardianPhone?.trim() || null,
        },
        include: {
          classroom: { include: { grade: true } },
        },
      });

      return { user, profile };
    });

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
  ) {
    const profile = await this.prisma.studentProfile.findFirst({
      where: { id: studentProfileId, schoolId },
    });
    if (!profile) {
      throw new NotFoundException('Student not found in this school');
    }

    if (dto.classroomId) {
      const classroom = await this.prisma.classroom.findFirst({
        where: { id: dto.classroomId, schoolId },
      });
      if (!classroom) {
        throw new BadRequestException('Invalid classroomId for this school');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.fullName !== undefined || dto.isActive !== undefined) {
        await tx.user.update({
          where: { id: profile.userId },
          data: {
            ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
        });
      }

      return tx.studentProfile.update({
        where: { id: studentProfileId },
        data: {
          ...(dto.classroomId !== undefined ? { classroomId: dto.classroomId } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.graduatedYear !== undefined
            ? { graduatedYear: dto.graduatedYear?.trim() || null }
            : {}),
          ...(dto.birthDate !== undefined ? { birthDate: dto.birthDate?.trim() || null } : {}),
          ...(dto.district !== undefined ? { district: dto.district?.trim() || null } : {}),
          ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
          ...(dto.studentPhone !== undefined ? { studentPhone: dto.studentPhone?.trim() || null } : {}),
          ...(dto.guardianPhone !== undefined ? { guardianPhone: dto.guardianPhone?.trim() || null } : {}),
        },
        include: {
          user: { select: { id: true, username: true, fullName: true, isActive: true } },
          classroom: { include: { grade: true } },
        },
      });
    });
  }

  async regenerateParentCode(schoolId: string, studentProfileId: string) {
    const profile = await this.prisma.studentProfile.findFirst({
      where: { id: studentProfileId, schoolId },
    });
    if (!profile) {
      throw new NotFoundException('Student not found in this school');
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
  ) {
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
        data: { passwordHash, mustChangePassword: false },
      });
      await tx.studentProfile.update({
        where: { id: studentProfileId },
        data: { initialPassword: newPassword },
      });
    });

    return {
      username: profile.user.username,
      newPassword,
    };
  }

  async bulkImportStudents(schoolId: string, dto: BulkImportStudentsDto) {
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

    for (const item of dto.students) {
      const code = item.academicCode?.trim();
      if (code) {
        const existingProfile = await this.prisma.studentProfile.findUnique({
          where: { schoolId_academicCode: { schoolId, academicCode: code } },
        });
        if (existingProfile) {
          skipped.push({
            fullName: item.fullName,
            academicCode: code,
            reason: 'الرقم الأكاديمي مسجل مسبقاً',
          });
          continue;
        }
      }

      try {
        const res = await this.createStudent(schoolId, item);
        created.push({
          fullName: res.fullName,
          academicCode: res.academicCode,
          username: res.credentials.username,
          temporaryPassword: res.credentials.temporaryPassword,
          parentInviteCode: res.parentInviteCode,
        });
      } catch {
        skipped.push({
          fullName: item.fullName,
          academicCode: code,
          reason: 'اسم المستخدم مسجل مسبقاً',
        });
      }
    }

    return {
      importedCount: created.length,
      skippedCount: skipped.length,
      students: created,
      skipped,
    };
  }

  async updateStaff(schoolId: string, membershipId: string, dto: UpdateStaffDto) {
    const membership = await this.prisma.schoolMembership.findFirst({
      where: { id: membershipId, schoolId },
    });
    if (!membership) {
      throw new NotFoundException('Staff membership not found');
    }

    return this.prisma.$transaction(async (tx) => {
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

      if (dto.roles && dto.roles.length > 0) {
        await tx.schoolMembershipRole.deleteMany({ where: { membershipId } });
        await tx.schoolMembershipRole.createMany({
          data: dto.roles.map((role) => ({ membershipId, role })),
        });
      }

      return tx.schoolMembership.findUnique({
        where: { id: membershipId },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              initialPassword: true,
              isActive: true,
            },
          },
          roles: true,
        },
      });
    });
  }

  async resetStaffPassword(
    schoolId: string,
    membershipId: string,
    dto?: ResetStudentPasswordDto,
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
        initialPassword: newPassword,
        mustChangePassword: false,
      },
    });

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
}
