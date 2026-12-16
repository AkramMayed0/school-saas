import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { RequirePermission } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { AuditLogService } from './audit-log.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@RequirePermission('audit_logs.view')
@Controller('audit-logs')
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  listLogs(
    @Req() req: { schoolId: string },
    @Query('entityType') entityType?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : undefined;
    return this.auditLogService.listForSchool(req.schoolId, {
      entityType: entityType?.trim() || undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }
}
