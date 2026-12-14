import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CustomFieldEntity, SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../decorators/current-user.decorator';
import { RequirePermission, Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RateLimit, RateLimitGuard } from '../guards/rate-limit.guard';
import { RolesGuard } from '../guards/roles.guard';
import { AuditActorContext, CustomFieldsService } from './custom-fields.service';
import {
  ApplyPresetDto,
  CreateCustomFieldDto,
  ReorderCustomFieldsDto,
  UpdateCustomFieldDto,
  UpsertFieldOverridesDto,
} from './dto/custom-fields.dto';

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
@Roles(
  SchoolRole.SCHOOL_ADMIN,
  SchoolRole.VICE_PRINCIPAL,
  SchoolRole.SUPERVISOR,
  SchoolRole.TEACHER,
  SchoolRole.PARENT,
  SchoolRole.STUDENT,
)
@Controller('custom-fields')
export class CustomFieldsController {
  constructor(private readonly customFieldsService: CustomFieldsService) {}

  @RequirePermission('custom_fields.manage')
  @Get()
  getSchema(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[]; schoolPermissions?: string[] },
    @Query('entityType') entityType: CustomFieldEntity = CustomFieldEntity.STUDENT,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.customFieldsService.getSchemaForSchool(
      req.schoolId,
      entityType,
      req.schoolRoles,
      includeInactive === 'true',
      req.schoolPermissions ?? [],
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('custom_fields.manage')
  @RateLimit(30, 60)
  @Post()
  createDefinition(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateCustomFieldDto,
  ) {
    return this.customFieldsService.createDefinition(
      req.schoolId,
      dto,
      buildActor(user, req),
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('custom_fields.manage')
  @RateLimit(30, 60)
  @Patch('reorder')
  reorderDefinitions(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: ReorderCustomFieldsDto,
  ) {
    return this.customFieldsService.reorderDefinitions(
      req.schoolId,
      dto,
      buildActor(user, req),
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('custom_fields.manage')
  @RateLimit(40, 60)
  @Patch(':id')
  updateDefinition(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateCustomFieldDto,
  ) {
    return this.customFieldsService.updateDefinition(
      req.schoolId,
      id,
      dto,
      buildActor(user, req),
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('custom_fields.manage')
  @RateLimit(20, 60)
  @Delete(':id')
  archiveDefinition(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    return this.customFieldsService.archiveOrDeleteDefinition(
      req.schoolId,
      id,
      buildActor(user, req),
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('custom_fields.manage')
  @RateLimit(20, 60)
  @Put('overrides')
  upsertOverrides(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: UpsertFieldOverridesDto,
  ) {
    return this.customFieldsService.upsertOverrides(
      req.schoolId,
      dto,
      buildActor(user, req),
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('custom_fields.manage')
  @RateLimit(10, 60)
  @Post('apply-preset')
  applyPreset(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: ApplyPresetDto,
  ) {
    return this.customFieldsService.applyPreset(
      req.schoolId,
      dto,
      buildActor(user, req),
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('custom_fields.manage')
  @RateLimit(5, 60)
  @Post('migrate-options')
  migrateLegacyOptions(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.customFieldsService.migrateLegacyOptionsForSchool(
      req.schoolId,
      buildActor(user, req),
    );
  }
}
