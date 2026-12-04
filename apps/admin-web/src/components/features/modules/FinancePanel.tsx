'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CreditCard,
  Download,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { exportToCsv } from '@/lib/csv';
import { printPaymentReceipt } from '@/lib/print';
import { Locale } from '@/lib/design-tokens';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  Surface,
} from '@/components/ui';
import { toast } from '@/components/ui/Toast';

interface PaymentItem {
  id: string;
  amount: string;
  method: string;
  paidAt: string;
}

interface InvoiceItem {
  id: string;
  title: string;
  amount: string;
  status: string;
  dueDate: string;
  studentProfile: {
    id: string;
    user: { fullName: string };
    classroom?: { name: string; grade?: { name: string } } | null;
  };
  payments: PaymentItem[];
}

type StatusFilter = 'ALL' | 'PAID' | 'PARTIAL' | 'PENDING' | 'OVERDUE';

const METHOD_LABELS_AR: Record<string, string> = {
  CASH: 'نقدي',
  BANK_TRANSFER: 'تحويل بنكي',
  CARD: 'بطاقة / مدى',
};

export function FinancePanel({
  schoolId,
  schoolName = 'المدرسة',
  students,
  classrooms = [],
  locale,
}: {
  schoolId: string;
  schoolName?: string;
  students: { id: string; user: { fullName: string } }[];
  classrooms?: { id: string; name: string; grade: { name: string } }[];
  locale: Locale;
}) {
  const isAr = locale === 'ar';
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  // Create / Edit Invoice Modal
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceItem | null>(null);
  const [issueScope, setIssueScope] = useState<'student' | 'classroom'>('student');
  const [studentProfileId, setStudentProfileId] = useState(students[0]?.id || '');
  const [classroomId, setClassroomId] = useState(classrooms[0]?.id || '');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [savingInvoice, setSavingInvoice] = useState(false);

  // Payment & History Modal
  const [paymentTarget, setPaymentTarget] = useState<InvoiceItem | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [savingPayment, setSavingPayment] = useState(false);

  useEffect(() => {
    if (!studentProfileId && students[0]?.id) setStudentProfileId(students[0].id);
  }, [students, studentProfileId]);

  useEffect(() => {
    if (!classroomId && classrooms[0]?.id) setClassroomId(classrooms[0].id);
  }, [classrooms, classroomId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await apiFetch<InvoiceItem[]>('/finance/invoices', { schoolId });
      setInvoices(list);
      setPaymentTarget((prev) =>
        prev ? list.find((item) => item.id === prev.id) ?? null : null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [schoolId]);

  useEffect(() => {
    load();
  }, [load]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const summary = useMemo(() => {
    const totalBilled = invoices.reduce((s, i) => s + Number(i.amount), 0);
    const totalPaid = invoices.reduce(
      (s, i) => s + i.payments.reduce((ps, p) => ps + Number(p.amount), 0),
      0,
    );
    const outstanding = Math.max(0, totalBilled - totalPaid);
    const collectionPct =
      totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 0;
    const unpaidCount = invoices.filter((i) => i.status !== 'PAID').length;
    return { totalBilled, totalPaid, outstanding, collectionPct, unpaidCount };
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const isOverdue =
        inv.status !== 'PAID' && inv.dueDate && inv.dueDate.slice(0, 10) < todayIso;

      if (statusFilter === 'OVERDUE' && !isOverdue) return false;
      if (
        statusFilter !== 'ALL' &&
        statusFilter !== 'OVERDUE' &&
        inv.status !== statusFilter
      ) {
        return false;
      }

      if (
        q &&
        !inv.title.toLowerCase().includes(q) &&
        !inv.studentProfile.user.fullName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [invoices, search, statusFilter, todayIso]);

  function openCreateInvoice() {
    setEditingInvoice(null);
    setIssueScope('student');
    setTitle('');
    setAmount('');
    setDueDate(new Date().toISOString().slice(0, 10));
    setInvoiceModalOpen(true);
  }

  function openEditInvoice(inv: InvoiceItem) {
    setEditingInvoice(inv);
    setTitle(inv.title);
    setAmount(String(inv.amount));
    setDueDate(inv.dueDate ? inv.dueDate.slice(0, 10) : todayIso);
    setInvoiceModalOpen(true);
  }

  function openPaymentModal(inv: InvoiceItem) {
    const paid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
    const rem = Math.max(0, Number(inv.amount) - paid);
    setPaymentTarget(inv);
    setPayAmount(rem > 0 ? String(rem) : '');
    setPayMethod('CASH');
  }

  async function submitInvoiceForm(e: React.FormEvent) {
    e.preventDefault();
    setSavingInvoice(true);
    try {
      if (editingInvoice) {
        await apiFetch(`/finance/invoices/${editingInvoice.id}`, {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({
            title,
            amount: Number(amount),
            dueDate,
          }),
        });
        toast.success(isAr ? 'تم تعديل الفاتورة بنجاح' : 'Invoice updated');
      } else if (issueScope === 'classroom' && classroomId) {
        const res = await apiFetch<{ count: number }>('/finance/invoices/bulk', {
          method: 'POST',
          schoolId,
          body: JSON.stringify({
            classroomId,
            title,
            amount: Number(amount),
            dueDate,
          }),
        });
        toast.success(
          isAr
            ? `تم إصدار ${res.count} فاتورة لطلاب الفصل بنجاح`
            : `Issued ${res.count} classroom invoices`,
        );
      } else {
        await apiFetch('/finance/invoices', {
          method: 'POST',
          schoolId,
          body: JSON.stringify({
            studentProfileId,
            title,
            amount: Number(amount),
            dueDate,
          }),
        });
        toast.success(isAr ? 'تم إصدار الفاتورة بنجاح' : 'Invoice issued');
      }
      setInvoiceModalOpen(false);
      setEditingInvoice(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save invoice');
    } finally {
      setSavingInvoice(false);
    }
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentTarget) return;
    const val = Number(payAmount);
    if (!val || val <= 0) {
      toast.error(isAr ? 'أدخل مبلغاً صحيحاً' : 'Enter a valid amount');
      return;
    }
    setSavingPayment(true);
    try {
      await apiFetch(`/finance/invoices/${paymentTarget.id}/payments`, {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ amount: val, method: payMethod }),
      });
      toast.success(
        isAr
          ? `تم تسجيل دفعة بمبلغ ${val.toLocaleString()}`
          : `Payment of ${val} recorded`,
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSavingPayment(false);
    }
  }

  async function removeInvoice(id: string) {
    try {
      await apiFetch(`/finance/invoices/${id}`, { method: 'DELETE', schoolId });
      toast.success(isAr ? 'تم حذف الفاتورة' : 'Invoice deleted');
      if (paymentTarget?.id === id) setPaymentTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete invoice');
    }
  }

  const filterOptions: { id: StatusFilter; label: string }[] = [
    { id: 'ALL', label: isAr ? 'الكل' : 'All' },
    { id: 'PENDING', label: isAr ? 'معلقة' : 'Pending' },
    { id: 'PARTIAL', label: isAr ? 'جزئية' : 'Partial' },
    { id: 'PAID', label: isAr ? 'مدفوعة' : 'Paid' },
    { id: 'OVERDUE', label: isAr ? 'متأخرة' : 'Overdue' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'المالية والرسوم الدراسية' : 'Tuition & Billing Ledger'}
        subtitle={
          isAr
            ? 'إصدار الفواتير الفردية والجماعية ومتابعة التحصيل والأقساط'
            : 'Issue individual or classroom invoices and track payment installments'
        }
      />

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Surface className="p-3.5">
          <p className="text-[11px] font-medium text-academic-muted">
            {isAr ? 'إجمالي الفواتير' : 'Total Billed'}
          </p>
          <p className="text-[20px] font-semibold font-mono text-academic-text mt-1">
            {summary.totalBilled.toLocaleString()}
          </p>
        </Surface>
        <Surface className="p-3.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-academic-muted">
              {isAr ? 'المحصّل' : 'Collected'}
            </p>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[3px] bg-emerald-50 text-emerald-800 border border-emerald-200">
              {summary.collectionPct}%
            </span>
          </div>
          <p className="text-[20px] font-semibold font-mono text-academic-primary mt-1">
            {summary.totalPaid.toLocaleString()}
          </p>
        </Surface>
        <Surface className="p-3.5">
          <p className="text-[11px] font-medium text-academic-muted">
            {isAr ? 'المتبقي للتحصيل' : 'Outstanding'}
          </p>
          <p className="text-[20px] font-semibold font-mono text-[#846E3E] mt-1">
            {summary.outstanding.toLocaleString()}
          </p>
        </Surface>
        <Surface className="p-3.5">
          <p className="text-[11px] font-medium text-academic-muted">
            {isAr ? 'فواتير غير مسددة' : 'Open Invoices'}
          </p>
          <p className="text-[20px] font-semibold font-mono text-red-700 mt-1">
            {summary.unpaidCount}
          </p>
        </Surface>
      </div>

      {/* Unified Control Bar */}
      <Surface className="p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-52 shrink-0">
            <Search
              className="w-3.5 h-3.5 text-academic-muted absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
            />
            <Input
              placeholder={isAr ? 'بحث بالطالب أو الفاتورة...' : 'Search ledger...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-8 h-8 text-[12px]"
            />
          </div>

          <div className="flex flex-wrap items-center rounded-[4px] border border-academic-border bg-academic-bg p-0.5">
            {filterOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors ${
                  statusFilter === opt.id
                    ? 'bg-academic-surface text-academic-primary shadow-2xs border border-academic-border/60'
                    : 'text-academic-muted hover:text-academic-text'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" size="sm" onClick={openCreateInvoice}>
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'فاتورة جديدة' : 'New Invoice'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={filtered.length === 0}
            onClick={() =>
              exportToCsv(
                `finance-ledger-${todayIso}.csv`,
                isAr
                  ? ['الطالب', 'الفاتورة', 'المبلغ', 'المدفوع', 'المتبقي', 'الاستحقاق', 'الحالة']
                  : ['Student', 'Invoice', 'Amount', 'Paid', 'Remaining', 'Due Date', 'Status'],
                filtered.map((inv) => {
                  const paid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
                  const rem = Math.max(0, Number(inv.amount) - paid);
                  return [
                    inv.studentProfile.user.fullName,
                    inv.title,
                    String(inv.amount),
                    String(paid),
                    String(rem),
                    inv.dueDate ? inv.dueDate.slice(0, 10) : '',
                    inv.status,
                  ];
                }),
              )
            }
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'تصدير' : 'Export'}</span>
          </Button>
        </div>
      </Surface>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا توجد فواتير مطابقة' : 'No invoices found'}
          description={
            isAr
              ? 'اضغط على "فاتورة جديدة" لإصدار فاتورة لطالب أو لجميع طلاب فصل.'
              : 'Click "New Invoice" to issue an invoice.'
          }
        />
      ) : (
        <Surface className="overflow-x-auto">
          <table className="w-full text-[13px] text-start border-collapse">
            <thead>
              <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                <th className="py-2.5 px-3 text-start">{isAr ? 'الطالب' : 'Student'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الفاتورة والاستحقاق' : 'Invoice'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'المبلغ' : 'Amount'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'التحصيل' : 'Collection'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-2.5 px-3 text-end">{isAr ? 'إجراء' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-academic-border">
              {filtered.map((inv) => {
                const total = Number(inv.amount);
                const paid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
                const rem = Math.max(0, total - paid);
                const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
                const due = inv.dueDate ? inv.dueDate.slice(0, 10) : '';
                const isOverdue = inv.status !== 'PAID' && due && due < todayIso;

                const statusLabel = isOverdue
                  ? isAr
                    ? 'متأخرة'
                    : 'OVERDUE'
                  : inv.status === 'PAID'
                    ? isAr
                      ? 'مدفوعة'
                      : 'PAID'
                    : inv.status === 'PARTIAL'
                      ? isAr
                        ? 'جزئية'
                        : 'PARTIAL'
                      : isAr
                        ? 'معلقة'
                        : 'PENDING';

                const statusTone: 'primary' | 'accent' | 'danger' | 'neutral' = isOverdue
                  ? 'danger'
                  : inv.status === 'PAID'
                    ? 'primary'
                    : inv.status === 'PARTIAL'
                      ? 'accent'
                      : 'neutral';

                return (
                  <tr key={inv.id} className="hover:bg-academic-bg/50">
                    <td className="py-2.5 px-3">
                      <p className="font-medium text-academic-text">
                        {inv.studentProfile.user.fullName}
                      </p>
                      {inv.studentProfile.classroom && (
                        <p className="text-[11px] text-academic-muted">
                          {inv.studentProfile.classroom.grade?.name} —{' '}
                          {inv.studentProfile.classroom.name}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="text-academic-text font-medium">{inv.title}</p>
                      {due && (
                        <p
                          className={`inline-flex items-center gap-1 text-[11px] font-mono ${
                            isOverdue ? 'text-red-600' : 'text-academic-muted'
                          }`}
                        >
                          <Calendar className="w-3 h-3" strokeWidth={1.75} />
                          <span>{due}</span>
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold">
                      {total.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 min-w-[140px]">
                      <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                        <span className="text-academic-primary">{paid.toLocaleString()}</span>
                        <span className="text-academic-muted">
                          {rem > 0 ? `-${rem.toLocaleString()}` : '✓'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-academic-bg overflow-hidden border border-academic-border/50">
                        <div
                          className="h-full bg-academic-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone={statusTone}>{statusLabel}</Badge>
                    </td>
                    <td className="py-2.5 px-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant={rem > 0 ? 'secondary' : 'ghost'}
                          onClick={() => openPaymentModal(inv)}
                        >
                          {rem > 0
                            ? isAr
                              ? `تحصيل`
                              : 'Pay'
                            : isAr
                              ? 'الدفعات'
                              : 'History'}
                        </Button>
                        <button
                          type="button"
                          onClick={() => openEditInvoice(inv)}
                          className="p-1.5 rounded-[4px] text-academic-muted hover:text-academic-primary hover:bg-academic-selected transition-colors"
                          title={isAr ? 'تعديل الفاتورة' : 'Edit invoice'}
                        >
                          <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeInvoice(inv.id)}
                          className="p-1.5 rounded-[4px] text-academic-muted hover:text-red-600 hover:bg-red-50 transition-colors"
                          title={isAr ? 'حذف الفاتورة' : 'Delete invoice'}
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Surface>
      )}

      {/* Create / Edit Invoice Modal */}
      <Modal
        open={invoiceModalOpen}
        title={
          editingInvoice
            ? isAr
              ? 'تعديل الفاتورة'
              : 'Edit Invoice'
            : isAr
              ? 'إصدار فاتورة جديدة'
              : 'Issue New Invoice'
        }
        onClose={() => {
          setInvoiceModalOpen(false);
          setEditingInvoice(null);
        }}
      >
        <form onSubmit={submitInvoiceForm} className="space-y-3">
          {!editingInvoice && classrooms.length > 0 && (
            <div className="flex items-center rounded-[4px] border border-academic-border bg-academic-bg p-0.5">
              <button
                type="button"
                onClick={() => setIssueScope('student')}
                className={`flex-1 py-1.5 rounded-[3px] text-[12px] font-medium transition-colors ${
                  issueScope === 'student'
                    ? 'bg-academic-surface text-academic-primary shadow-2xs border border-academic-border/60'
                    : 'text-academic-muted'
                }`}
              >
                {isAr ? 'لطالب محدد' : 'Single Student'}
              </button>
              <button
                type="button"
                onClick={() => setIssueScope('classroom')}
                className={`flex-1 py-1.5 rounded-[3px] text-[12px] font-medium transition-colors ${
                  issueScope === 'classroom'
                    ? 'bg-academic-surface text-academic-primary shadow-2xs border border-academic-border/60'
                    : 'text-academic-muted'
                }`}
              >
                {isAr ? 'لجميع طلاب فصل' : 'Entire Classroom'}
              </button>
            </div>
          )}

          {!editingInvoice && issueScope === 'student' && (
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الطالب' : 'Student'}
              </label>
              <Select
                value={studentProfileId}
                onChange={(e) => setStudentProfileId(e.target.value)}
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user.fullName}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {!editingInvoice && issueScope === 'classroom' && (
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الفصل الدراسي' : 'Classroom'}
              </label>
              <Select value={classroomId} onChange={(e) => setClassroomId(e.target.value)}>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.grade.name} — {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'عنوان الفاتورة / القسط' : 'Invoice Title'}
            </label>
            <Input
              required
              placeholder={isAr ? 'مثال: قسط الفصل الدراسي الثاني' : 'e.g. Term 2 Tuition'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'المبلغ' : 'Amount'}
              </label>
              <Input
                required
                type="number"
                min="1"
                step="0.01"
                placeholder="2500"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'تاريخ الاستحقاق' : 'Due Date'}
              </label>
              <Input
                required
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <Button type="submit" size="sm" disabled={savingInvoice} className="w-full">
            {savingInvoice
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : editingInvoice
                ? isAr
                  ? 'حفظ التعديلات'
                  : 'Save Changes'
                : issueScope === 'classroom'
                  ? isAr
                    ? 'إصدار الفاتورة لجميع طلاب الفصل'
                    : 'Issue Classroom Invoices'
                  : isAr
                    ? 'إصدار الفاتورة'
                    : 'Issue Invoice'}
          </Button>
        </form>
      </Modal>

      {/* Payment Collection & History Modal */}
      <Modal
        open={Boolean(paymentTarget)}
        title={
          paymentTarget
            ? isAr
              ? `تحصيل: ${paymentTarget.studentProfile.user.fullName}`
              : `Payment: ${paymentTarget.studentProfile.user.fullName}`
            : ''
        }
        onClose={() => setPaymentTarget(null)}
      >
        {paymentTarget &&
          (() => {
            const total = Number(paymentTarget.amount);
            const paid = paymentTarget.payments.reduce((s, p) => s + Number(p.amount), 0);
            const rem = Math.max(0, total - paid);

            return (
              <div className="space-y-4">
                <Surface className="p-3 bg-academic-bg/50 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <span className="block text-[10px] text-academic-muted">
                      {isAr ? 'الإجمالي' : 'Total'}
                    </span>
                    <span className="font-mono font-semibold text-[14px]">
                      {total.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-academic-muted">
                      {isAr ? 'المدفوع' : 'Paid'}
                    </span>
                    <span className="font-mono font-semibold text-[14px] text-academic-primary">
                      {paid.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-academic-muted">
                      {isAr ? 'المتبقي' : 'Remaining'}
                    </span>
                    <span className="font-mono font-semibold text-[14px] text-[#846E3E]">
                      {rem.toLocaleString()}
                    </span>
                  </div>
                </Surface>

                {rem > 0 && (
                  <form onSubmit={submitPayment} className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[12px] font-medium">
                            {isAr ? 'المبلغ المحصّل' : 'Amount'}
                          </label>
                          <button
                            type="button"
                            onClick={() => setPayAmount(String(rem))}
                            className="text-[10px] text-academic-primary hover:underline"
                          >
                            {isAr ? 'كامل المتبقي' : 'Full'}
                          </button>
                        </div>
                        <Input
                          required
                          type="number"
                          min="1"
                          max={rem}
                          step="0.01"
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium mb-1">
                          {isAr ? 'طريقة الدفع' : 'Method'}
                        </label>
                        <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                          <option value="CASH">{isAr ? 'نقدي' : 'Cash'}</option>
                          <option value="BANK_TRANSFER">
                            {isAr ? 'تحويل بنكي' : 'Bank Transfer'}
                          </option>
                          <option value="CARD">{isAr ? 'بطاقة / مدى' : 'Card'}</option>
                        </Select>
                      </div>
                    </div>

                    <Button type="submit" size="sm" disabled={savingPayment} className="w-full">
                      <CreditCard className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>
                        {savingPayment
                          ? isAr
                            ? 'جاري التسجيل...'
                            : 'Recording...'
                          : isAr
                            ? 'تسجيل الدفعة'
                            : 'Record Payment'}
                      </span>
                    </Button>
                  </form>
                )}

                {/* Payment History */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-academic-text">
                    <Receipt className="w-3.5 h-3.5 text-academic-primary" strokeWidth={1.75} />
                    <span>
                      {isAr
                        ? `سجل الدفعات (${paymentTarget.payments.length})`
                        : `Payment History (${paymentTarget.payments.length})`}
                    </span>
                  </div>
                  <Surface className="divide-y divide-academic-border max-h-44 overflow-y-auto">
                    {paymentTarget.payments.length === 0 ? (
                      <p className="p-3 text-center text-[12px] text-academic-muted">
                        {isAr ? 'لم يتم تسجيل أي دفعات بعد.' : 'No payments recorded yet.'}
                      </p>
                    ) : (
                      paymentTarget.payments.map((p) => (
                        <div
                          key={p.id}
                          className="px-3 py-2 flex items-center justify-between text-[12px]"
                        >
                          <div>
                            <span className="font-mono font-semibold text-academic-primary">
                              +{Number(p.amount).toLocaleString()}
                            </span>
                            <span className="text-academic-muted text-[11px] ms-2">
                              ({isAr ? METHOD_LABELS_AR[p.method] || p.method : p.method})
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-academic-muted">
                              {p.paidAt ? p.paidAt.slice(0, 10) : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                printPaymentReceipt({
                                  schoolName,
                                  studentName: paymentTarget.studentProfile.user.fullName,
                                  classroomLabel: paymentTarget.studentProfile.classroom
                                    ? `${paymentTarget.studentProfile.classroom.grade?.name || ''} — ${paymentTarget.studentProfile.classroom.name}`
                                    : undefined,
                                  invoiceTitle: paymentTarget.title,
                                  totalAmount: total,
                                  totalPaid: paid,
                                  remaining: rem,
                                  paymentAmount: Number(p.amount),
                                  paymentMethodLabel:
                                    METHOD_LABELS_AR[p.method] || p.method,
                                  paidAt: p.paidAt ? p.paidAt.slice(0, 10) : todayIso,
                                  receiptId: p.id,
                                })
                              }
                              className="p-1 rounded-[4px] text-academic-muted hover:text-academic-primary hover:bg-academic-selected transition-colors"
                              title={isAr ? 'طباعة إيصال سداد' : 'Print Receipt'}
                            >
                              <Printer className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </Surface>
                </div>
              </div>
            );
          })()}
      </Modal>
    </div>
  );
}
