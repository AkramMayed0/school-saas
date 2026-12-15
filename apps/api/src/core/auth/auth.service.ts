import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CustomFieldEntity, SchoolRole } from '@prisma/client';
import { normalizeMinistryPermissions } from '@school-saas/shared';
import * as bcrypt from 'bcryptjs';
import { AuditLogService } from '../audit-log/audit-log.service';
import { CustomFieldsService } from '../custom-fields/custom-fields.service';
import { notifyUsersRevoked } from './session-revocation';
import { resolveEffectivePermissions } from '../roles/custom-roles.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ActivateParentDto,
  ChangePasswordDto,
  LinkChildDto,
  LoginDto,
} from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly customFieldsService: CustomFieldsService,
    private readonly auditLog: AuditLogService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        username: {
          equals: dto.username.trim(),
          mode: 'insensitive',
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid username or password');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid username or password');
    }

    const context = await this.buildUserContext(user.id);
    const accessToken = this.signToken(user);

    return {
      accessToken,
      ...context,
    };
  }

  /**
   * Privacy-first parent onboarding: activates a parent account using only
   * a student's parentInviteCode and a chosen username + password (no phone/email).
   */
  async activateParentWithCode(dto: ActivateParentDto) {
    const normalizedUsername = dto.username.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { username: normalizedUsername },
    });
    if (existingUser) {
      throw new ConflictException('Username is already taken');
    }

    const studentProfile = await this.prisma.studentProfile.findUnique({
      where: { parentInviteCode: dto.inviteCode.trim().toUpperCase() },
      include: { school: true },
    });

    if (!studentProfile || !studentProfile.school.isActive) {
      throw new BadRequestException('Invalid or inactive invite code');
    }

    if (studentProfile.inviteUsesCount >= studentProfile.inviteMaxUses) {
      throw new BadRequestException('Invite code has reached maximum uses');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: normalizedUsername,
          passwordHash,
          fullName: dto.fullName.trim(),
          isSuperAdmin: false,
          mustChangePassword: false,
        },
      });

      const membership = await tx.schoolMembership.create({
        data: {
          userId: user.id,
          schoolId: studentProfile.schoolId,
        },
      });

      await tx.schoolMembershipRole.create({
        data: {
          membershipId: membership.id,
          role: SchoolRole.PARENT,
        },
      });

      await tx.parentStudentLink.create({
        data: {
          schoolId: studentProfile.schoolId,
          parentUserId: user.id,
          studentProfileId: studentProfile.id,
          relation: dto.relation?.trim() || 'ولي أمر',
        },
      });

      await tx.studentProfile.update({
        where: { id: studentProfile.id },
        data: { inviteUsesCount: { increment: 1 } },
      });

      return user;
    });

    const context = await this.buildUserContext(createdUser.id);
    const accessToken = this.signToken(createdUser);

    return {
      accessToken,
      ...context,
    };
  }

  /**
   * Links an additional child (even from a different school) to an existing user.
   */
  async linkChildWithCode(userId: string, dto: LinkChildDto) {
    const studentProfile = await this.prisma.studentProfile.findUnique({
      where: { parentInviteCode: dto.inviteCode.trim().toUpperCase() },
      include: { school: true },
    });

    if (!studentProfile || !studentProfile.school.isActive) {
      throw new BadRequestException('Invalid or inactive invite code');
    }

    if (studentProfile.userId === userId) {
      throw new BadRequestException('لا يمكن ربط حساب الطالب كولي أمر لنفسه');
    }

    if (studentProfile.inviteUsesCount >= studentProfile.inviteMaxUses) {
      throw new BadRequestException('Invite code has reached maximum uses');
    }

    const existingLink = await this.prisma.parentStudentLink.findUnique({
      where: {
        parentUserId_studentProfileId: {
          parentUserId: userId,
          studentProfileId: studentProfile.id,
        },
      },
    });

    if (existingLink) {
      throw new ConflictException('This child is already linked to your account');
    }

    await this.prisma.$transaction(async (tx) => {
      const membership = await tx.schoolMembership.upsert({
        where: {
          userId_schoolId: {
            userId,
            schoolId: studentProfile.schoolId,
          },
        },
        update: { isActive: true },
        create: {
          userId,
          schoolId: studentProfile.schoolId,
        },
      });

      await tx.schoolMembershipRole.upsert({
        where: {
          membershipId_role: {
            membershipId: membership.id,
            role: SchoolRole.PARENT,
          },
        },
        update: {},
        create: {
          membershipId: membership.id,
          role: SchoolRole.PARENT,
        },
      });

      await tx.parentStudentLink.create({
        data: {
          schoolId: studentProfile.schoolId,
          parentUserId: userId,
          studentProfileId: studentProfile.id,
          relation: dto.relation?.trim() || 'ولي أمر',
        },
      });

      await tx.studentProfile.update({
        where: { id: studentProfile.id },
        data: { inviteUsesCount: { increment: 1 } },
      });
    });

    return this.buildUserContext(userId);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        initialPassword: null,
        mustChangePassword: false,
        tokenVersion: { increment: 1 },
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        isSuperAdmin: true,
        tokenVersion: true,
      },
    });

    notifyUsersRevoked([updatedUser.id]);

    return {
      success: true,
      accessToken: this.signToken(updatedUser),
    };
  }

  async logout(
    userId: string,
    context?: { ipAddress?: string | null; userAgent?: string | null },
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          isActive: true,
          memberships: {
            where: { isActive: true },
            select: { schoolId: true },
            orderBy: { createdAt: 'asc' },
            take: 1,
          },
        },
      });

      if (!existing || !existing.isActive) {
        throw new UnauthorizedException('User not found or inactive');
      }

      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          tokenVersion: { increment: 1 },
        },
        select: {
          id: true,
        },
      });

      const auditSchoolId = existing.memberships[0]?.schoolId ?? 'PLATFORM';
      await this.auditLog.log(
        {
          schoolId: auditSchoolId,
          actorUserId: userId,
          action: 'AUTH_LOGOUT',
          entityType: 'User',
          entityId: userId,
          metadata: {
            scope: 'ALL_SESSIONS',
            revokedBy: 'USER_LOGOUT',
          },
          ipAddress: context?.ipAddress ?? null,
          userAgent: context?.userAgent ?? null,
        },
        tx,
      );

      return updated;
    });

    notifyUsersRevoked([result.id]);

    return {
      success: true,
      revokedAllSessions: true,
      userId: result.id,
    };
  }

  async getMe(userId: string) {
    return this.buildUserContext(userId);
  }

  private signToken(user: {
    id: string;
    username: string;
    fullName: string;
    isSuperAdmin: boolean;
    tokenVersion?: number;
  }) {
    return this.jwtService.sign({
      sub: user.id,
      username: user.username,
      fullName: user.fullName,
      isSuperAdmin: user.isSuperAdmin,
      tv: user.tokenVersion ?? 0,
    });
  }

  async buildUserContext(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        fullName: true,
        isSuperAdmin: true,
        isMinistryAdmin: true,
        ministryTitle: true,
        ministryPermissions: true,
        mustChangePassword: true,
        memberships: {
          where: { isActive: true, school: { isActive: true } },
          include: {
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
                    isActive: true,
                    permissions: true,
                  },
                },
              },
            },
            school: {
              include: {
                modules: {
                  where: { isActive: true },
                  select: { moduleKey: true, expiresAt: true },
                },
              },
            },
          },
        },
        studentProfile: {
          select: {
            id: true,
            schoolId: true,
            academicCode: true,
            classroomId: true,
            birthDate: true,
            district: true,
            address: true,
            studentPhone: true,
            guardianPhone: true,
            status: true,
            graduatedYear: true,
            customFields: true,
            classroom: {
              include: { grade: true },
            },
          },
        },
        parentLinks: {
          include: {
            studentProfile: {
              include: {
                user: { select: { id: true, fullName: true, username: true } },
                classroom: { include: { grade: true } },
                school: { select: { id: true, name: true, code: true } },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const now = new Date();
    const memberships = user.memberships.map((m) => {
      const legacyRoles = m.roles.map((r) => r.role);
      const customRoles = m.customRoles
        .filter((cr) => cr.customRole.isActive)
        .map((cr) => ({
          id: cr.customRole.id,
          key: cr.customRole.key,
          nameAr: cr.customRole.nameAr,
          nameEn: cr.customRole.nameEn,
          color: cr.customRole.color,
        }));
      const permissions = resolveEffectivePermissions(
        legacyRoles,
        m.customRoles.map((cr) => cr.customRole),
      );
      return {
        id: m.id,
        schoolId: m.schoolId,
        schoolName: m.school.name,
        schoolCode: m.school.code,
        roles: legacyRoles,
        customRoles,
        permissions,
        activeModules: m.school.modules
          .filter((mod) => !mod.expiresAt || mod.expiresAt > now)
          .map((mod) => mod.moduleKey),
      };
    });

    let sanitizedStudentProfile:
      | (Omit<NonNullable<typeof user.studentProfile>, 'customFields'> & {
          customFields: Record<string, unknown> | null;
        })
      | null = null;

    if (user.studentProfile) {
      const studentFieldDefs = await this.prisma.customFieldDefinition.findMany({
        where: {
          schoolId: user.studentProfile.schoolId,
          entityType: CustomFieldEntity.STUDENT,
          isActive: true,
        },
        select: { key: true, visibility: true },
      });
      sanitizedStudentProfile = {
        ...user.studentProfile,
        customFields: this.customFieldsService.sanitizeCustomFieldsForRoles(
          studentFieldDefs,
          user.studentProfile.customFields,
          [SchoolRole.STUDENT],
        ),
      };
    }

    return {
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        isSuperAdmin: user.isSuperAdmin,
        isMinistryAdmin: user.isMinistryAdmin,
        ministryTitle: user.ministryTitle,
        ministryPermissions: user.isMinistryAdmin
          ? normalizeMinistryPermissions(user.ministryPermissions)
          : undefined,
        mustChangePassword: user.mustChangePassword,
      },
      memberships,
      studentProfile: sanitizedStudentProfile,
      children: user.parentLinks
        .filter((link) =>
          memberships.some(
            (m) =>
              m.schoolId === link.schoolId &&
              m.roles.includes(SchoolRole.PARENT),
          ),
        )
        .map((link) => ({
        linkId: link.id,
        relation: link.relation,
        studentProfileId: link.studentProfile.id,
        academicCode: link.studentProfile.academicCode,
        fullName: link.studentProfile.user.fullName,
        school: link.studentProfile.school,
        classroom: link.studentProfile.classroom,
      })),
    };
  }
}
