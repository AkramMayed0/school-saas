import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../core/decorators/current-user.decorator';
import { RequireModule } from '../../core/decorators/require-module.decorator';
import { RequirePermission, Roles } from '../../core/decorators/roles.decorator';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../../core/guards/module-access.guard';
import { RolesGuard } from '../../core/guards/roles.guard';
import {
  AssignStudentToBusDto,
  CreateBusDto,
  RecordBusTripEventDto,
  UpdateBusDto,
} from './dto/transport.dto';
import { TransportService } from './transport.service';

@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule(ModuleKey.TRANSPORT)
@Controller('transport')
export class TransportController {
  constructor(private readonly transportService: TransportService) {}

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('transport.view')
  @Get('buses')
  listBuses(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.transportService.listBuses(
      req.schoolId,
      user.userId,
      req.schoolRoles,
    );
  }

  @RequirePermission('transport.manage')
  @Post('buses')
  createBus(@Req() req: { schoolId: string }, @Body() dto: CreateBusDto) {
    return this.transportService.createBus(req.schoolId, dto);
  }

  @RequirePermission('transport.manage')
  @Patch('buses/:busId')
  updateBus(
    @Req() req: { schoolId: string },
    @Param('busId') busId: string,
    @Body() dto: UpdateBusDto,
  ) {
    return this.transportService.updateBus(req.schoolId, busId, dto);
  }

  @RequirePermission('transport.manage')
  @Delete('buses/:busId')
  deleteBus(@Req() req: { schoolId: string }, @Param('busId') busId: string) {
    return this.transportService.deleteBus(req.schoolId, busId);
  }

  @RequirePermission('transport.manage')
  @Post('buses/:busId/assign')
  assignStudent(
    @Req() req: { schoolId: string },
    @Param('busId') busId: string,
    @Body() dto: AssignStudentToBusDto,
  ) {
    return this.transportService.assignStudent(req.schoolId, busId, dto);
  }

  @RequirePermission('transport.manage')
  @Delete('buses/:busId/assign/:studentProfileId')
  unassignStudent(
    @Req() req: { schoolId: string },
    @Param('busId') busId: string,
    @Param('studentProfileId') studentProfileId: string,
  ) {
    return this.transportService.unassignStudent(
      req.schoolId,
      busId,
      studentProfileId,
    );
  }

  @RequirePermission('transport.events')
  @Post('buses/:busId/events')
  recordTripEvent(
    @Req() req: { schoolId: string },
    @Param('busId') busId: string,
    @Body() dto: RecordBusTripEventDto,
  ) {
    return this.transportService.recordTripEvent(req.schoolId, busId, dto);
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('transport.view')
  @Get('student/:studentProfileId/events')
  getStudentEvents(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('studentProfileId') studentProfileId: string,
  ) {
    return this.transportService.getStudentBusEvents(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      studentProfileId,
    );
  }
}
