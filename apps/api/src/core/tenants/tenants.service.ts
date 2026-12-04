import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleKey, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSchoolDto, ToggleSchoolModuleDto } from './dto/tenants.dto';

@Injectable()
export class TenantsService {
  constructor(private readonly prisma: PrismaService) {}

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
}
