import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../core/decorators/current-user.decorator';
import { RequireModule } from '../../core/decorators/require-module.decorator';
import { RequirePermission, Roles } from '../../core/decorators/roles.decorator';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../../core/guards/module-access.guard';
import { RolesGuard } from '../../core/guards/roles.guard';
import { AttendanceService } from './attendance.service';
import {
  CreateBehaviorNoteDto,
  RecordAttendanceDto,
} from './dto/attendance.dto';

@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule(ModuleKey.ATTENDANCE)
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @RequirePermission('attendance.record')
  @Post('record')
  recordAttendance(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: RecordAttendanceDto,
  ) {
    return this.attendanceService.recordAttendance(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      dto,
    );
  }

  @RequirePermission('attendance.view')
  @Get('classroom/:classroomId')
  getClassroomAttendance(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('classroomId') classroomId: string,
    @Query('date') date?: string,
  ) {
    return this.attendanceService.getClassroomAttendance(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      classroomId,
      date,
    );
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('attendance.view')
  @Get('student/:studentProfileId')
  getStudentAttendance(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('studentProfileId') studentProfileId: string,
  ) {
    return this.attendanceService.getStudentAttendance(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      studentProfileId,
    );
  }

  @RequirePermission('attendance.behavior')
  @Post('behavior')
  createBehaviorNote(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateBehaviorNoteDto,
  ) {
    return this.attendanceService.createBehaviorNote(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      dto,
    );
  }
}
