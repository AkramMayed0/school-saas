import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../decorators/current-user.decorator';
import { Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import {
  BulkImportStudentsDto,
  CreateAcademicYearDto,
  CreateClassroomDto,
  CreateGradeDto,
  CreateStaffDto,
  CreateStudentDto,
  CreateSubjectDto,
  CreateTimetableSlotDto,
  ResetStudentPasswordDto,
  RolloverAcademicYearDto,
  SwapTimetableSlotsDto,
  UpdateClassroomDto,
  UpdateClassroomPeriodsDto,
  UpdateStaffDto,
  UpdateStudentDto,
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
  @Get('overview')
  getOverview(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.schoolAdminService.getOverview(req.schoolId, user.userId);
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

  @Get('staff')
  listStaff(@Req() req: { schoolId: string }) {
    return this.schoolAdminService.listStaff(req.schoolId);
  }

  @Post('staff')
  createStaff(@Req() req: { schoolId: string }, @Body() dto: CreateStaffDto) {
    return this.schoolAdminService.createStaff(req.schoolId, dto);
  }

  @Get('parents')
  listParents(@Req() req: { schoolId: string }) {
    return this.schoolAdminService.listParents(req.schoolId);
  }

  @Post('parents/:userId/reset-password')
  resetParentPassword(
    @Req() req: { schoolId: string },
    @Param('userId') userId: string,
    @Body() dto: ResetStudentPasswordDto,
  ) {
    return this.schoolAdminService.resetParentPassword(req.schoolId, userId, dto);
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Get('students')
  listStudents(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.schoolAdminService.listStudents(req.schoolId, user.userId);
  }

  @Post('students')
  createStudent(@Req() req: { schoolId: string }, @Body() dto: CreateStudentDto) {
    return this.schoolAdminService.createStudent(req.schoolId, dto);
  }

  @Patch('students/:id')
  updateStudent(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
  ) {
    return this.schoolAdminService.updateStudent(req.schoolId, id, dto);
  }

  @Post('students/:id/regenerate-code')
  regenerateParentCode(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
  ) {
    return this.schoolAdminService.regenerateParentCode(req.schoolId, id);
  }

  @Post('students/:id/reset-password')
  resetStudentPassword(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
    @Body() dto: ResetStudentPasswordDto,
  ) {
    return this.schoolAdminService.resetStudentPassword(req.schoolId, id, dto);
  }

  @Post('students/bulk')
  bulkImportStudents(
    @Req() req: { schoolId: string },
    @Body() dto: BulkImportStudentsDto,
  ) {
    return this.schoolAdminService.bulkImportStudents(req.schoolId, dto);
  }

  @Patch('staff/:id')
  updateStaff(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.schoolAdminService.updateStaff(req.schoolId, id, dto);
  }

  @Post('staff/:id/reset-password')
  resetStaffPassword(
    @Req() req: { schoolId: string },
    @Param('id') id: string,
    @Body() dto: ResetStudentPasswordDto,
  ) {
    return this.schoolAdminService.resetStaffPassword(req.schoolId, id, dto);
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
}
