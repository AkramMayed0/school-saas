import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthUserPayload, CurrentUser } from '../decorators/current-user.decorator';
import { AuthenticatedOnly, SuperAdminOnly } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import {
  CreateMinistryUserDto,
  CreateSchoolDto,
  ToggleSchoolModuleDto,
  UpdateMinistryUserDto,
  UpdateSchoolStatusDto,
} from './dto/tenants.dto';
import { TenantsService } from './tenants.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @AuthenticatedOnly()
  @Get('modules')
  listModuleCatalog() {
    return this.tenantsService.listModuleCatalog();
  }

  @SuperAdminOnly()
  @Get('schools')
  listSchools() {
    return this.tenantsService.listSchools();
  }

  @SuperAdminOnly()
  @Post('schools')
  createSchool(@Body() dto: CreateSchoolDto) {
    return this.tenantsService.createSchool(dto);
  }

  @SuperAdminOnly()
  @Patch('schools/:schoolId/modules')
  toggleSchoolModule(
    @Param('schoolId') schoolId: string,
    @Body() dto: ToggleSchoolModuleDto,
  ) {
    return this.tenantsService.toggleSchoolModule(schoolId, dto);
  }

  @SuperAdminOnly()
  @Patch('schools/:schoolId/status')
  updateSchoolStatus(
    @Param('schoolId') schoolId: string,
    @Body() dto: UpdateSchoolStatusDto,
    @CurrentUser() user: AuthUserPayload,
    @Req() req: Request,
  ) {
    return this.tenantsService.updateSchoolStatus(schoolId, dto.isActive, {
      actorUserId: user.userId,
      ipAddress: req.ip ?? null,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });
  }

  @SuperAdminOnly()
  @Get('ministry-users')
  listMinistryUsers() {
    return this.tenantsService.listMinistryUsers();
  }

  @SuperAdminOnly()
  @Post('ministry-users')
  createMinistryUser(@Body() dto: CreateMinistryUserDto) {
    return this.tenantsService.createMinistryUser(dto);
  }

  @SuperAdminOnly()
  @Patch('ministry-users/:userId')
  updateMinistryUser(
    @Param('userId') userId: string,
    @Body() dto: UpdateMinistryUserDto,
  ) {
    return this.tenantsService.updateMinistryUser(userId, dto);
  }
}
