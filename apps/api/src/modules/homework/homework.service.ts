import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SchoolRole } from '@prisma/client';
import {
  computeSubjectCumulativeSummary,
  normalizeGradingConfig,
} from '@school-saas/shared';
import { AccessScopeService } from '../../core/access-scope/access-scope.service';
import { AuditLogService } from '../../core/audit-log/audit-log.service';
import type { AuditActorContext } from '../../core/custom-fields/custom-fields.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateExamGradeDto,
  CreateHomeworkDto,
  GradeSubmissionDto,
  SubmitHomeworkDto,
  UpdateExamGradeDto,
  UpdateGradingConfigDto,
  UpdateHomeworkDto,
} from './dto/homework.dto';

@Injectable()
export class HomeworkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessScope: AccessScopeService,
    private readonly auditLog: AuditLogService,
  ) {}

  async getGradingConfig(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
  ) {
    const [school, subjects, scopedClassroomIds] = await Promise.all([
      this.prisma.school.findUnique({
        where: { id: schoolId },
        select: { gradingConfig: true },
      }),
      this.prisma.subject.findMany({
        where: { schoolId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.accessScope.getScopedClassroomIds(schoolId, userId, roles),
    ]);

    const config = normalizeGradingConfig(school?.gradingConfig);

    const isStaff = this.accessScope.isStaff(roles);
    const teacherSubjectsByClassroom: Record<string, string[] | null> = {};

    if (isStaff) {
      const targetClassrooms =
        scopedClassroomIds === null
          ? await this.prisma.classroom.findMany({
              where: { schoolId },
              select: { id: true },
            })
          : scopedClassroomIds.map((id) => ({ id }));

      await Promise.all(
        targetClassrooms.map(async (c) => {
          teacherSubjectsByClassroom[c.id] =
            await this.accessScope.getAllowedSubjectsForClassroom(
              schoolId,
              userId,
              roles,
              c.id,
            );
        }),
      );
    }

    return {
      config,
      subjects: subjects.map((s) => s.name),
      scopedClassroomIds,
      teacherSubjectsByClassroom,
    };
  }

  async updateGradingConfig(
    schoolId: string,
    dto: UpdateGradingConfigDto,
    actor?: AuditActorContext,
  ) {
    if (!actor?.actorUserId) {
      throw new BadRequestException('Audit actor context is required');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${schoolId} FOR UPDATE`;
      const school = await tx.school.findUnique({
        where: { id: schoolId },
        select: { gradingConfig: true },
      });
      if (!school) {
        throw new NotFoundException('School not found');
      }
      const before = normalizeGradingConfig(school.gradingConfig);
      const normalized = normalizeGradingConfig(dto);
      await tx.school.update({
        where: { id: schoolId },
        data: { gradingConfig: normalized as unknown as Prisma.InputJsonValue },
      });
      await this.auditLog.log(
        {
          schoolId,
          actorUserId: actor.actorUserId,
          action: 'GRADING_CONFIG_UPDATED',
          entityType: 'School',
          entityId: schoolId,
          metadata: { before, after: normalized },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        },
        tx,
      );
      return { config: normalized };
    });
  }

  async createHomework(
    schoolId: string,
    teacherId: string,
    roles: SchoolRole[],
    dto: CreateHomeworkDto,
  ) {
    await this.accessScope.assertCanAccessStaffClassroom(
      schoolId,
      teacherId,
      roles,
      dto.classroomId,
    );

    return this.prisma.homework.create({
      data: {
        schoolId,
        classroomId: dto.classroomId,
        teacherId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      },
      include: {
        classroom: { include: { grade: true } },
      },
    });
  }

  async listClassroomHomework(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    classroomId: string,
  ) {
    await this.accessScope.assertCanAccessClassroom(
      schoolId,
      userId,
      roles,
      classroomId,
    );

    const isStaff = await this.accessScope.hasStaffAccessToClassroom(
      schoolId,
      userId,
      roles,
      classroomId,
    );
    const allowedStudentIds = isStaff
      ? null
      : new Set(
          await this.accessScope.getNonStaffStudentIds(schoolId, userId, roles),
        );

    const rows = await this.prisma.homework.findMany({
      where: { schoolId, classroomId },
      include: {
        _count: { select: { submissions: true } },
        submissions: {
          include: {
            studentProfile: {
              select: {
                id: true,
                academicCode: true,
                user: { select: { fullName: true } },
              },
            },
          },
          orderBy: { submittedAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (isStaff || !allowedStudentIds) {
      return rows;
    }

    return rows.map((hw) => ({
      ...hw,
      submissions: hw.submissions.filter((sub) =>
        allowedStudentIds.has(sub.studentProfileId),
      ),
    }));
  }

  async updateHomework(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    homeworkId: string,
    dto: UpdateHomeworkDto,
  ) {
    const hw = await this.prisma.homework.findFirst({
      where: { id: homeworkId, schoolId },
    });
    if (!hw) {
      throw new NotFoundException('Homework not found');
    }
    await this.accessScope.assertCanAccessStaffClassroom(
      schoolId,
      userId,
      roles,
      hw.classroomId,
    );
    return this.prisma.homework.update({
      where: { id: homeworkId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.dueDate !== undefined
          ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
          : {}),
      },
    });
  }

  async deleteHomework(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    homeworkId: string,
  ) {
    const hw = await this.prisma.homework.findFirst({
      where: { id: homeworkId, schoolId },
    });
    if (!hw) {
      throw new NotFoundException('Homework not found');
    }
    await this.accessScope.assertCanAccessStaffClassroom(
      schoolId,
      userId,
      roles,
      hw.classroomId,
    );
    await this.prisma.homework.delete({ where: { id: homeworkId } });
    return { ok: true };
  }

  async submitHomework(
    schoolId: string,
    homeworkId: string,
    userId: string,
    dto: SubmitHomeworkDto,
  ) {
    const [homework, studentProfile] = await Promise.all([
      this.prisma.homework.findFirst({ where: { id: homeworkId, schoolId } }),
      this.prisma.studentProfile.findFirst({ where: { userId, schoolId } }),
    ]);

    if (!homework) {
      throw new NotFoundException('Homework not found');
    }
    if (!studentProfile) {
      throw new BadRequestException('Only students can submit homework');
    }
    if (studentProfile.classroomId !== homework.classroomId) {
      throw new ForbiddenException('You do not belong to this homework classroom');
    }

    return this.prisma.homeworkSubmission.upsert({
      where: {
        homeworkId_studentProfileId: {
          homeworkId,
          studentProfileId: studentProfile.id,
        },
      },
      update: {
        content: dto.content.trim(),
        submittedAt: new Date(),
      },
      create: {
        homeworkId,
        studentProfileId: studentProfile.id,
        content: dto.content.trim(),
      },
    });
  }

  async gradeSubmission(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    submissionId: string,
    dto: GradeSubmissionDto,
  ) {
    const submission = await this.prisma.homeworkSubmission.findFirst({
      where: { id: submissionId, homework: { schoolId } },
      include: { homework: { select: { classroomId: true } } },
    });
    if (!submission) {
      throw new NotFoundException('Submission not found');
    }
    await this.accessScope.assertCanAccessStaffClassroom(
      schoolId,
      userId,
      roles,
      submission.homework.classroomId,
    );

    return this.prisma.homeworkSubmission.update({
      where: { id: submissionId },
      data: {
        grade: dto.grade,
        feedback: dto.feedback?.trim() ?? null,
      },
    });
  }

  async createExamGrade(
    schoolId: string,
    recordedById: string,
    roles: SchoolRole[],
    dto: CreateExamGradeDto,
  ) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: dto.studentProfileId, schoolId },
      select: { id: true, classroomId: true },
    });
    if (!student) {
      throw new NotFoundException('Student not found in this school');
    }
    await this.accessScope.assertCanGradeSubject(
      schoolId,
      recordedById,
      roles,
      student.classroomId,
      dto.subjectName,
    );

    if (dto.maxScore <= 0 || dto.score < 0 || dto.score > dto.maxScore) {
      throw new BadRequestException('Score must be between 0 and maxScore');
    }

    const subjectName = dto.subjectName.trim();
    const term = dto.term.trim();

    const existing = await this.prisma.examGrade.findFirst({
      where: {
        schoolId,
        studentProfileId: dto.studentProfileId,
        subjectName: { equals: subjectName, mode: 'insensitive' },
        term: { equals: term, mode: 'insensitive' },
      },
    });

    if (existing) {
      return this.prisma.examGrade.update({
        where: { id: existing.id },
        data: {
          score: dto.score,
          maxScore: dto.maxScore,
          recordedById,
        },
      });
    }

    return this.prisma.examGrade.create({
      data: {
        schoolId,
        studentProfileId: dto.studentProfileId,
        subjectName,
        term,
        score: dto.score,
        maxScore: dto.maxScore,
        recordedById,
      },
    });
  }

  async getStudentGrades(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    studentProfileId: string,
  ) {
    await this.accessScope.assertCanAccessStudent(
      schoolId,
      userId,
      roles,
      studentProfileId,
    );
    return this.prisma.examGrade.findMany({
      where: { schoolId, studentProfileId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getStudentGradesSummary(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    studentProfileId: string,
  ) {
    await this.accessScope.assertCanAccessStudent(
      schoolId,
      userId,
      roles,
      studentProfileId,
    );
    const [school, grades] = await Promise.all([
      this.prisma.school.findUnique({
        where: { id: schoolId },
        select: { gradingConfig: true },
      }),
      this.prisma.examGrade.findMany({
        where: { schoolId, studentProfileId },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const config = normalizeGradingConfig(school?.gradingConfig);
    const bySubject = new Map<string, typeof grades>();
    for (const g of grades) {
      const list = bySubject.get(g.subjectName) ?? [];
      list.push(g);
      bySubject.set(g.subjectName, list);
    }

    const subjects = Array.from(bySubject.entries()).map(
      ([subjectName, subjectGrades]) => ({
        subjectName,
        grades: subjectGrades,
        summary: computeSubjectCumulativeSummary(
          subjectGrades.map((g) => ({
            term: g.term,
            score: Number(g.score),
            maxScore: Number(g.maxScore),
          })),
          config,
        ),
      }),
    );

    return { config, subjects };
  }

  async getClassroomGrades(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    classroomId: string,
  ) {
    await this.accessScope.assertCanAccessStaffClassroom(
      schoolId,
      userId,
      roles,
      classroomId,
    );
    const allowedSubjects =
      await this.accessScope.getAllowedSubjectsForClassroom(
        schoolId,
        userId,
        roles,
        classroomId,
      );
    const rows = await this.prisma.examGrade.findMany({
      where: {
        schoolId,
        studentProfile: { classroomId },
        ...(allowedSubjects !== null
          ? { subjectName: { in: allowedSubjects } }
          : {}),
      },
      include: {
        studentProfile: {
          select: {
            id: true,
            academicCode: true,
            user: { select: { fullName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const recorderIds = Array.from(new Set(rows.map((r) => r.recordedById).filter(Boolean)));
    const users =
      recorderIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: recorderIds } },
            select: { id: true, fullName: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u.fullName]));

    return rows.map((r) => ({
      ...r,
      recordedByName: userMap.get(r.recordedById) ?? null,
    }));
  }

  async updateExamGrade(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    gradeId: string,
    dto: UpdateExamGradeDto,
  ) {
    const grade = await this.prisma.examGrade.findFirst({
      where: { id: gradeId, schoolId },
      include: { studentProfile: { select: { classroomId: true } } },
    });
    if (!grade) {
      throw new NotFoundException('Exam grade not found');
    }
    await this.accessScope.assertCanGradeSubject(
      schoolId,
      userId,
      roles,
      grade.studentProfile.classroomId,
      dto.subjectName ?? grade.subjectName,
    );

    const nextScore = dto.score ?? Number(grade.score);
    const nextMax = dto.maxScore ?? Number(grade.maxScore);
    if (nextMax <= 0 || nextScore < 0 || nextScore > nextMax) {
      throw new BadRequestException('Score must be between 0 and maxScore');
    }
    return this.prisma.examGrade.update({
      where: { id: gradeId },
      data: {
        ...(dto.subjectName !== undefined
          ? { subjectName: dto.subjectName.trim() }
          : {}),
        ...(dto.term !== undefined ? { term: dto.term.trim() } : {}),
        ...(dto.score !== undefined ? { score: dto.score } : {}),
        ...(dto.maxScore !== undefined ? { maxScore: dto.maxScore } : {}),
      },
    });
  }

  async deleteExamGrade(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    gradeId: string,
  ) {
    const grade = await this.prisma.examGrade.findFirst({
      where: { id: gradeId, schoolId },
      include: { studentProfile: { select: { classroomId: true } } },
    });
    if (!grade) {
      throw new NotFoundException('Exam grade not found');
    }
    await this.accessScope.assertCanGradeSubject(
      schoolId,
      userId,
      roles,
      grade.studentProfile.classroomId,
      grade.subjectName,
    );
    await this.prisma.examGrade.delete({ where: { id: gradeId } });
    return { ok: true };
  }
}
