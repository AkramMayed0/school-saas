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
import { RequirePermission, Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RateLimitGuard } from '../guards/rate-limit.guard';
import { RolesGuard } from '../guards/roles.guard';
import { CustomRolesService } from './custom-roles.service';
import { CreateCustomRoleDto, UpdateCustomRoleDto } from './dto/custom-roles.dto';

@UseGuards(JwtAuthGuard, RolesGuard, RateLimitGuard)
@Controller('roles')
export class CustomRolesController {
  constructor(private readonly customRolesService: CustomRolesService) {}

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage', 'staff.view', 'staff.manage')
  @Get('tree-catalog')
  getCatalog() {
    return this.customRolesService.getCatalog();
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage', 'staff.view', 'staff.manage')
  @Get()
  listRoles(@Req() req: { schoolId: string }) {
    return this.customRolesService.listRoles(req.schoolId);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage')
  @Post()
  createRole(
    @Req() req: { schoolId: string },
    @Body() dto: CreateCustomRoleDto,
  ) {
    return this.customRolesService.createRole(req.schoolId, dto);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage')
  @Patch(':id')
  updateRole(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
    @Body() dto: UpdateCustomRoleDto,
  ) {
    return this.customRolesService.updateRole(req.schoolId, id, dto);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('roles.manage')
  @Delete(':id')
  deleteRole(@Req() req: { schoolId: string }, @Param('id') id: string) {
    return this.customRolesService.deleteRole(req.schoolId, id);
  }
}
