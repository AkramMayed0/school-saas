import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ModuleKey } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { REQUIRED_MODULE_KEY } from '../decorators/require-module.decorator';
import { resolveSchoolIdFromRequest } from './roles.guard';

/**
 * Enforces SaaS modular feature gating per school (tenant).
 * Reads `schoolId` from `x-school-id` header, route params, or query.
 */
@Injectable()
export class ModuleAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredModule = this.reflector.getAllAndOverride<ModuleKey>(
      REQUIRED_MODULE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredModule) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const resolvedSchoolId = resolveSchoolIdFromRequest(request);
    if (
      request.schoolId &&
      resolvedSchoolId &&
      request.schoolId !== resolvedSchoolId
    ) {
      throw new BadRequestException(
        'Conflicting verified schoolId and request schoolId context',
      );
    }
    const schoolId = request.schoolId || resolvedSchoolId;

    if (!schoolId) {
      throw new BadRequestException('Missing x-school-id header or schoolId parameter');
    }

    const schoolModule = await this.prisma.schoolModule.findUnique({
      where: {
        schoolId_moduleKey: {
          schoolId,
          moduleKey: requiredModule,
        },
      },
      include: {
        school: { select: { isActive: true } },
      },
    });

    if (!schoolModule || !schoolModule.school.isActive || !schoolModule.isActive) {
      throw new ForbiddenException(
        `Module ${requiredModule} is not active for this school`,
      );
    }

    if (schoolModule.expiresAt && schoolModule.expiresAt < new Date()) {
      throw new ForbiddenException(
        `Module ${requiredModule} subscription has expired for this school`,
      );
    }

    request.schoolId = schoolId;
    return true;
  }
}
