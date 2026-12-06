import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SchoolRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MINISTRY_KEY, ROLES_KEY, SUPER_ADMIN_KEY } from '../decorators/roles.decorator';

/**
 * Enforces Super Admin and per-school RBAC roles using SchoolMembership.
 * Populates `request.schoolId` and `request.schoolRoles` for downstream handlers.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isSuperAdminOnly = this.reflector.getAllAndOverride<boolean>(
      SUPER_ADMIN_KEY,
      [context.getHandler(), context.getClass()],
    );

    const isMinistryOnly = this.reflector.getAllAndOverride<boolean>(
      MINISTRY_KEY,
      [context.getHandler(), context.getClass()],
    );

    const requiredRoles = this.reflector.getAllAndOverride<SchoolRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      return false;
    }

    if (isSuperAdminOnly) {
      if (!user.isSuperAdmin) {
        throw new ForbiddenException('Super Admin access required');
      }
      return true;
    }

    if (isMinistryOnly) {
      if (!user.isMinistryAdmin && !user.isSuperAdmin) {
        throw new ForbiddenException('Ministry of Education access required');
      }
      return true;
    }

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const schoolId: string | undefined =
      request.headers['x-school-id'] ||
      request.params?.schoolId ||
      request.query?.schoolId;

    if (!schoolId) {
      throw new BadRequestException('Missing x-school-id header or schoolId parameter');
    }

    const membership = await this.prisma.schoolMembership.findUnique({
      where: {
        userId_schoolId: {
          userId: user.userId,
          schoolId,
        },
      },
      include: {
        roles: true,
        school: { select: { isActive: true } },
      },
    });

    if (!membership || !membership.isActive || !membership.school.isActive) {
      throw new ForbiddenException('No active membership in this school');
    }

    const userRoles = membership.roles.map((r) => r.role);
    const hasRole = requiredRoles.some((role) => userRoles.includes(role));

    if (!hasRole) {
      throw new ForbiddenException('Insufficient permissions in this school');
    }

    request.schoolId = schoolId;
    request.schoolRoles = userRoles;
    request.membershipId = membership.id;
    return true;
  }
}
