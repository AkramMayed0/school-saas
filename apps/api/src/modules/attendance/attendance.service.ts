import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AttendanceRecord, AttendanceStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateBehaviorNoteDto,
  RecordAttendanceDto,
} from './dto/attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async recordAttendance(
    schoolId: string,
    recordedById: string,
    dto: RecordAttendanceDto,
  ) {
    const classroom = await this.prisma.classroom.findFirst({
      where: { id: dto.classroomId, schoolId },
    });
    if (!classroom) {
      throw new BadRequestException('Invalid classroomId for this school');
    }

    const dateObj = new Date(dto.date);
    const dateStr = dateObj.toISOString().slice(0, 10);

    const results: AttendanceRecord[] = [];
    for (const item of dto.records) {
      const student = await this.prisma.studentProfile.findFirst({
        where: { id: item.studentProfileId, schoolId },
        include: { user: { select: { fullName: true } } },
      });
      if (!student) continue;

      const record = await this.prisma.attendanceRecord.upsert({
        where: {
          studentProfileId_date: {
            studentProfileId: item.studentProfileId,
            date: dateObj,
          },
        },
        update: {
          status: item.status,
          note: item.note ?? null,
          recordedById,
          classroomId: dto.classroomId,
        },
        create: {
          schoolId,
          studentProfileId: item.studentProfileId,
          classroomId: dto.classroomId,
          date: dateObj,
          status: item.status,
          note: item.note ?? null,
          recordedById,
        },
      });
      results.push(record);

      if (item.status === AttendanceStatus.ABSENT) {
        this.eventEmitter.emit('student.absent', {
          schoolId,
          studentProfileId: student.id,
          studentName: student.user.fullName,
          date: dateStr,
        });
      }
    }

    return { recordedCount: results.length, records: results };
  }

  async getClassroomAttendance(
    schoolId: string,
    classroomId: string,
    date?: string,
  ) {
    return this.prisma.attendanceRecord.findMany({
      where: {
        schoolId,
        classroomId,
        ...(date ? { date: new Date(date) } : {}),
      },
      include: {
        studentProfile: {
          include: { user: { select: { id: true, fullName: true } } },
        },
      },
      orderBy: { date: 'desc' },
    });
  }

  async getStudentAttendance(schoolId: string, studentProfileId: string) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentProfileId, schoolId },
    });
    if (!student) {
      throw new NotFoundException('Student not found');
    }

    const [attendance, behaviorNotes] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: { schoolId, studentProfileId },
        orderBy: { date: 'desc' },
      }),
      this.prisma.behaviorNote.findMany({
        where: { schoolId, studentProfileId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return { attendance, behaviorNotes };
  }

  async createBehaviorNote(
    schoolId: string,
    recordedById: string,
    dto: CreateBehaviorNoteDto,
  ) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: dto.studentProfileId, schoolId },
    });
    if (!student) {
      throw new NotFoundException('Student not found in this school');
    }

    return this.prisma.behaviorNote.create({
      data: {
        schoolId,
        studentProfileId: dto.studentProfileId,
        points: dto.points,
        category: dto.category.trim(),
        note: dto.note.trim(),
        recordedById,
      },
    });
  }
}
