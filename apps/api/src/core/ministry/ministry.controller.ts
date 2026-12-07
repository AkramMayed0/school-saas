import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AuthUserPayload, CurrentUser } from '../decorators/current-user.decorator';
import { MinistryOnly } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { MinistryService } from './ministry.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@MinistryOnly()
@Controller('ministry')
export class MinistryController {
  constructor(private readonly ministryService: MinistryService) {}

  @Get('overview')
  getOverview(@CurrentUser() user: AuthUserPayload) {
    return this.ministryService.getOverview(user);
  }

  @Get('schools/:schoolId')
  getSchoolDetail(
    @CurrentUser() user: AuthUserPayload,
    @Param('schoolId') schoolId: string,
  ) {
    return this.ministryService.getSchoolDetail(user, schoolId);
  }

  @Get('students')
  searchStudents(
    @CurrentUser() user: AuthUserPayload,
    @Query('q') q?: string,
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: string,
    @Query('studyMode') studyMode?: string,
    @Query('genderTrack') genderTrack?: string,
    @Query('hasScholarship') hasScholarship?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ministryService.searchStudents(user, {
      q,
      schoolId,
      status,
      studyMode,
      genderTrack,
      hasScholarship,
      page,
      limit,
    });
  }

  @Get('students/:studentId')
  getStudentDossier(
    @CurrentUser() user: AuthUserPayload,
    @Param('studentId') studentId: string,
  ) {
    return this.ministryService.getStudentDossier(user, studentId);
  }
}
