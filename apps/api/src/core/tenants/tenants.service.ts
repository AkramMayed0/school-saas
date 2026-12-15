import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleKey, Prisma, SchoolRole } from '@prisma/client';
import { normalizeMinistryPermissions } from '@school-saas/shared';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import {
  nextSocketAuthSeq,
  notifySchoolDisabled,
  notifyUsersRevoked,
  revokeUserSessionsTx,
} from '../auth/session-revocation';
import {
  CreateMinistryUserDto,
  CreateSchoolDto,
  ToggleSchoolModuleDto,
  UpdateMinistryUserDto,
} from './dto/tenants.dto';

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async listModuleCatalog() {
    return this.prisma.moduleDefinition.findMany({
      orderBy: { key: 'asc' },
    });
  }

  async listSchools() {
    return this.prisma.school.findMany({
      include: {
        modules: {
          select: { moduleKey: true, isActive: true, expiresAt: true },
        },
        _count: {
          select: { memberships: true, studentProfiles: true, classrooms: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createSchool(dto: CreateSchoolDto) {
    const code = dto.code.trim().toUpperCase();
    const slug = (dto.slug || dto.code).trim().toLowerCase().replace(/\s+/g, '-');
    const adminUsername = dto.adminUsername.trim().toLowerCase();

    const [existingSchool, existingAdmin] = await Promise.all([
      this.prisma.school.findFirst({
        where: { OR: [{ code }, { slug }] },
      }),
      this.prisma.user.findUnique({ where: { username: adminUsername } }),
    ]);

    if (existingSchool) {
      throw new ConflictException('School code or slug already exists');
    }
    if (existingAdmin) {
      throw new ConflictException('Admin username is already taken');
    }

    const passwordHash = await bcrypt.hash(dto.adminPassword, 10);
    const activeModules = dto.modules?.length
      ? dto.modules
      : [ModuleKey.GROUPS, ModuleKey.COMMUNICATION];

    return this.prisma.$transaction(async (tx) => {
      const school = await tx.school.create({
        data: {
          name: dto.name.trim(),
          code,
          slug,
        },
      });

      await tx.schoolModule.createMany({
        data: activeModules.map((moduleKey) => ({
          schoolId: school.id,
          moduleKey,
          isActive: true,
        })),
      });

      const adminUser = await tx.user.create({
        data: {
          username: adminUsername,
          passwordHash,
          fullName: dto.adminFullName.trim(),
          mustChangePassword: true,
        },
      });

      const membership = await tx.schoolMembership.create({
        data: {
          userId: adminUser.id,
          schoolId: school.id,
        },
      });

      await tx.schoolMembershipRole.create({
        data: {
          membershipId: membership.id,
          role: SchoolRole.SCHOOL_ADMIN,
        },
      });

      return {
        school,
        activeModules,
        admin: {
          id: adminUser.id,
          username: adminUser.username,
          fullName: adminUser.fullName,
        },
      };
    });
  }

  async updateSchoolStatus(
    schoolId: string,
    isActive: boolean,
    actor: { actorUserId: string; ipAddress?: string | null; userAgent?: string | null },
  ) {
    if (!actor?.actorUserId) {
      throw new BadRequestException('Audit actor context is required');
    }
    const { row: updated, disableSeq } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${schoolId} FOR UPDATE`;
      const existing = await tx.school.findUnique({ where: { id: schoolId } });
      if (!existing) {
        throw new NotFoundException('School not found');
      }

      const row = await tx.school.update({
        where: { id: schoolId },
        data: { isActive },
      });

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: actor.actorUserId,
          action: isActive ? 'SCHOOL_ENABLED' : 'SCHOOL_DISABLED',
          entityType: 'School',
          entityId: schoolId,
          metadata: {
            before: { isActive: existing.isActive },
            after: { isActive: row.isActive },
          },
          ipAddress: actor?.ipAddress ?? null,
          userAgent: actor?.userAgent ?? null,
        },
        tx,
      );

      return {
        row,
        disableSeq: !row.isActive ? nextSocketAuthSeq() : undefined,
      };
    });

    if (!updated.isActive) {
      notifySchoolDisabled(schoolId, disableSeq);
    }

    return updated;
  }

  async toggleSchoolModule(schoolId: string, dto: ToggleSchoolModuleDto) {
    const school = await this.prisma.school.findUnique({ where: { id: schoolId } });
    if (!school) {
      throw new NotFoundException('School not found');
    }

    return this.prisma.schoolModule.upsert({
      where: {
        schoolId_moduleKey: {
          schoolId,
          moduleKey: dto.moduleKey,
        },
      },
      update: {
        isActive: dto.isActive,
      },
      create: {
        schoolId,
        moduleKey: dto.moduleKey,
        isActive: dto.isActive,
      },
    });
  }

  async listMinistryUsers() {
    const users = await this.prisma.user.findMany({
      where: { isMinistryAdmin: true },
      select: {
        id: true,
        username: true,
        fullName: true,
        ministryTitle: true,
        ministryPermissions: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((u) => ({
      ...u,
      ministryPermissions: normalizeMinistryPermissions(u.ministryPermissions),
    }));
  }

  async createMinistryUser(dto: CreateMinistryUserDto) {
    const username = dto.username.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { username } });
    if (existing) {
      throw new ConflictException('Username is already taken');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const permissions = normalizeMinistryPermissions(dto.permissions);

    const created = await this.prisma.user.create({
      data: {
        username,
        passwordHash,
        fullName: dto.fullName.trim(),
        isSuperAdmin: false,
        isMinistryAdmin: true,
        ministryTitle: dto.ministryTitle?.trim() || 'وزارة التربية والتعليم',
        ministryPermissions: permissions as unknown as Prisma.InputJsonValue,
        mustChangePassword: false,
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        ministryTitle: true,
        ministryPermissions: true,
        isActive: true,
        createdAt: true,
      },
    });

    return {
      ...created,
      ministryPermissions: permissions,
    };
  }

  async updateMinistryUser(userId: string, dto: UpdateMinistryUserDto) {
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, isMinistryAdmin: true },
    });
    if (!existing) {
      throw new NotFoundException('Ministry user not found');
    }

    const currentPerms = normalizeMinistryPermissions(existing.ministryPermissions);
    const nextPerms = dto.permissions
      ? normalizeMinistryPermissions({ ...currentPerms, ...dto.permissions })
      : currentPerms;

    const shouldRevoke =
      dto.isActive === false || dto.permissions !== undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
          ...(dto.ministryTitle !== undefined
            ? { ministryTitle: dto.ministryTitle.trim() || null }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.permissions !== undefined
            ? { ministryPermissions: nextPerms as unknown as Prisma.InputJsonValue }
            : {}),
        },
        select: {
          id: true,
          username: true,
          fullName: true,
          ministryTitle: true,
          ministryPermissions: true,
          isActive: true,
          createdAt: true,
        },
      });

      if (shouldRevoke) {
        await revokeUserSessionsTx(tx, userId);
      }

      return row;
    });

    if (shouldRevoke) {
      notifyUsersRevoked([userId]);
    }

    return {
      ...updated,
      ministryPermissions: nextPerms,
    };
  }
}
