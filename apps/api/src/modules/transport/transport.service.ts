import { Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma, SchoolRole } from '@prisma/client';
import { AccessScopeService } from '../../core/access-scope/access-scope.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AssignStudentToBusDto,
  CreateBusDto,
  RecordBusTripEventDto,
  UpdateBusDto,
} from './dto/transport.dto';

@Injectable()
export class TransportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
    private readonly accessScope: AccessScopeService,
  ) {}

  async listBuses(schoolId: string, userId: string, roles: SchoolRole[]) {
    const isStaff = this.accessScope.isStaff(roles);
    const allowedStudentIds = isStaff
      ? null
      : new Set(
          await this.accessScope.getNonStaffStudentIds(schoolId, userId, roles),
        );

    const buses = await this.prisma.bus.findMany({
      where: { schoolId },
      include: {
        _count: { select: { assignments: true, tripEvents: true } },
        assignments: {
          include: {
            studentProfile: {
              select: {
                id: true,
                academicCode: true,
                district: true,
                address: true,
                guardianPhone: true,
                user: { select: { fullName: true } },
                classroom: { select: { name: true, grade: { select: { name: true } } } },
              },
            },
          },
          orderBy: { id: 'desc' },
        },
      },
      orderBy: { id: 'desc' },
    });

    const supervisorIds = Array.from(
      new Set(
        buses
          .map((b) => b.supervisorUserId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const supervisors =
      supervisorIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: supervisorIds } },
            select: { id: true, fullName: true },
          })
        : [];
    const supervisorMap = new Map(supervisors.map((u) => [u.id, u.fullName]));

    const enriched = buses.map((bus) => ({
      ...bus,
      supervisorName: bus.supervisorUserId
        ? (supervisorMap.get(bus.supervisorUserId) ?? null)
        : null,
    }));

    if (isStaff || !allowedStudentIds) {
      return enriched;
    }

    return enriched.map((bus) => ({
      ...bus,
      assignments: bus.assignments.filter((assignment) =>
        allowedStudentIds.has(assignment.studentProfileId),
      ),
    }));
  }

  async createBus(schoolId: string, dto: CreateBusDto) {
    return this.prisma.bus.create({
      data: {
        schoolId,
        plateNumber: dto.plateNumber.trim(),
        routeName: dto.routeName.trim(),
        driverName: dto.driverName.trim(),
        supervisorUserId: dto.supervisorUserId || null,
        ...(dto.customFields !== undefined
          ? { customFields: dto.customFields as Prisma.InputJsonValue }
          : {}),
      },
    });
  }

  async updateBus(schoolId: string, busId: string, dto: UpdateBusDto) {
    const bus = await this.prisma.bus.findFirst({ where: { id: busId, schoolId } });
    if (!bus) {
      throw new NotFoundException('Bus not found in this school');
    }
    return this.prisma.bus.update({
      where: { id: busId },
      data: {
        ...(dto.plateNumber !== undefined ? { plateNumber: dto.plateNumber.trim() } : {}),
        ...(dto.routeName !== undefined ? { routeName: dto.routeName.trim() } : {}),
        ...(dto.driverName !== undefined ? { driverName: dto.driverName.trim() } : {}),
        ...(dto.supervisorUserId !== undefined
          ? { supervisorUserId: dto.supervisorUserId || null }
          : {}),
        ...(dto.customFields !== undefined
          ? {
              customFields:
                dto.customFields === null
                  ? Prisma.JsonNull
                  : (dto.customFields as Prisma.InputJsonValue),
            }
          : {}),
      },
    });
  }

  async deleteBus(schoolId: string, busId: string) {
    const bus = await this.prisma.bus.findFirst({ where: { id: busId, schoolId } });
    if (!bus) {
      throw new NotFoundException('Bus not found in this school');
    }
    await this.prisma.bus.delete({ where: { id: busId } });
    return { ok: true };
  }

  async unassignStudent(schoolId: string, busId: string, studentProfileId: string) {
    const bus = await this.prisma.bus.findFirst({ where: { id: busId, schoolId } });
    if (!bus) {
      throw new NotFoundException('Bus not found in this school');
    }
    await this.prisma.busAssignment.deleteMany({
      where: { busId, studentProfileId },
    });
    return { ok: true };
  }

  async assignStudent(
    schoolId: string,
    busId: string,
    dto: AssignStudentToBusDto,
  ) {
    const [bus, student] = await Promise.all([
      this.prisma.bus.findFirst({ where: { id: busId, schoolId } }),
      this.prisma.studentProfile.findFirst({
        where: { id: dto.studentProfileId, schoolId },
      }),
    ]);

    if (!bus || !student) {
      throw new NotFoundException('Bus or student not found in this school');
    }

    return this.prisma.busAssignment.upsert({
      where: {
        busId_studentProfileId: {
          busId,
          studentProfileId: dto.studentProfileId,
        },
      },
      update: { stopName: dto.stopName?.trim() ?? null },
      create: {
        busId,
        studentProfileId: dto.studentProfileId,
        stopName: dto.stopName?.trim() ?? null,
      },
    });
  }

  async recordTripEvent(
    schoolId: string,
    busId: string,
    dto: RecordBusTripEventDto,
  ) {
    const [bus, student] = await Promise.all([
      this.prisma.bus.findFirst({ where: { id: busId, schoolId } }),
      this.prisma.studentProfile.findFirst({
        where: { id: dto.studentProfileId, schoolId },
        include: { user: { select: { fullName: true } } },
      }),
    ]);

    if (!bus || !student) {
      throw new NotFoundException('Bus or student not found in this school');
    }

    const event = await this.prisma.busTripEvent.create({
      data: {
        busId,
        studentProfileId: dto.studentProfileId,
        eventType: dto.eventType,
      },
    });

    this.eventEmitter.emit('bus.trip_event', {
      schoolId,
      busId,
      routeName: bus.routeName,
      studentProfileId: student.id,
      studentName: student.user.fullName,
      eventType: dto.eventType,
    });

    return event;
  }

  async getStudentBusEvents(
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
    return this.prisma.busTripEvent.findMany({
      where: {
        studentProfileId,
        bus: { schoolId },
      },
      include: { bus: true },
      orderBy: { timestamp: 'desc' },
      take: 30,
    });
  }
}
