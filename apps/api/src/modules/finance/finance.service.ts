import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus, PledgeStatus, SchoolRole, StudentStatus } from '@prisma/client';
import { normalizeStudentPolicyConfig } from '@school-saas/shared';
import { AccessScopeService } from '../../core/access-scope/access-scope.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateBulkInvoiceDto,
  CreateExitPledgeDto,
  CreateInstallmentsDto,
  CreateInvoiceDto,
  RecordPaymentDto,
  UpdateInvoiceDto,
} from './dto/finance.dto';

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessScope: AccessScopeService,
  ) {}

  async createInvoice(schoolId: string, dto: CreateInvoiceDto) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: dto.studentProfileId, schoolId },
    });
    if (!student) {
      throw new NotFoundException('Student not found in this school');
    }

    return this.prisma.feeInvoice.create({
      data: {
        schoolId,
        studentProfileId: dto.studentProfileId,
        title: dto.title.trim(),
        amount: dto.amount,
        dueDate: new Date(dto.dueDate),
        status: InvoiceStatus.PENDING,
      },
    });
  }

  async createBulkClassroomInvoices(schoolId: string, dto: CreateBulkInvoiceDto) {
    const students = await this.prisma.studentProfile.findMany({
      where: { schoolId, classroomId: dto.classroomId, status: StudentStatus.ACTIVE },
      select: { id: true },
    });
    if (students.length === 0) {
      throw new BadRequestException('No students found in this classroom');
    }

    const due = new Date(dto.dueDate);
    const created = await this.prisma.$transaction(
      students.map((st) =>
        this.prisma.feeInvoice.create({
          data: {
            schoolId,
            studentProfileId: st.id,
            title: dto.title.trim(),
            amount: dto.amount,
            dueDate: due,
            status: InvoiceStatus.PENDING,
          },
        }),
      ),
    );
    return { count: created.length };
  }

  async updateInvoice(schoolId: string, invoiceId: string, dto: UpdateInvoiceDto) {
    const invoice = await this.prisma.feeInvoice.findFirst({
      where: { id: invoiceId, schoolId },
      include: { payments: true },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    const nextAmount = dto.amount !== undefined ? dto.amount : Number(invoice.amount);
    const totalPaid = invoice.payments.reduce((s, p) => s + Number(p.amount), 0);
    const nextStatus =
      totalPaid >= nextAmount
        ? InvoiceStatus.PAID
        : totalPaid > 0
          ? InvoiceStatus.PARTIAL
          : InvoiceStatus.PENDING;

    return this.prisma.feeInvoice.update({
      where: { id: invoiceId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
        ...(dto.dueDate !== undefined ? { dueDate: new Date(dto.dueDate) } : {}),
        status: nextStatus,
      },
    });
  }

  async deleteInvoice(schoolId: string, invoiceId: string) {
    const invoice = await this.prisma.feeInvoice.findFirst({
      where: { id: invoiceId, schoolId },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    await this.prisma.feeInvoice.delete({ where: { id: invoiceId } });
    return { ok: true };
  }

  async listSchoolInvoices(schoolId: string) {
    return this.prisma.feeInvoice.findMany({
      where: { schoolId },
      include: {
        studentProfile: {
          include: {
            user: { select: { fullName: true } },
            classroom: { include: { grade: true } },
          },
        },
        payments: {
          orderBy: { paidAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getStudentInvoices(
    schoolId: string,
    userId: string,
    roles: SchoolRole[],
    studentProfileId: string,
  ) {
    await this.accessScope.assertCanAccessStudent(
      schoolId,
      userId,
      roles,
      studentProfileId,
    );
    return this.prisma.feeInvoice.findMany({
      where: { schoolId, studentProfileId },
      include: { payments: true },
      orderBy: { dueDate: 'asc' },
    });
  }

  async recordPayment(
    schoolId: string,
    invoiceId: string,
    recordedById: string,
    dto: RecordPaymentDto,
  ) {
    const invoice = await this.prisma.feeInvoice.findFirst({
      where: { id: invoiceId, schoolId },
      include: { payments: true },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    const totalPaidBefore = invoice.payments.reduce(
      (sum, p) => sum + Number(p.amount),
      0,
    );
    const newTotalPaid = totalPaidBefore + dto.amount;
    const invoiceAmount = Number(invoice.amount);

    const newStatus =
      newTotalPaid >= invoiceAmount
        ? InvoiceStatus.PAID
        : newTotalPaid > 0
          ? InvoiceStatus.PARTIAL
          : InvoiceStatus.PENDING;

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.feePayment.create({
        data: {
          invoiceId,
          amount: dto.amount,
          method: dto.method?.trim() || 'CASH',
          recordedById,
        },
      });

      const updatedInvoice = await tx.feeInvoice.update({
        where: { id: invoiceId },
        data: { status: newStatus },
        include: { payments: true },
      });

      return { payment, invoice: updatedInvoice };
    });
  }

  async createInstallments(schoolId: string, dto: CreateInstallmentsDto) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: dto.studentProfileId, schoolId },
    });
    if (!student) {
      throw new NotFoundException('Student not found in this school');
    }
    if (!dto.installments || dto.installments.length === 0) {
      throw new BadRequestException('At least one installment is required');
    }
    const created = await this.prisma.$transaction(
      dto.installments.map((inst) =>
        this.prisma.feeInvoice.create({
          data: {
            schoolId,
            studentProfileId: dto.studentProfileId,
            title: inst.title.trim(),
            amount: inst.amount,
            dueDate: new Date(inst.dueDate),
            status: InvoiceStatus.PENDING,
          },
        }),
      ),
    );
    return { count: created.length, invoices: created };
  }

  async listPledges(schoolId: string, studentProfileId?: string) {
    return this.prisma.exitPledge.findMany({
      where: {
        schoolId,
        ...(studentProfileId ? { studentProfileId } : {}),
      },
      include: {
        studentProfile: {
          include: {
            user: { select: { fullName: true } },
            classroom: { include: { grade: true } },
          },
        },
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  async createPledge(schoolId: string, dto: CreateExitPledgeDto) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: dto.studentProfileId, schoolId },
    });
    if (!student) {
      throw new NotFoundException('Student not found in this school');
    }
    return this.prisma.exitPledge.create({
      data: {
        schoolId,
        studentProfileId: dto.studentProfileId,
        remainingAmount: dto.remainingAmount,
        dueDate: new Date(dto.dueDate),
        signedByName: dto.signedByName?.trim() || null,
        pledgeNotes: dto.pledgeNotes?.trim() || null,
        status: PledgeStatus.OPEN,
      },
    });
  }

  async fulfillPledge(schoolId: string, pledgeId: string) {
    const pledge = await this.prisma.exitPledge.findFirst({
      where: { id: pledgeId, schoolId },
    });
    if (!pledge) {
      throw new NotFoundException('Pledge not found');
    }
    return this.prisma.exitPledge.update({
      where: { id: pledgeId },
      data: { status: PledgeStatus.FULFILLED },
    });
  }

  async checkDuePledgeAlerts(schoolId: string) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { studentPolicyConfig: true },
    });
    const policy = normalizeStudentPolicyConfig(school?.studentPolicyConfig);
    const thresholdDate = new Date(
      Date.now() + policy.pledgeAlertDaysBefore * 24 * 60 * 60 * 1000,
    );

    const duePledges = await this.prisma.exitPledge.findMany({
      where: {
        schoolId,
        status: PledgeStatus.OPEN,
        alertSentAt: null,
        dueDate: { lte: thresholdDate },
      },
      include: {
        studentProfile: {
          include: {
            user: { select: { fullName: true } },
            parentLinks: { select: { parentUserId: true } },
          },
        },
      },
    });

    if (duePledges.length === 0) {
      return { alertsSent: 0 };
    }

    const adminMemberships = await this.prisma.schoolMembership.findMany({
      where: {
        schoolId,
        isActive: true,
        roles: {
          some: {
            role: { in: [SchoolRole.SCHOOL_ADMIN, SchoolRole.VICE_PRINCIPAL] },
          },
        },
      },
      select: { userId: true },
    });
    const adminUserIds = adminMemberships.map((m) => m.userId);

    const now = new Date();
    for (const pledge of duePledges) {
      const recipientIds = Array.from(
        new Set([
          ...adminUserIds,
          ...pledge.studentProfile.parentLinks.map((l) => l.parentUserId),
        ]),
      );
      const dueStr = pledge.dueDate.toISOString().slice(0, 10);
      await this.prisma.notification.createMany({
        data: recipientIds.map((userId) => ({
          schoolId,
          userId,
          title: `تنبيه قرب انتهاء تعهد سداد — ${pledge.studentProfile.user.fullName}`,
          body: `المبلغ المتبقي ${Number(pledge.remainingAmount)} يستحق بتاريخ ${dueStr}.`,
          type: 'PLEDGE_DUE',
        })),
      });
      await this.prisma.exitPledge.update({
        where: { id: pledge.id },
        data: {
          alertSentAt: now,
          ...(pledge.dueDate < now ? { status: PledgeStatus.OVERDUE } : {}),
        },
      });
    }

    return { alertsSent: duePledges.length };
  }
}
