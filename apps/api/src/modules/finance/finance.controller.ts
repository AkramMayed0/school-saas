import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../core/decorators/current-user.decorator';
import { RequireModule } from '../../core/decorators/require-module.decorator';
import { RequirePermission, Roles } from '../../core/decorators/roles.decorator';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../../core/guards/module-access.guard';
import { RolesGuard } from '../../core/guards/roles.guard';
import {
  CreateBulkInvoiceDto,
  CreateInvoiceDto,
  RecordPaymentDto,
  UpdateInvoiceDto,
} from './dto/finance.dto';
import { FinanceService } from './finance.service';

@UseGuards(JwtAuthGuard, ModuleAccessGuard, RolesGuard)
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
}
