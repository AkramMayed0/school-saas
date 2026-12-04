import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { SuperAdminOnly } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { CreateSchoolDto, ToggleSchoolModuleDto } from './dto/tenants.dto';
import { TenantsService } from './tenants.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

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
}
