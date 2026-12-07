import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus, SchoolRole, StudentStatus } from '@prisma/client';
import { AccessScopeService } from '../../core/access-scope/access-scope.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateBulkInvoiceDto,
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
}
