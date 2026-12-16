import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../core/decorators/current-user.decorator';
import { RequireModule } from '../../core/decorators/require-module.decorator';
import { Roles } from '../../core/decorators/roles.decorator';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../../core/guards/module-access.guard';
import { RolesGuard } from '../../core/guards/roles.guard';
import {
  CreateExamGradeDto,
  CreateHomeworkDto,
  GradeSubmissionDto,
  SubmitHomeworkDto,
  UpdateExamGradeDto,
  UpdateGradingConfigDto,
  UpdateHomeworkDto,
} from './dto/homework.dto';
import { HomeworkService } from './homework.service';

@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule(ModuleKey.HOMEWORK)
@Roles(
  SchoolRole.SCHOOL_ADMIN,
  SchoolRole.VICE_PRINCIPAL,
  SchoolRole.SUPERVISOR,
  SchoolRole.TEACHER,
  SchoolRole.PARENT,
  SchoolRole.STUDENT,
)
@Controller('homework')
export class HomeworkController {
  constructor(private readonly homeworkService: HomeworkService) {}

  @Get('grading-config')
  getGradingConfig(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.homeworkService.getGradingConfig(
      req.schoolId,
      user.userId,
      req.schoolRoles,
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @Put('grading-config')
  updateGradingConfig(
    @Req() req: { schoolId: string; ip?: string; headers?: Record<string, string> },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: UpdateGradingConfigDto,
  ) {
    return this.homeworkService.updateGradingConfig(req.schoolId, dto, {
      actorUserId: user.userId,
      ipAddress: req.ip ?? null,
      userAgent: typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Post()
  createHomework(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateHomeworkDto,
  ) {
    return this.homeworkService.createHomework(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      dto,
    );
  }

  @Get('classroom/:classroomId')
  listClassroomHomework(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('classroomId') classroomId: string,
  ) {
    return this.homeworkService.listClassroomHomework(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      classroomId,
    );
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Patch(':homeworkId')
  updateHomework(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('homeworkId') homeworkId: string,
    @Body() dto: UpdateHomeworkDto,
  ) {
    return this.homeworkService.updateHomework(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      homeworkId,
      dto,
    );
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Delete(':homeworkId')
  deleteHomework(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('homeworkId') homeworkId: string,
  ) {
    return this.homeworkService.deleteHomework(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      homeworkId,
    );
  }

  @Roles(SchoolRole.STUDENT)
  @Post(':homeworkId/submit')
  submitHomework(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Param('homeworkId') homeworkId: string,
    @Body() dto: SubmitHomeworkDto,
  ) {
    return this.homeworkService.submitHomework(
      req.schoolId,
      homeworkId,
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
  @Patch('submissions/:submissionId/grade')
  gradeSubmission(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('submissionId') submissionId: string,
    @Body() dto: GradeSubmissionDto,
  ) {
    return this.homeworkService.gradeSubmission(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      submissionId,
      dto,
    );
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Post('grades')
  createExamGrade(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateExamGradeDto,
  ) {
    return this.homeworkService.createExamGrade(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      dto,
    );
  }

  @Get('grades/student/:studentProfileId/summary')
  getStudentGradesSummary(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('studentProfileId') studentProfileId: string,
  ) {
    return this.homeworkService.getStudentGradesSummary(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      studentProfileId,
    );
  }

  @Get('grades/student/:studentProfileId')
  getStudentGrades(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('studentProfileId') studentProfileId: string,
  ) {
    return this.homeworkService.getStudentGrades(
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
  @Get('grades/classroom/:classroomId')
  getClassroomGrades(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('classroomId') classroomId: string,
  ) {
    return this.homeworkService.getClassroomGrades(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      classroomId,
    );
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Patch('grades/:gradeId')
  updateExamGrade(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('gradeId') gradeId: string,
    @Body() dto: UpdateExamGradeDto,
  ) {
    return this.homeworkService.updateExamGrade(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      gradeId,
      dto,
    );
  }

  @Roles(
    SchoolRole.SCHOOL_ADMIN,
    SchoolRole.VICE_PRINCIPAL,
    SchoolRole.SUPERVISOR,
    SchoolRole.TEACHER,
  )
  @Delete('grades/:gradeId')
  deleteExamGrade(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('gradeId') gradeId: string,
  ) {
    return this.homeworkService.deleteExamGrade(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      gradeId,
    );
  }
}
