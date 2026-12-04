import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateExamGradeDto,
  CreateHomeworkDto,
  GradeSubmissionDto,
  SubmitHomeworkDto,
  UpdateExamGradeDto,
  UpdateHomeworkDto,
} from './dto/homework.dto';

@Injectable()
export class HomeworkService {
  constructor(private readonly prisma: PrismaService) {}

  async createHomework(
    schoolId: string,
    teacherId: string,
    dto: CreateHomeworkDto,
  ) {
    const classroom = await this.prisma.classroom.findFirst({
      where: { id: dto.classroomId, schoolId },
    });
    if (!classroom) {
      throw new BadRequestException('Invalid classroomId for this school');
    }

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

  async listClassroomHomework(schoolId: string, classroomId: string) {
    return this.prisma.homework.findMany({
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
  }

  async updateHomework(
    schoolId: string,
    homeworkId: string,
    dto: UpdateHomeworkDto,
  ) {
    const hw = await this.prisma.homework.findFirst({
      where: { id: homeworkId, schoolId },
    });
    if (!hw) {
      throw new NotFoundException('Homework not found');
    }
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

  async deleteHomework(schoolId: string, homeworkId: string) {
    const hw = await this.prisma.homework.findFirst({
      where: { id: homeworkId, schoolId },
    });
    if (!hw) {
      throw new NotFoundException('Homework not found');
    }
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
    submissionId: string,
    dto: GradeSubmissionDto,
  ) {
    const submission = await this.prisma.homeworkSubmission.findFirst({
      where: { id: submissionId, homework: { schoolId } },
    });
    if (!submission) {
      throw new NotFoundException('Submission not found');
    }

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
    dto: CreateExamGradeDto,
  ) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: dto.studentProfileId, schoolId },
    });
    if (!student) {
      throw new NotFoundException('Student not found in this school');
    }

    const subjectName = dto.subjectName.trim();
    const term = dto.term.trim();

    const existing = await this.prisma.examGrade.findFirst({
      where: {
        schoolId,
        studentProfileId: dto.studentProfileId,
        subjectName,
        term,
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

  async getStudentGrades(schoolId: string, studentProfileId: string) {
    return this.prisma.examGrade.findMany({
      where: { schoolId, studentProfileId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getClassroomGrades(schoolId: string, classroomId: string) {
    const rows = await this.prisma.examGrade.findMany({
      where: {
        schoolId,
        studentProfile: { classroomId },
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
    gradeId: string,
    dto: UpdateExamGradeDto,
  ) {
    const grade = await this.prisma.examGrade.findFirst({
      where: { id: gradeId, schoolId },
    });
    if (!grade) {
      throw new NotFoundException('Exam grade not found');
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

  async deleteExamGrade(schoolId: string, gradeId: string) {
    const grade = await this.prisma.examGrade.findFirst({
      where: { id: gradeId, schoolId },
    });
    if (!grade) {
      throw new NotFoundException('Exam grade not found');
    }
    await this.prisma.examGrade.delete({ where: { id: gradeId } });
    return { ok: true };
  }
}
