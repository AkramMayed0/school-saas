import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { SchoolRole, StudentStatus } from '@prisma/client';
import type { CustomFieldFilterInput } from '@school-saas/shared';
import { AuthUserPayload, CurrentUser } from '../decorators/current-user.decorator';
import { RequirePermission, Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RateLimit, RateLimitGuard } from '../guards/rate-limit.guard';
import { RolesGuard } from '../guards/roles.guard';
import {
  AutoAssignClassroomsDto,
  BulkImportStudentsDto,
  CreateAcademicYearDto,
  CreateClassroomDto,
  CreateGradeDto,
  CreateStaffDto,
  CreateTeacherAssignmentDto,
  CreateStudentDto,
  CreateSubjectDto,
  CreateTimetableSlotDto,
  ResetStudentPasswordDto,
  RolloverAcademicYearDto,
  SaveDashboardLayoutDto,
  SwapTimetableSlotsDto,
  UpdateClassroomDto,
  UpdateClassroomPeriodsDto,
  UpdateEnrollmentConfigDto,
  UpdateStaffDto,
  UpdateStudentDto,
  UpdateStudentLifecycleDto,
  UpdateStudentPolicyDto,
  UpdateTimetableSlotDto,
} from './dto/school-admin.dto';
import { SchoolAdminService } from './school-admin.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
@Controller('school-admin')
export class SchoolAdminController {
  constructor(private readonly schoolAdminService: SchoolAdminService) {}

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @RequirePermission('overview.view', 'academic.view')
  @Get('overview')
  getOverview(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.schoolAdminService.getOverview(
      req.schoolId,
      user.userId,
      req.schoolRoles,
    );
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Get('dashboard-layout')
  getDashboardLayout(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.schoolAdminService.getDashboardLayout(req.schoolId, user.userId);
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Put('dashboard-layout')
  saveDashboardLayout(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: SaveDashboardLayoutDto,
  ) {
    return this.schoolAdminService.saveDashboardLayout(
      req.schoolId,
      user.userId,
      dto,
    );
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Delete('dashboard-layout')
  resetDashboardLayout(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.schoolAdminService.resetDashboardLayout(req.schoolId, user.userId);
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Get('alerts')
  getSmartAlerts(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.schoolAdminService.getSmartAlerts(req.schoolId, user.userId);
  }

  @RequirePermission('academic.view', 'students.view', 'custom_fields.manage')
  @Get('enrollment-config')
  getEnrollmentConfig(@Req() req: { schoolId: string }) {
    return this.schoolAdminService.getEnrollmentConfig(req.schoolId);
  }

  @RequirePermission('academic.manage', 'custom_fields.manage')
  @Put('enrollment-config')
  updateEnrollmentConfig(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: UpdateEnrollmentConfigDto,
  ) {
    return this.schoolAdminService.updateEnrollmentConfig(req.schoolId, dto, {
      actorUserId: user.userId,
      ipAddress: req.ip ?? null,
      userAgent: typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });
  }

  @Post('academic-years')
  createAcademicYear(
    @Req() req: { schoolId: string },
    @Body() dto: CreateAcademicYearDto,
  ) {
    return this.schoolAdminService.createAcademicYear(req.schoolId, dto);
  }

  @Post('academic-years/:id/activate')
  activateAcademicYear(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
  ) {
    return this.schoolAdminService.activateAcademicYear(req.schoolId, id);
  }

  @Post('academic-years/rollover')
  rolloverAcademicYear(
    @Req() req: { schoolId: string },
    @Body() dto: RolloverAcademicYearDto,
  ) {
    return this.schoolAdminService.rolloverAcademicYear(req.schoolId, dto);
  }

  @Get('academic-years/:id/rollover-preview')
  previewRolloverByGrades(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
  ) {
    return this.schoolAdminService.previewRolloverByGrades(req.schoolId, id);
  }

  @Post('classrooms/auto-assign')
  autoAssignUnassignedStudents(
    @Req() req: { schoolId: string },
    @Body() dto: AutoAssignClassroomsDto,
  ) {
    return this.schoolAdminService.autoAssignUnassignedStudents(req.schoolId, dto);
  }

  @Post('grades')
  createGrade(@Req() req: { schoolId: string }, @Body() dto: CreateGradeDto) {
    return this.schoolAdminService.createGrade(req.schoolId, dto);
  }

  @Post('classrooms')
  createClassroom(
    @Req() req: { schoolId: string },
    @Body() dto: CreateClassroomDto,
  ) {
    return this.schoolAdminService.createClassroom(req.schoolId, dto);
  }

  @Patch('classrooms/:id')
  updateClassroom(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
    @Body() dto: UpdateClassroomDto,
  ) {
    return this.schoolAdminService.updateClassroom(req.schoolId, id, dto);
  }

  @Delete('classrooms/:id')
  deleteClassroom(@Req() req: { schoolId: string }, @Param('id') id: string) {
    return this.schoolAdminService.deleteClassroom(req.schoolId, id);
  }

  @RequirePermission('staff.view', 'staff.manage')
  @Get('staff')
  listStaff(@Req() req: { schoolId: string }) {
    return this.schoolAdminService.listStaff(req.schoolId);
  }

  @RequirePermission('staff.manage')
  @Post('staff')
  createStaff(
    @Req()
    req: {
      schoolId: string;
      schoolRoles: SchoolRole[];
      schoolPermissions: string[];
    },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateStaffDto,
  ) {
    return this.schoolAdminService.createStaff(req.schoolId, dto, {
      userId: user.userId,
      schoolRoles: req.schoolRoles,
      schoolPermissions: req.schoolPermissions,
    });
  }

  @RequirePermission('parents.view', 'parents.manage')
  @Get('parents')
  listParents(@Req() req: { schoolId: string }) {
    return this.schoolAdminService.listParents(req.schoolId);
  }

  @RequirePermission('parents.manage')
  @Post('parents/:userId/reset-password')
  resetParentPassword(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Param('userId') userId: string,
    @Body() dto: ResetStudentPasswordDto,
  ) {
    return this.schoolAdminService.resetParentPassword(
      req.schoolId,
      userId,
      dto,
      user.userId,
    );
  }

  private parseFiltersParam(raw?: string): CustomFieldFilterInput[] | undefined {
    if (!raw || !raw.trim()) return undefined;
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        throw new Error('filters must be an array');
      }
      return parsed as CustomFieldFilterInput[];
    } catch {
      throw new BadRequestException('Invalid filters JSON parameter');
    }
  }

  @RequirePermission('students.export')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60, 'EXPORT_IMPORT')
  @Get('students/export')
  async exportStudentsCsv(
    @Req()
    req: {
      schoolId: string;
      schoolRoles: SchoolRole[];
      ip?: string;
      headers?: Record<string, string | string[] | undefined>;
    },
    @CurrentUser() user: AuthUserPayload,
    @Res() res: Response,
    @Query('classroomId') classroomId?: string,
    @Query('status') status?: StudentStatus,
    @Query('search') search?: string,
    @Query('filters') filters?: string,
  ) {
    const ua = req.headers?.['user-agent'];
    const result = await this.schoolAdminService.exportStudentsCsv(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      {
        ipAddress: req.ip ?? null,
        userAgent: typeof ua === 'string' ? ua : null,
      },
      {
        classroomId: classroomId?.trim() || undefined,
        status: status || undefined,
        search: search?.trim() || undefined,
        filters: this.parseFiltersParam(filters),
      },
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    return res.send(result.csv);
  }

  @RequirePermission('students.view')
  @Get('students/completeness')
  getStudentCompleteness(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Query('classroomId') classroomId?: string,
  ) {
    return this.schoolAdminService.getStudentCompletenessReport(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      classroomId?.trim() || undefined,
    );
  }

  @RequirePermission('students.import')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60, 'EXPORT_IMPORT')
  @Get('students/import-template')
  async getImportTemplate(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @Res() res: Response,
  ) {
    const result = await this.schoolAdminService.getStudentImportTemplateCsv(
      req.schoolId,
      req.schoolRoles,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    return res.send(result.csv);
  }

  @RequirePermission('students.import')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60, 'EXPORT_IMPORT')
  @Post('students/bulk-preview')
  @Header('Cache-Control', 'no-store')
  previewBulkImportStudents(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @Body() dto: BulkImportStudentsDto,
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.schoolAdminService.previewBulkImportStudents(
      req.schoolId,
      dto,
      req.schoolRoles,
      user.userId,
    );
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @RequirePermission('students.view')
  @Get('students')
  listStudents(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Query('classroomId') classroomId?: string,
    @Query('status') status?: StudentStatus,
    @Query('search') search?: string,
    @Query('filters') filters?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('paginated') paginated?: string,
  ) {
    return this.schoolAdminService.listStudents(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      {
        classroomId: classroomId?.trim() || undefined,
        status: status || undefined,
        search: search?.trim() || undefined,
        filters: this.parseFiltersParam(filters),
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        paginated: paginated === 'true',
      },
    );
  }

  @RequirePermission('students.create')
  @Post('students')
  createStudent(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateStudentDto,
  ) {
    return this.schoolAdminService.createStudent(
      req.schoolId,
      dto,
      user.userId,
      req.schoolRoles,
    );
  }

  @RequirePermission('students.edit')
  @Patch('students/:id')
  updateStudent(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
  ) {
    return this.schoolAdminService.updateStudent(
      req.schoolId,
      id,
      dto,
      user.userId,
      req.schoolRoles,
    );
  }

  @RequirePermission('students.edit')
  @Patch('students/:id/lifecycle')
  updateStudentLifecycle(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateStudentLifecycleDto,
  ) {
    return this.schoolAdminService.updateStudentLifecycle(
      req.schoolId,
      id,
      dto,
      user.userId,
      req.schoolRoles,
    );
  }

  @RequirePermission('students.edit')
  @Post('students/:id/regenerate-code')
  regenerateParentCode(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    return this.schoolAdminService.regenerateParentCode(
      req.schoolId,
      id,
      user.userId,
      req.schoolRoles,
    );
  }

  @RequirePermission('students.edit')
  @UseGuards(RateLimitGuard)
  @RateLimit(15, 60, 'SENSITIVE_WRITE')
  @Post('students/:id/reset-password')
  resetStudentPassword(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: ResetStudentPasswordDto,
  ) {
    return this.schoolAdminService.resetStudentPassword(
      req.schoolId,
      id,
      dto,
      user.userId,
      req.schoolRoles,
    );
  }

  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60, 'EXPORT_IMPORT')
  @RequirePermission('students.import')
  @Post('students/bulk')
  @Header('Cache-Control', 'no-store')
  bulkImportStudents(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: BulkImportStudentsDto,
  ) {
    return this.schoolAdminService.bulkImportStudents(
      req.schoolId,
      dto,
      user.userId,
      req.schoolRoles,
    );
  }

  @RequirePermission('staff.manage')
  @Patch('staff/:id')
  updateStaff(
    @Req()
    req: {
      schoolId: string;
      schoolRoles: SchoolRole[];
      schoolPermissions: string[];
    },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.schoolAdminService.updateStaff(req.schoolId, id, dto, {
      userId: user.userId,
      schoolRoles: req.schoolRoles,
      schoolPermissions: req.schoolPermissions,
    });
  }

  @Post('staff/:id/reset-password')
  resetStaffPassword(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: ResetStudentPasswordDto,
  ) {
    return this.schoolAdminService.resetStaffPassword(
      req.schoolId,
      id,
      dto,
      user.userId,
    );
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Get('subjects')
  listSubjects(@Req() req: { schoolId: string }) {
    return this.schoolAdminService.listSubjects(req.schoolId);
  }

  @Post('subjects')
  createSubject(@Req() req: { schoolId: string }, @Body() dto: CreateSubjectDto) {
    return this.schoolAdminService.createSubject(req.schoolId, dto);
  }

  @Delete('subjects/:id')
  deleteSubject(@Req() req: { schoolId: string }, @Param('id') id: string) {
    return this.schoolAdminService.deleteSubject(req.schoolId, id);
  }

  @Patch('classrooms/:id/periods')
  updateClassroomPeriods(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
    @Body() dto: UpdateClassroomPeriodsDto,
  ) {
    return this.schoolAdminService.updateClassroomPeriods(req.schoolId, id, dto);
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
    SchoolRole.PARENT,
    SchoolRole.STUDENT,
  )
  @Get('timetable')
  listTimetable(
    @Req() req: { schoolId: string },
    @Query('classroomId') classroomId?: string,
  ) {
    return this.schoolAdminService.listTimetable(req.schoolId, classroomId);
  }

  @Post('timetable')
  createTimetableSlot(
    @Req() req: { schoolId: string },
    @Body() dto: CreateTimetableSlotDto,
  ) {
    return this.schoolAdminService.createTimetableSlot(req.schoolId, dto);
  }

  @Patch('timetable/:id')
  updateTimetableSlot(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
    @Body() dto: UpdateTimetableSlotDto,
  ) {
    return this.schoolAdminService.updateTimetableSlot(req.schoolId, id, dto);
  }

  @Post('timetable/swap')
  swapTimetableSlots(
    @Req() req: { schoolId: string },
    @Body() dto: SwapTimetableSlotsDto,
  ) {
    return this.schoolAdminService.swapTimetableSlots(req.schoolId, dto);
  }

  @Delete('timetable/:id')
  deleteTimetableSlot(@Req() req: { schoolId: string }, @Param('id') id: string) {
    return this.schoolAdminService.deleteTimetableSlot(req.schoolId, id);
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Get('teacher-assignments')
  listTeacherAssignments(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.schoolAdminService.listTeacherAssignments(
      req.schoolId,
      user.userId,
      req.schoolRoles,
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL, SchoolRole.SUPERVISOR)
  @Post('teacher-assignments')
  createTeacherAssignment(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateTeacherAssignmentDto,
  ) {
    return this.schoolAdminService.createTeacherAssignment(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      dto,
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL, SchoolRole.SUPERVISOR)
  @Delete('teacher-assignments/:id')
  deleteTeacherAssignment(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    return this.schoolAdminService.deleteTeacherAssignment(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      id,
    );
  }

  @RequirePermission('students.view', 'academic.view')
  @Get('student-policy')
  getStudentPolicy(@Req() req: { schoolId: string }) {
    return this.schoolAdminService.getStudentPolicy(req.schoolId);
  }

  @RequirePermission('students.edit', 'academic.manage')
  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @Put('student-policy')
  updateStudentPolicy(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: UpdateStudentPolicyDto,
  ) {
    return this.schoolAdminService.updateStudentPolicy(req.schoolId, dto, {
      actorUserId: user.userId,
      ipAddress: req.ip ?? null,
      userAgent: typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });
  }
}
