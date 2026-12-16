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
  AUTHENTICATED_ONLY_KEY,
  MINISTRY_KEY,
  PERMISSIONS_KEY,
  ROLES_KEY,
  SUPER_ADMIN_KEY,
} from '../decorators/roles.decorator';
import { resolveEffectivePermissions } from '../roles/custom-roles.service';

interface SchoolContextRequest {
  headers?: Record<string, string | string[] | undefined>;
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
}

function extractNormalizedString(value: unknown, sourceLabel: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (Array.isArray(value)) {
    const normalizedItems: string[] = [];
    for (const item of value) {
      if (typeof item !== 'string') {
        throw new BadRequestException(`Invalid ${sourceLabel} value`);
      }
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        normalizedItems.push(trimmed);
      }
    }
    const distinct = [...new Set(normalizedItems)];
    if (distinct.length === 0) return undefined;
    if (distinct.length > 1) {
      throw new BadRequestException(`Conflicting ${sourceLabel} values provided`);
    }
    return distinct[0];
  }
  if (typeof value !== 'string') {
    throw new BadRequestException(`Invalid ${sourceLabel} value`);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Resolves schoolId from x-school-id header, route params, or query while
 * rejecting conflicting values across sources (fail-closed).
 */
export function resolveSchoolIdFromRequest(
  request: SchoolContextRequest,
): string | undefined {
  const headerSchoolId = extractNormalizedString(
    request.headers?.['x-school-id'],
    'x-school-id header',
  );
  const paramSchoolId = extractNormalizedString(
    request.params?.schoolId,
    'schoolId param',
  );
  const querySchoolId = extractNormalizedString(
    request.query?.schoolId,
    'schoolId query',
  );

  const candidates = [headerSchoolId, paramSchoolId, querySchoolId].filter(
    (v): v is string => Boolean(v),
  );
  const unique = [...new Set(candidates)];

  if (unique.length > 1) {
    throw new BadRequestException(
      'Conflicting schoolId values across request header, params, and query',
    );
  }

  return unique[0];
}

/**
 * Enforces Super Admin, Ministry Admin, explicit AuthenticatedOnly, per-school RBAC roles,
 * and CustomRole permissions using SchoolMembership.
 * Fails closed (403) if a route guarded by RolesGuard lacks any explicit access policy metadata.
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

    const isAuthenticatedOnly = this.reflector.getAllAndOverride<boolean>(
      AUTHENTICATED_ONLY_KEY,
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
      if (isAuthenticatedOnly) {
        return true;
      }
      throw new ForbiddenException(
        'Route is missing explicit authorization policy metadata',
      );
    }

    const schoolId = resolveSchoolIdFromRequest(request);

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
