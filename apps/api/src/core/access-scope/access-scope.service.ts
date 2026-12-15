import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SchoolRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const STAFF_ROLES: ReadonlySet<SchoolRole> = new Set([
  SchoolRole.SCHOOL_ADMIN,
  SchoolRole.VICE_PRINCIPAL,
  SchoolRole.SUPERVISOR,
  SchoolRole.TEACHER,
]);

/**
 * Shared authorization scope helper enforcing tenant-internal ownership:
 * - SCHOOL_ADMIN / VICE_PRINCIPAL: unrestricted within the school
 * - SUPERVISOR / TEACHER: scoped to assigned grades/classrooms/homerooms/timetable slots
 * - PARENT: scoped to students linked via ParentStudentLink
 * - STUDENT: scoped to their own StudentProfile and classroom
 */
@Injectable()
export class AccessScopeService {
  constructor(private readonly prisma: PrismaService) {}

  isAdminOrVP(roles: SchoolRole[]): boolean {
    return (
      roles.includes(SchoolRole.SCHOOL_ADMIN) ||
      roles.includes(SchoolRole.VICE_PRINCIPAL)
    );
  }

  isStaff(roles: SchoolRole[]): boolean {
    return roles.some((r) => STAFF_ROLES.has(r));
  }

  private async hasActiveCustomRole(
    schoolId: string,
    userId: string,
  ): Promise<boolean> {
    const membership = await this.prisma.schoolMembership.findUnique({
      where: { userId_schoolId: { userId, schoolId } },
      select: {
        isActive: true,
        customRoles: {
          where: { customRole: { isActive: true } },
          select: { id: true },
          take: 1,
        },
      },
    });
    return Boolean(membership?.isActive && membership.customRoles.length > 0);
  }

  /**
   * Returns `null` if the user has unrestricted staff classroom access in the school,
   * or an array of `classroomId`s accessible via STAFF roles (`SUPERVISOR` / `TEACHER`).
   * Never includes `STUDENT` or `PARENT` classrooms so multi-role users cannot
   * escalate into staff privileges for their own/child's classroom.
   */
  async getStaffScopedClassroomIds(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
  ): Promise<string[] | null> {
    if (this.isAdminOrVP(roles)) {
      return null;
    }

    if (
      !roles.includes(SchoolRole.SUPERVISOR) &&
      !roles.includes(SchoolRole.TEACHER) &&
      !roles.includes(SchoolRole.PARENT) &&
      !roles.includes(SchoolRole.STUDENT) &&
      (await this.hasActiveCustomRole(schoolId, userId))
    ) {
      return null;
    }

    const ids = new Set<string>();
    const roleSet = new Set(roles);

    if (roleSet.has(SchoolRole.SUPERVISOR)) {
      const membership = await this.prisma.schoolMembership.findUnique({
        where: { userId_schoolId: { userId, schoolId } },
        include: { supervisorScopes: true },
      });
      if (!membership || !membership.isActive) {
        return [];
      }
      if (membership.supervisorScopes.some((s) => s.allClassrooms)) {
        return null;
      }
      const gradeIds: string[] = [];
      for (const sc of membership.supervisorScopes) {
        if (sc.classroomId) ids.add(sc.classroomId);
        if (sc.gradeId) gradeIds.push(sc.gradeId);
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
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { fullName: true },
      });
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
              ...(user?.fullName
                ? [{ teacherName: { equals: user.fullName, mode: 'insensitive' as const } }]
                : []),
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

  /**
   * Returns `null` if the user has unrestricted classroom access in the school,
   * or an array of accessible `classroomId`s across all their active roles.
   */
  async getScopedClassroomIds(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
  ): Promise<string[] | null> {
    const staffScoped = await this.getStaffScopedClassroomIds(
      schoolId,
      userId,
      roles,
    );
    if (staffScoped === null) {
      return null;
    }

    const ids = new Set<string>(staffScoped);
    const roleSet = new Set(roles);

    if (roleSet.has(SchoolRole.STUDENT)) {
      const ownStudent = await this.prisma.studentProfile.findFirst({
        where: { schoolId, userId },
        select: { classroomId: true },
      });
      if (ownStudent?.classroomId) {
        ids.add(ownStudent.classroomId);
      }
    }

    if (roleSet.has(SchoolRole.PARENT)) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: { schoolId, parentUserId: userId },
        select: { studentProfile: { select: { classroomId: true } } },
      });
      for (const link of links) {
        if (link.studentProfile.classroomId) {
          ids.add(link.studentProfile.classroomId);
        }
      }
    }

    return Array.from(ids);
  }

  /**
   * Returns all `studentProfileId`s owned by a STUDENT or linked to a PARENT.
   */
  async getNonStaffStudentIds(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
  ): Promise<string[]> {
    const ids = new Set<string>();

    if (roles.includes(SchoolRole.STUDENT)) {
      const own = await this.prisma.studentProfile.findFirst({
        where: { schoolId, userId },
        select: { id: true },
      });
      if (own) ids.add(own.id);
    }

    if (roles.includes(SchoolRole.PARENT)) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: { schoolId, parentUserId: userId },
        select: { studentProfileId: true },
      });
      for (const link of links) ids.add(link.studentProfileId);
    }

    return Array.from(ids);
  }

  async hasStaffAccessToClassroom(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    classroomId: string,
  ): Promise<boolean> {
    if (!this.isStaff(roles)) {
      return false;
    }
    const scopedIds = await this.getStaffScopedClassroomIds(
      schoolId,
      userId,
      roles,
    );
    return scopedIds === null || scopedIds.includes(classroomId);
  }

  async assertCanAccessStaffClassroom(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    classroomId: string,
  ): Promise<void> {
    const classroom = await this.prisma.classroom.findFirst({
      where: { id: classroomId, schoolId },
      select: { id: true },
    });
    if (!classroom) {
      throw new NotFoundException('Classroom not found in this school');
    }

    const allowed = await this.hasStaffAccessToClassroom(
      schoolId,
      userId,
      roles,
      classroomId,
    );
    if (!allowed) {
      throw new ForbiddenException(
        'You do not have staff access to this classroom',
      );
    }
  }

  async assertCanAccessClassroom(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    classroomId: string,
  ): Promise<void> {
    const classroom = await this.prisma.classroom.findFirst({
      where: { id: classroomId, schoolId },
      select: { id: true },
    });
    if (!classroom) {
      throw new NotFoundException('Classroom not found in this school');
    }

    const scopedIds = await this.getScopedClassroomIds(schoolId, userId, roles);
    if (scopedIds !== null && !scopedIds.includes(classroomId)) {
      throw new ForbiddenException('You do not have access to this classroom');
    }
  }

  async assertCanAccessStudent(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    studentProfileId: string,
  ): Promise<void> {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentProfileId, schoolId },
      select: { id: true, userId: true, classroomId: true },
    });
    if (!student) {
      throw new NotFoundException('Student not found in this school');
    }

    if (this.isAdminOrVP(roles)) {
      return;
    }

    if (
      !roles.includes(SchoolRole.PARENT) &&
      !roles.includes(SchoolRole.STUDENT) &&
      (this.isStaff(roles) || (await this.hasActiveCustomRole(schoolId, userId)))
    ) {
      const scopedClassrooms = await this.getStaffScopedClassroomIds(
        schoolId,
        userId,
        roles,
      );
      if (
        scopedClassrooms === null ||
        (student.classroomId && scopedClassrooms.includes(student.classroomId))
      ) {
        return;
      }
    }

    if (roles.includes(SchoolRole.STUDENT) && student.userId === userId) {
      return;
    }

    if (roles.includes(SchoolRole.PARENT)) {
      const link = await this.prisma.parentStudentLink.findUnique({
        where: {
          parentUserId_studentProfileId: {
            parentUserId: userId,
            studentProfileId,
          },
        },
        select: { id: true, schoolId: true },
      });
      if (link && link.schoolId === schoolId) {
        return;
      }
    }

    throw new ForbiddenException('You do not have access to this student record');
  }

  /**
   * Returns `null` if the user can grade/view all subjects in `classroomId`
   * (Admin, VP, scoped Supervisor, or homeroom teacher), or the list of
   * subject names the teacher is assigned to via TimetableSlot.
   */
  async getAllowedSubjectsForClassroom(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    classroomId: string,
  ): Promise<string[] | null> {
    if (this.isAdminOrVP(roles) || roles.includes(SchoolRole.SUPERVISOR)) {
      return null;
    }

    const classroom = await this.prisma.classroom.findFirst({
      where: { id: classroomId, schoolId },
      select: { homeroomTeacherId: true },
    });
    if (classroom?.homeroomTeacherId === userId) {
      return null;
    }

    if (!roles.includes(SchoolRole.TEACHER)) {
      return [];
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true },
    });

    const [slots, directAssignments] = await Promise.all([
      this.prisma.timetableSlot.findMany({
        where: {
          schoolId,
          classroomId,
          OR: [
            { teacherUserId: userId },
            ...(user?.fullName
              ? [{ teacherName: { equals: user.fullName, mode: 'insensitive' as const } }]
              : []),
          ],
        },
        include: { subject: { select: { name: true } } },
      }),
      this.prisma.teacherSubjectAssignment.findMany({
        where: { schoolId, classroomId, teacherUserId: userId },
        include: { subject: { select: { name: true } } },
      }),
    ]);

    return Array.from(
      new Set([
        ...slots.map((s) => s.subject.name),
        ...directAssignments.map((a) => a.subject.name),
      ]),
    );
  }

  async assertCanGradeSubject(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    classroomId: string | null | undefined,
    subjectName: string,
  ): Promise<void> {
    if (this.isAdminOrVP(roles)) {
      return;
    }
    if (!classroomId) {
      throw new ForbiddenException('Student is not assigned to a classroom');
    }
    await this.assertCanAccessClassroom(schoolId, userId, roles, classroomId);
    const allowed = await this.getAllowedSubjectsForClassroom(
      schoolId,
      userId,
      roles,
      classroomId,
    );
    if (allowed !== null && !allowed.includes(subjectName.trim())) {
      throw new ForbiddenException(
        'You can only manage grades for subjects you teach in this classroom',
      );
    }
  }
}
