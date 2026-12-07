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
import {
  MINISTRY_KEY,
  PERMISSIONS_KEY,
  ROLES_KEY,
  SUPER_ADMIN_KEY,
} from '../decorators/roles.decorator';
import { resolveEffectivePermissions } from '../roles/custom-roles.service';

/**
 * Enforces Super Admin, per-school RBAC roles, and CustomRole permissions using SchoolMembership.
 * Populates `request.schoolId`, `request.schoolRoles`, and `request.schoolPermissions`.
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

    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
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

    const hasRoleConstraint = !!requiredRoles && requiredRoles.length > 0;
    const hasPermConstraint =
      !!requiredPermissions && requiredPermissions.length > 0;

    if (!hasRoleConstraint && !hasPermConstraint) {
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
        customRoles: {
          include: {
            customRole: {
              select: {
                id: true,
                key: true,
                isActive: true,
                permissions: true,
              },
            },
          },
        },
        school: { select: { isActive: true } },
      },
    });

    if (!membership || !membership.isActive || !membership.school.isActive) {
      throw new ForbiddenException('No active membership in this school');
    }

    const userRoles = membership.roles.map((r) => r.role);
    const effectivePermissions = resolveEffectivePermissions(
      userRoles,
      membership.customRoles.map((cr) => cr.customRole),
    );
    const permSet = new Set(effectivePermissions);

    const matchesRole = hasRoleConstraint
      ? requiredRoles!.some((role) => userRoles.includes(role))
      : false;
    const matchesPerm = hasPermConstraint
      ? requiredPermissions!.some((perm) => permSet.has(perm))
      : false;

    if (!matchesRole && !matchesPerm) {
      throw new ForbiddenException('Insufficient permissions in this school');
    }

    request.schoolId = schoolId;
    request.schoolRoles = userRoles;
    request.schoolPermissions = effectivePermissions;
    request.membershipId = membership.id;
    return true;
  }
}
