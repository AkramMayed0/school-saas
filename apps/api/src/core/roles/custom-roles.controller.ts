import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../decorators/current-user.decorator';
import { RequirePermission, Roles } from '../decorators/roles.decorator';
import { AuditActorContext } from '../custom-fields/custom-fields.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RateLimit, RateLimitGuard } from '../guards/rate-limit.guard';
import { RolesGuard } from '../guards/roles.guard';
import { CustomRolesService } from './custom-roles.service';
import { CreateCustomRoleDto, UpdateCustomRoleDto } from './dto/custom-roles.dto';

function buildActor(
  user: AuthUserPayload,
  req: { ip?: string; headers?: Record<string, string | string[] | undefined> },
): AuditActorContext {
  const ua = req.headers?.['user-agent'];
  return {
    actorUserId: user.userId,
    ipAddress: req.ip ?? null,
    userAgent: typeof ua === 'string' ? ua : null,
  };
}

@UseGuards(JwtAuthGuard, RolesGuard, RateLimitGuard)
@Controller('roles')
export class CustomRolesController {
  constructor(private readonly customRolesService: CustomRolesService) {}

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage', 'staff.view', 'staff.manage')
  @RateLimit(60, 60, 'SENSITIVE_READ')
  @Get('tree-catalog')
  getCatalog() {
    return this.customRolesService.getCatalog();
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage', 'staff.view', 'staff.manage')
  @RateLimit(60, 60, 'SENSITIVE_READ')
  @Get()
  listRoles(@Req() req: { schoolId: string }) {
    return this.customRolesService.listRoles(req.schoolId);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage')
  @RateLimit(10, 60, 'SENSITIVE_WRITE')
  @Post('initialize-defaults')
  initializeDefaults(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.customRolesService.initializeDefaultRoles(req.schoolId, buildActor(user, req));
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage')
  @RateLimit(20, 60, 'SENSITIVE_WRITE')
  @Post()
  createRole(
    @Req() req: { schoolId: string; schoolRoles?: SchoolRole[]; schoolPermissions?: string[]; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateCustomRoleDto,
  ) {
    return this.customRolesService.createRole(
      req.schoolId,
      dto,
      buildActor(user, req),
      { schoolRoles: req.schoolRoles ?? [], schoolPermissions: req.schoolPermissions ?? [] },
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage')
  @RateLimit(20, 60, 'SENSITIVE_WRITE')
  @Patch(':id')
  updateRole(
    @Req() req: { schoolId: string; schoolRoles?: SchoolRole[]; schoolPermissions?: string[]; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateCustomRoleDto,
  ) {
    return this.customRolesService.updateRole(
      req.schoolId,
      id,
      dto,
      buildActor(user, req),
      { schoolRoles: req.schoolRoles ?? [], schoolPermissions: req.schoolPermissions ?? [] },
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage')
  @RateLimit(15, 60, 'SENSITIVE_WRITE')
  @Delete(':id')
  deleteRole(
    @Req() req: { schoolId: string; schoolRoles?: SchoolRole[]; schoolPermissions?: string[]; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    return this.customRolesService.deleteRole(
      req.schoolId,
      id,
      buildActor(user, req),
      { schoolRoles: req.schoolRoles ?? [], schoolPermissions: req.schoolPermissions ?? [] },
    );
  }
}
