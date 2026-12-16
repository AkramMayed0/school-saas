import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../core/decorators/current-user.decorator';
import { RequireModule } from '../../core/decorators/require-module.decorator';
import { RequirePermission, Roles } from '../../core/decorators/roles.decorator';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../../core/guards/module-access.guard';
import { RolesGuard } from '../../core/guards/roles.guard';
import {
  CreateBulkInvoiceDto,
  CreateExitPledgeDto,
  CreateInstallmentsDto,
  CreateInvoiceDto,
  RecordPaymentDto,
  UpdateInvoiceDto,
} from './dto/finance.dto';
import { FinanceService } from './finance.service';

@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule(ModuleKey.FINANCE)
@Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL, SchoolRole.PARENT)
@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('finance.view')
  @Get('invoices')
  listSchoolInvoices(@Req() req: { schoolId: string }) {
    return this.financeService.listSchoolInvoices(req.schoolId);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('finance.invoices.manage')
  @Post('invoices')
  createInvoice(@Req() req: { schoolId: string }, @Body() dto: CreateInvoiceDto) {
    return this.financeService.createInvoice(req.schoolId, dto);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('finance.invoices.manage')
  @Post('invoices/bulk')
  createBulkClassroomInvoices(
    @Req() req: { schoolId: string },
    @Body() dto: CreateBulkInvoiceDto,
  ) {
    return this.financeService.createBulkClassroomInvoices(req.schoolId, dto);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('finance.invoices.manage')
  @Patch('invoices/:invoiceId')
  updateInvoice(
    @Req() req: { schoolId: string },
    @Param('invoiceId') invoiceId: string,
    @Body() dto: UpdateInvoiceDto,
  ) {
    return this.financeService.updateInvoice(req.schoolId, invoiceId, dto);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('finance.invoices.manage')
  @Delete('invoices/:invoiceId')
  deleteInvoice(
    @Req() req: { schoolId: string },
    @Param('invoiceId') invoiceId: string,
  ) {
    return this.financeService.deleteInvoice(req.schoolId, invoiceId);
  }

  @RequirePermission('finance.view')
  @Get('invoices/student/:studentProfileId')
  getStudentInvoices(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Param('studentProfileId') studentProfileId: string,
  ) {
    return this.financeService.getStudentInvoices(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      studentProfileId,
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @RequirePermission('finance.payments.record')
  @Post('invoices/:invoiceId/payments')
  recordPayment(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.financeService.recordPayment(
      req.schoolId,
      invoiceId,
      user.userId,
      dto,
    );
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @Post('invoices/installments')
  createInstallments(
    @Req() req: { schoolId: string },
    @Body() dto: CreateInstallmentsDto,
  ) {
    return this.financeService.createInstallments(req.schoolId, dto);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL, SchoolRole.SUPERVISOR)
  @Get('pledges')
  listPledges(
    @Req() req: { schoolId: string },
    @Query('studentProfileId') studentProfileId?: string,
  ) {
    return this.financeService.listPledges(req.schoolId, studentProfileId);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @Post('pledges')
  createPledge(
    @Req() req: { schoolId: string },
    @Body() dto: CreateExitPledgeDto,
  ) {
    return this.financeService.createPledge(req.schoolId, dto);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @Patch('pledges/:pledgeId/fulfill')
  fulfillPledge(
    @Req() req: { schoolId: string },
    @Param('pledgeId') pledgeId: string,
  ) {
    return this.financeService.fulfillPledge(req.schoolId, pledgeId);
  }

  @Roles(SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL)
  @Post('pledges/check-alerts')
  checkDuePledgeAlerts(@Req() req: { schoolId: string }) {
    return this.financeService.checkDuePledgeAlerts(req.schoolId);
  }
}
