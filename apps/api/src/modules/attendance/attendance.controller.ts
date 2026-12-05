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
import { Roles } from '../../core/decorators/roles.decorator';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../../core/guards/module-access.guard';
import { RolesGuard } from '../../core/guards/roles.guard';
import { AttendanceService } from './attendance.service';
import {
  CreateBehaviorNoteDto,
  RecordAttendanceDto,
} from './dto/attendance.dto';

@UseGuards(JwtAuthGuard, ModuleAccessGuard, RolesGuard)
@RequireModule(ModuleKey.ATTENDANCE)
@Roles(
  SchoolRole.SCHOOL_ADMIN,
  SchoolRole.VICE_PRINCIPAL,
  SchoolRole.SUPERVISOR,
  SchoolRole.TEACHER,
  SchoolRole.PARENT,
  SchoolRole.STUDENT,
)
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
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

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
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

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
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
