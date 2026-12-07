'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_STUDENT_POLICY_CONFIG,
  EnrollmentType,
  GenderTrack,
  SchoolStudentPolicyConfig,
  StudentScholarshipInfo,
  StudyMode,
} from '@school-saas/shared';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { printStudentReportCard } from '@/lib/print';
import { Locale } from '@/lib/design-tokens';
import { Badge, Button, Drawer, ErrorBanner, Input, Select, Surface } from '@/components/ui';
import { toast } from '@/components/ui/Toast';
import {
  EXIT_REASON_OPTIONS,
  RESPONSIVENESS_OPTIONS,
  STUDENT_STATUS_META,
  StudentLifecycleStatus,
} from '@school-saas/shared';
import {
  CustomFieldDefinition,
  DynamicFieldsForm,
  getCoreFieldConfig,
  SchoolFieldOverride,
} from '@/components/features/settings/DynamicFieldsForm';

export type ExtendedStudentStatus =
  | 'ACTIVE'
  | 'GRADUATED'
  | 'TRANSFERRED'
  | 'WITHDRAWN'
  | 'ON_HOLD'
  | 'REPEATING'
  | 'SUPPLEMENTARY';

export interface StudentDetailItem {
  id: string;
  academicCode: string;
  parentInviteCode: string;
  status?: StudentLifecycleStatus;
  graduatedYear?: string | null;
  exitReason?: string | null;
  responsiveness?: string | null;
  certificateCollected?: boolean;
  statusNote?: string | null;
  enrollmentNumber?: string | null;
  genderTrack?: GenderTrack | null;
  studyMode?: StudyMode | null;
  enrollmentType?: EnrollmentType | null;
  seatBookedPaid?: boolean;
  scholarshipJson?: StudentScholarshipInfo | null;
  initialPassword?: string | null;
  birthDate?: string | null;
  district?: string | null;
  address?: string | null;
  studentPhone?: string | null;
  guardianPhone?: string | null;
  customFields?: Record<string, unknown> | null;
  version?: number;
  user: { id: string; username: string; fullName: string; isActive?: boolean };
  classroom?: { id?: string; name: string; grade: { name: string } } | null;
  enrollments?: {
    id: string;
    status: string;
    academicYear: { id: string; name: string };
    classroom?: { id: string; name: string; grade: { name: string } } | null;
  }[];
  parentLinks?: {
    id: string;
    relation: string;
    parentUser: { id: string; username: string; fullName: string };
  }[];
}

export function StudentDetailDrawer({
  student,
  schoolId,
  schoolName = 'المدرسة',
  classrooms,
  activeModules,
  customFieldDefs = [],
  fieldOverrides = [],
  studentPolicy = DEFAULT_STUDENT_POLICY_CONFIG,
  locale,
  onClose,
  onUpdated,
}: {
  student: StudentDetailItem | null;
  schoolId: string;
  schoolName?: string;
  classrooms: { id: string; name: string; grade: { name: string } }[];
  activeModules: string[];
  customFieldDefs?: CustomFieldDefinition[];
  fieldOverrides?: SchoolFieldOverride[];
  studentPolicy?: SchoolStudentPolicyConfig;
  locale: Locale;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [fullName, setFullName] = useState('');
  const [classroomId, setClassroomId] = useState('');
  const [studentStatus, setStudentStatus] = useState<StudentLifecycleStatus>('ACTIVE');
  const [exitReason, setExitReason] = useState('');
  const [responsiveness, setResponsiveness] = useState('PENDING');
  const [certificateCollected, setCertificateCollected] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [savingLifecycle, setSavingLifecycle] = useState(false);
  const [enrollmentNumber, setEnrollmentNumber] = useState('');
  const [genderTrack, setGenderTrack] = useState<GenderTrack>('BOYS');
  const [studyMode, setStudyMode] = useState<StudyMode>('REGULAR');
  const [enrollmentType, setEnrollmentType] = useState<EnrollmentType>('NEW');
  const [seatBookedPaid, setSeatBookedPaid] = useState(false);
  const [hasScholarship, setHasScholarship] = useState(false);
  const [schName, setSchName] = useState('');
  const [schType, setSchType] = useState('تفوق دراسي');
  const [schDiscount, setSchDiscount] = useState('50');
  const [schMinGrade, setSchMinGrade] = useState('90');
  const [schRequestedTrack, setSchRequestedTrack] = useState('');
  const [schNotes, setSchNotes] = useState('');
  const [pledges, setPledges] = useState<
    Array<{
      id: string;
      remainingAmount: number;
      dueDate: string;
      status: 'ACTIVE' | 'FULFILLED' | 'OVERDUE' | 'CANCELLED';
      signedByName?: string | null;
      pledgeNotes?: string | null;
      fulfilledAt?: string | null;
    }>
  >([]);
  const [pledgeAmount, setPledgeAmount] = useState('');
  const [pledgeDueDate, setPledgeDueDate] = useState('');
  const [pledgeSigner, setPledgeSigner] = useState('');
  const [pledgeNotes, setPledgeNotes] = useState('');
  const [savingPledge, setSavingPledge] = useState(false);
  const [instRows, setInstRows] = useState<Array<{ title: string; amount: string; dueDate: string }>>([
    { title: 'القسط الأول', amount: '', dueDate: '' },
  ]);
  const [savingInstallments, setSavingInstallments] = useState(false);
  const [birthDate, setBirthDate] = useState('');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [actionError, setActionError] = useState('');

  const [shownPassword, setShownPassword] = useState<string | null>(null);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [customPassword, setCustomPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'academics' | 'finance' | 'profile'>(
    'overview',
  );

  const [attendanceRows, setAttendanceRows] = useState<
    { id: string; date: string; status: string }[]
  >([]);
  const [attWeekOffset, setAttWeekOffset] = useState(0);
  const [behaviorRows, setBehaviorRows] = useState<
    { id: string; points: number; category: string; note: string }[]
  >([]);
  const [gradeRows, setGradeRows] = useState<
    { id: string; subjectName: string; term: string; score: string; maxScore: string }[]
  >([]);
  const [invoiceRows, setInvoiceRows] = useState<
    { id: string; title: string; amount: string; status: string }[]
  >([]);

  useEffect(() => {
    if (!student) return;
    setFullName(student.user.fullName);
    setClassroomId(student.classroom?.id || '');
    setStudentStatus(student.status ?? 'ACTIVE');
    setExitReason(student.exitReason || '');
    setResponsiveness(student.responsiveness || 'PENDING');
    setCertificateCollected(Boolean(student.certificateCollected));
    setStatusNote(student.statusNote || '');
    setEnrollmentNumber(student.enrollmentNumber || '');
    setGenderTrack(student.genderTrack ?? 'BOYS');
    setStudyMode(student.studyMode ?? 'REGULAR');
    setEnrollmentType(student.enrollmentType ?? 'NEW');
    setSeatBookedPaid(Boolean(student.seatBookedPaid));
    const sch = student.scholarshipJson;
    if (sch && sch.isActive) {
      setHasScholarship(true);
      setSchName(sch.name || '');
      setSchType(sch.type || 'تفوق دراسي');
      setSchDiscount(sch.discountPercent !== undefined ? String(sch.discountPercent) : '');
      setSchMinGrade(sch.minRequiredGrade !== undefined ? String(sch.minRequiredGrade) : '');
      setSchRequestedTrack(sch.requestedTrack || '');
      setSchNotes(sch.notes || '');
    } else {
      setHasScholarship(false);
      setSchName('');
      setSchType('تفوق دراسي');
      setSchDiscount('50');
      setSchMinGrade('90');
      setSchRequestedTrack('');
      setSchNotes('');
    }
    setPledges([]);
    setPledgeAmount('');
    setPledgeDueDate('');
    setPledgeSigner('');
    setPledgeNotes('');
    setInstRows([{ title: isAr ? 'القسط الأول' : 'Installment 1', amount: '', dueDate: '' }]);
    setBirthDate(student.birthDate || '');
    setDistrict(student.district || '');
    setAddress(student.address || '');
    setGuardianPhone(student.guardianPhone || '');
    setStudentPhone(student.studentPhone || '');
    setCustomFields(student.customFields ? { ...student.customFields } : {});
    setCustomPassword('');
    setInviteCode(student.parentInviteCode);
    setActionError('');
    setActiveTab('overview');
    setAttWeekOffset(0);
    setShownPassword(student.initialPassword ?? null);
    setPasswordVisible(false);
    setAttendanceRows([]);
    setBehaviorRows([]);
    setGradeRows([]);
    setInvoiceRows([]);

    if (activeModules.includes('ATTENDANCE')) {
      apiFetch<{ attendance: typeof attendanceRows; behaviorNotes: typeof behaviorRows }>(
        `/attendance/student/${student.id}`,
        { schoolId },
      )
        .then((res) => {
          setAttendanceRows(res.attendance);
          setBehaviorRows(res.behaviorNotes);
        })
        .catch(() => {});
    }

    if (activeModules.includes('HOMEWORK')) {
      apiFetch<typeof gradeRows>(`/homework/grades/student/${student.id}`, { schoolId })
        .then(setGradeRows)
        .catch(() => {});
    }

    if (activeModules.includes('FINANCE')) {
      apiFetch<typeof invoiceRows>(`/finance/invoices/student/${student.id}`, { schoolId })
        .then(setInvoiceRows)
        .catch(() => {});
      if (studentPolicy.enableExitPledges) {
        apiFetch<typeof pledges>(`/finance/pledges?studentProfileId=${student.id}`, { schoolId })
          .then(setPledges)
          .catch(() => {});
      }
    }
  }, [student, schoolId, activeModules, studentPolicy.enableExitPledges, isAr]);

  const gradeAveragePct = useMemo(() => {
    if (gradeRows.length === 0) return null;
    const totalScore = gradeRows.reduce((s, g) => s + Number(g.score || 0), 0);
    const totalMax = gradeRows.reduce((s, g) => s + Number(g.maxScore || 0), 0);
    if (totalMax <= 0) return null;
    return Math.round((totalScore / totalMax) * 1000) / 10;
  }, [gradeRows]);

  async function refreshInvoicesAndPledges() {
    if (!student) return;
    const [invRes, pledgeRes] = await Promise.all([
      apiFetch<typeof invoiceRows>(`/finance/invoices/student/${student.id}`, { schoolId }).catch(
        () => invoiceRows,
      ),
      studentPolicy.enableExitPledges
        ? apiFetch<typeof pledges>(`/finance/pledges?studentProfileId=${student.id}`, {
            schoolId,
          }).catch(() => pledges)
        : Promise.resolve(pledges),
    ]);
    setInvoiceRows(invRes);
    setPledges(pledgeRes);
  }

  async function handleCreateInstallments(e: React.FormEvent) {
    e.preventDefault();
    if (!student) return;
    const valid = instRows
      .filter((r) => r.title.trim() && Number(r.amount) > 0 && r.dueDate)
      .map((r) => ({
        title: r.title.trim(),
        amount: Number(r.amount),
        dueDate: r.dueDate,
      }));
    if (valid.length === 0) {
      toast.error(isAr ? 'أدخل قسطاً واحداً صالحاً على الأقل' : 'Enter at least one valid installment');
      return;
    }
    setSavingInstallments(true);
    try {
      await apiFetch('/finance/invoices/installments', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ studentProfileId: student.id, installments: valid }),
      });
      toast.success(isAr ? 'تم إنشاء الأقساط المخصصة بنجاح' : 'Custom installments created');
      setInstRows([{ title: isAr ? 'القسط الأول' : 'Installment 1', amount: '', dueDate: '' }]);
      await refreshInvoicesAndPledges();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create installments');
    } finally {
      setSavingInstallments(false);
    }
  }

  async function handleCreatePledge(e: React.FormEvent) {
    e.preventDefault();
    if (!student || !pledgeAmount || !pledgeDueDate) return;
    setSavingPledge(true);
    try {
      await apiFetch('/finance/pledges', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          studentProfileId: student.id,
          remainingAmount: Number(pledgeAmount),
          dueDate: pledgeDueDate,
          signedByName: pledgeSigner.trim() || undefined,
          pledgeNotes: pledgeNotes.trim() || undefined,
        }),
      });
      toast.success(isAr ? 'تم تسجيل التعهد المالي بنجاح' : 'Exit pledge recorded');
      setPledgeAmount('');
      setPledgeDueDate('');
      setPledgeSigner('');
      setPledgeNotes('');
      await refreshInvoicesAndPledges();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record pledge');
    } finally {
      setSavingPledge(false);
    }
  }

  async function handleFulfillPledge(pledgeId: string) {
    try {
      await apiFetch(`/finance/pledges/${pledgeId}/fulfill`, {
        method: 'PATCH',
        schoolId,
      });
      toast.success(isAr ? 'تم إغلاق التعهد (تم السداد)' : 'Pledge fulfilled');
      await refreshInvoicesAndPledges();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to fulfill pledge');
    }
  }

  async function handleCheckPledgeAlerts() {
    try {
      const res = await apiFetch<{ alertsSent: number }>('/finance/pledges/check-alerts', {
        method: 'POST',
        schoolId,
      });
      toast.success(
        isAr
          ? `تم فحص التعهدات وإرسال ${res.alertsSent} تنبيه`
          : `Checked pledges (${res.alertsSent} alerts sent)`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to check pledge alerts');
    }
  }

  const weekDates = useMemo(() => {
    const now = new Date();
    const day = now.getDay();
    const diffToSat = (day + 1) % 7;
    const sat = new Date(now);
    sat.setDate(now.getDate() - diffToSat + attWeekOffset * 7);
    sat.setHours(0, 0, 0, 0);
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(sat);
      d.setDate(sat.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, [attWeekOffset]);

  if (!student) return null;

  function copyText(key: string, value: string) {
    navigator.clipboard?.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1500);
  }

  const birthCfg = getCoreFieldConfig(fieldOverrides, 'birthDate', 'تاريخ الميلاد', 'Date of Birth', isAr);
  const districtCfg = getCoreFieldConfig(fieldOverrides, 'district', 'المنطقة / الحي', 'District / Area', isAr);
  const addressCfg = getCoreFieldConfig(fieldOverrides, 'address', 'عنوان السكن', 'Residence Address', isAr);
  const guardianPhoneCfg = getCoreFieldConfig(fieldOverrides, 'guardianPhone', 'رقم جوال ولي الأمر / الطوارئ', 'Guardian Phone', isAr);
  const studentPhoneCfg = getCoreFieldConfig(fieldOverrides, 'studentPhone', 'رقم جوال الطالب (سجل فقط)', 'Student Phone (Record only)', isAr);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!student) return;
    setSaving(true);
    try {
      const scholarshipPayload: StudentScholarshipInfo | null =
        studentPolicy.enableScholarships && hasScholarship
          ? {
              isActive: true,
              name: schName.trim() || (isAr ? 'منحة دراسية' : 'Scholarship'),
              type: schType.trim() || (isAr ? 'تفوق' : 'Merit'),
              discountPercent: schDiscount ? Number(schDiscount) : undefined,
              minRequiredGrade: schMinGrade ? Number(schMinGrade) : undefined,
              requestedTrack: schRequestedTrack.trim() || undefined,
              notes: schNotes.trim() || undefined,
            }
          : null;

      await apiFetch(`/school-admin/students/${student.id}`, {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({
          fullName,
          classroomId:
            studentStatus === 'ACTIVE' ||
            studentStatus === 'REPEATING' ||
            studentStatus === 'SUPPLEMENTARY'
              ? classroomId || null
              : null,
          status: studentStatus,
          enrollmentNumber: studentPolicy.enableEnrollmentNumber
            ? enrollmentNumber.trim() || null
            : undefined,
          genderTrack: studentPolicy.enableGenderTrack ? genderTrack : undefined,
          studyMode: studentPolicy.enableHomeschoolMode ? studyMode : undefined,
          enrollmentType: studentPolicy.enableEnrollmentType ? enrollmentType : undefined,
          seatBookedPaid: studentPolicy.requireBookingPayment ? seatBookedPaid : undefined,
          scholarshipJson: studentPolicy.enableScholarships ? scholarshipPayload : undefined,
          birthDate: birthDate.trim() || null,
          district: district.trim() || null,
          address: address.trim() || null,
          guardianPhone: guardianPhone.trim() || null,
          studentPhone: studentPhone.trim() || null,
          customFields,
          ...(student.version !== undefined ? { expectedVersion: student.version } : {}),
        }),
      });
      await onUpdated();
      toast.success(isAr ? 'تم حفظ بيانات الطالب بنجاح' : 'Student record updated');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update student';
      setActionError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleLifecycleTransition(nextStatus: StudentLifecycleStatus) {
    if (!student || savingLifecycle) return;
    setActionError('');
    setSavingLifecycle(true);
    try {
      await apiFetch(`/school-admin/students/${student.id}/lifecycle`, {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({
          status: nextStatus,
          ...(nextStatus === 'INACTIVE' || nextStatus === 'TRANSFERRED'
            ? {
                exitReason: exitReason || undefined,
                responsiveness: responsiveness || 'PENDING',
                certificateCollected,
                statusNote: statusNote || undefined,
              }
            : {}),
        }),
      });
      setStudentStatus(nextStatus);
      toast.success(
        isAr
          ? `تم تحديث حالة الطالب إلى "${STUDENT_STATUS_META[nextStatus]?.ar}"`
          : `Student status updated to ${STUDENT_STATUS_META[nextStatus]?.en}`,
      );
      await onUpdated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update lifecycle';
      setActionError(msg);
      toast.error(msg);
    } finally {
      setSavingLifecycle(false);
    }
  }

  async function handleRegenerateCode() {
    if (!student || regeneratingCode) return;
    setActionError('');
    setRegeneratingCode(true);
    try {
      const res = await apiFetch<{ parentInviteCode: string }>(
        `/school-admin/students/${student.id}/regenerate-code`,
        {
          method: 'POST',
          schoolId,
        },
      );
      if (res?.parentInviteCode) {
        setInviteCode(res.parentInviteCode);
      }
      toast.success(isAr ? 'تم تجديد كود ربط ولي الأمر' : 'Parent invite code regenerated');
      await onUpdated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to regenerate code';
      setActionError(msg);
      toast.error(msg);
    } finally {
      setRegeneratingCode(false);
    }
  }

  async function handleResetPassword() {
    if (!student) return;
    setActionError('');
    setResetting(true);
    try {
      const res = await apiFetch<{ newPassword: string }>(
        `/school-admin/students/${student.id}/reset-password`,
        {
          method: 'POST',
          schoolId,
          body: JSON.stringify(customPassword ? { newPassword: customPassword } : {}),
        },
      );
      setShownPassword(res.newPassword);
      setPasswordVisible(true);
      setCustomPassword('');
      toast.success(isAr ? 'تم تعيين كلمة المرور بنجاح' : 'Password updated successfully');
      await onUpdated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reset password';
      setActionError(msg);
      toast.error(msg);
    } finally {
      setResetting(false);
    }
  }

  const presentCount = attendanceRows.filter((r) => r.status === 'PRESENT').length;
  const absentCount = attendanceRows.filter((r) => r.status === 'ABSENT').length;
  const lateCount = attendanceRows.filter((r) => r.status === 'LATE').length;
  const netBehaviorPoints = behaviorRows.reduce((sum, b) => sum + b.points, 0);

  const tabs: { id: 'overview' | 'academics' | 'finance' | 'profile'; label: string }[] = [
    { id: 'overview', label: isAr ? 'الحضور والسلوك' : 'Attendance & Care' },
    ...(activeModules.includes('HOMEWORK')
      ? [{ id: 'academics' as const, label: isAr ? 'الدرجات' : 'Grades' }]
      : []),
    ...(activeModules.includes('FINANCE')
      ? [{ id: 'finance' as const, label: isAr ? 'المالية' : 'Finance' }]
      : []),
    { id: 'profile', label: isAr ? 'البيانات والحساب' : 'Profile & Account' },
  ];

  return (
    <Drawer
      open={Boolean(student)}
      title={student.user.fullName}
      subtitle={`${student.academicCode} · ${
        student.classroom
          ? `${student.classroom.grade.name} — ${student.classroom.name}`
          : isAr
            ? 'بدون فصل'
            : 'Unassigned'
      }`}
      onClose={onClose}
    >
      <ErrorBanner message={actionError} />

      {/* Category Navigation Tabs (ordered by most-used) */}
      <div className="flex flex-wrap items-center gap-1 rounded-[4px] border border-academic-border bg-academic-bg p-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 min-w-[95px] px-2.5 py-1.5 rounded-[3px] text-[12px] font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-academic-surface text-academic-primary shadow-2xs border border-academic-border/70'
                : 'text-academic-muted hover:text-academic-text'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Most-Used Quick Access (Attendance, Behavior, Parent Contact) */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Quick KPI Strip */}
          <div className="grid grid-cols-4 gap-2">
            <Surface className="p-2.5 text-center">
              <span className="block text-[10px] text-academic-muted">
                {isAr ? 'الحضور' : 'Present'}
              </span>
              <span className="text-[16px] font-bold font-mono text-emerald-800">
                {presentCount}
              </span>
            </Surface>
            <Surface className="p-2.5 text-center">
              <span className="block text-[10px] text-academic-muted">
                {isAr ? 'الغياب' : 'Absent'}
              </span>
              <span className="text-[16px] font-bold font-mono text-red-700">
                {absentCount}
              </span>
            </Surface>
            <Surface className="p-2.5 text-center">
              <span className="block text-[10px] text-academic-muted">
                {isAr ? 'التأخر' : 'Late'}
              </span>
              <span className="text-[16px] font-bold font-mono text-amber-800">
                {lateCount}
              </span>
            </Surface>
            <Surface className="p-2.5 text-center">
              <span className="block text-[10px] text-academic-muted">
                {isAr ? 'السلوك' : 'Behavior'}
              </span>
              <span
                className={`text-[16px] font-bold font-mono ${
                  netBehaviorPoints >= 0 ? 'text-academic-primary' : 'text-red-700'
                }`}
              >
                {netBehaviorPoints > 0 ? `+${netBehaviorPoints}` : netBehaviorPoints}
              </span>
            </Surface>
          </div>

          {/* Lifecycle & Follow-up Card */}
          <Surface className="p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-academic-text">
                {isAr ? 'حالة القيد ودورة الحياة' : 'Enrollment Lifecycle'}
              </span>
              <Badge tone={STUDENT_STATUS_META[studentStatus]?.tone ?? 'neutral'}>
                {isAr
                  ? STUDENT_STATUS_META[studentStatus]?.ar
                  : STUDENT_STATUS_META[studentStatus]?.en}
              </Badge>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(studentStatus === 'PROVISIONAL' ||
                studentStatus === 'ARCHIVED' ||
                studentStatus === 'UNCONFIRMED' ||
                studentStatus === 'INACTIVE') && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={savingLifecycle}
                  onClick={() => void handleLifecycleTransition('CONFIRMED')}
                >
                  {isAr ? 'تأكيد التسجيل' : 'Confirm'}
                </Button>
              )}
              {studentStatus !== 'ACTIVE' && (
                <Button
                  type="button"
                  size="sm"
                  disabled={savingLifecycle}
                  onClick={() => void handleLifecycleTransition('ACTIVE')}
                >
                  {isAr ? 'تفعيل الدوام (نشط)' : 'Activate'}
                </Button>
              )}
              {studentStatus === 'PROVISIONAL' && (
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={savingLifecycle}
                  onClick={() => void handleLifecycleTransition('UNCONFIRMED')}
                >
                  {isAr ? 'إلغاء (غير مؤكد)' : 'Cancel'}
                </Button>
              )}
              {(studentStatus === 'CONFIRMED' || studentStatus === 'ACTIVE') && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={savingLifecycle}
                    onClick={() => void handleLifecycleTransition('INACTIVE')}
                  >
                    {isAr ? 'توقف / انقطاع' : 'Mark Inactive'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={savingLifecycle}
                    onClick={() => void handleLifecycleTransition('TRANSFERRED')}
                  >
                    {isAr ? 'منقول' : 'Transferred'}
                  </Button>
                </>
              )}
            </div>

            {(studentStatus === 'INACTIVE' || studentStatus === 'TRANSFERRED') && (
              <div className="pt-2 border-t border-academic-border space-y-2">
                <p className="text-[11px] font-semibold text-academic-muted">
                  {isAr
                    ? 'متابعة التوقف واستلام الشهادة:'
                    : 'Exit Follow-up & Certificate:'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Select
                    value={exitReason}
                    onChange={(e) => setExitReason(e.target.value)}
                  >
                    <option value="">
                      {isAr ? '— سبب التوقف —' : '— Exit Reason —'}
                    </option>
                    {EXIT_REASON_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {isAr ? o.ar : o.en}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={responsiveness}
                    onChange={(e) => setResponsiveness(e.target.value)}
                  >
                    {RESPONSIVENESS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {isAr ? o.ar : o.en}
                      </option>
                    ))}
                  </Select>
                </div>
                <label className="flex items-center gap-2 text-[12px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={certificateCollected}
                    onChange={(e) => setCertificateCollected(e.target.checked)}
                  />
                  <span>
                    {isAr
                      ? 'تم تسليم الشهادة / الملف لولي الأمر'
                      : 'Certificate / file collected'}
                  </span>
                </label>
                <Input
                  placeholder={isAr ? 'ملاحظة إدارية...' : 'Admin note...'}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={savingLifecycle}
                  onClick={() => void handleLifecycleTransition(studentStatus)}
                >
                  {savingLifecycle
                    ? isAr
                      ? 'جاري الحفظ...'
                      : 'Saving...'
                    : isAr
                      ? 'حفظ حالة المتابعة'
                      : 'Save Follow-up'}
                </Button>
              </div>
            )}
          </Surface>

          {/* Weekly Attendance Grid */}
          {activeModules.includes('ATTENDANCE') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-semibold text-academic-text">
                  {isAr ? 'جدول الحضور الأسبوعي' : 'Weekly Attendance'}
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAttWeekOffset((w) => w - 1)}
                    className="p-1 rounded-[4px] border border-academic-border bg-academic-surface text-academic-muted hover:text-academic-text"
                    title={isAr ? 'الأسبوع السابق' : 'Prev week'}
                  >
                    <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttWeekOffset(0)}
                    className="px-2 py-0.5 rounded-[4px] border border-academic-border bg-academic-surface text-[10px] text-academic-muted hover:text-academic-text"
                  >
                    {isAr ? 'الحالي' : 'Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttWeekOffset((w) => w + 1)}
                    className="p-1 rounded-[4px] border border-academic-border bg-academic-surface text-academic-muted hover:text-academic-text"
                    title={isAr ? 'الأسبوع التالي' : 'Next week'}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              <Surface className="overflow-hidden">
                <div className="grid grid-cols-5 divide-x divide-x-reverse divide-academic-border text-center">
                  {(isAr
                    ? ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء']
                    : ['Sat', 'Sun', 'Mon', 'Tue', 'Wed']
                  ).map((dayName, idx) => {
                    const dateStr = weekDates[idx];
                    const rec = attendanceRows.find((r) => r.date.slice(0, 10) === dateStr);
                    const style =
                      rec?.status === 'PRESENT'
                        ? {
                            label: isAr ? 'حاضر' : 'Present',
                            cellCls: 'bg-emerald-50/90',
                            dayCls: 'text-emerald-950',
                            dateCls: 'text-emerald-700',
                            statusCls: 'text-emerald-800',
                          }
                        : rec?.status === 'ABSENT'
                          ? {
                              label: isAr ? 'غائب' : 'Absent',
                              cellCls: 'bg-red-50/90',
                              dayCls: 'text-red-950',
                              dateCls: 'text-red-700',
                              statusCls: 'text-red-700',
                            }
                          : rec?.status === 'LATE'
                            ? {
                                label: isAr ? 'متأخر' : 'Late',
                                cellCls: 'bg-amber-50/90',
                                dayCls: 'text-amber-950',
                                dateCls: 'text-amber-700',
                                statusCls: 'text-amber-800',
                              }
                            : rec?.status === 'EXCUSED'
                              ? {
                                  label: isAr ? 'بعذر' : 'Excused',
                                  cellCls: 'bg-stone-100',
                                  dayCls: 'text-stone-800',
                                  dateCls: 'text-stone-600',
                                  statusCls: 'text-stone-700',
                                }
                              : {
                                  label: '—',
                                  cellCls: 'bg-academic-surface',
                                  dayCls: 'text-academic-text',
                                  dateCls: 'text-academic-muted',
                                  statusCls: 'text-academic-muted',
                                };

                    return (
                      <div
                        key={dateStr}
                        className={`py-3 px-2 flex flex-col items-center justify-center gap-1 transition-colors ${style.cellCls}`}
                      >
                        <span className={`text-[11px] font-semibold ${style.dayCls}`}>
                          {dayName}
                        </span>
                        <span className={`text-[10px] font-mono ${style.dateCls}`}>
                          {dateStr.slice(5)}
                        </span>
                        <span className={`text-[11px] font-semibold mt-0.5 ${style.statusCls}`}>
                          {style.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </Surface>
            </div>
          )}

          {/* Behavior Notes */}
          {activeModules.includes('ATTENDANCE') && (
            <div className="space-y-2">
              <p className="text-[12px] font-semibold text-academic-text">
                {isAr
                  ? `سجل السلوك والملاحظات (${behaviorRows.length})`
                  : `Behavior Log (${behaviorRows.length})`}
              </p>
              <Surface className="divide-y divide-academic-border">
                {behaviorRows.length === 0 ? (
                  <p className="p-3 text-[12px] text-academic-muted">
                    {isAr ? 'لا توجد ملاحظات سلوكية مسجلة بعد.' : 'No behavior notes yet.'}
                  </p>
                ) : (
                  behaviorRows.map((b) => (
                    <div
                      key={b.id}
                      className="px-3 py-2 text-[12px] flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-semibold">{b.category}: </span>
                        <span className="text-academic-muted">{b.note}</span>
                      </div>
                      <Badge tone={b.points >= 0 ? 'primary' : 'danger'}>
                        {b.points > 0 ? `+${b.points}` : b.points}
                      </Badge>
                    </div>
                  ))
                )}
              </Surface>
            </div>
          )}

          {/* Parent Links & Quick Contact */}
          <Surface className="p-3.5 space-y-2.5 bg-academic-bg/40">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-semibold text-academic-text">
                {isAr ? 'أولياء الأمور وكود الربط' : 'Parent Access & Links'}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => copyText('code', inviteCode || student.parentInviteCode)}
                  className="inline-flex items-center gap-1 font-mono text-[12px] bg-academic-selected text-academic-primary px-2 py-0.5 rounded-[4px] border border-academic-primary/20"
                >
                  {copiedField === 'code' ? (
                    <Check className="w-3 h-3" strokeWidth={2} />
                  ) : (
                    <Copy className="w-3 h-3" strokeWidth={1.75} />
                  )}
                  <span>{inviteCode || student.parentInviteCode}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRegenerateCode}
                  disabled={regeneratingCode}
                  className="p-1 rounded-[4px] border border-academic-border bg-academic-surface text-academic-muted hover:text-academic-text disabled:opacity-50"
                  title={isAr ? 'تجديد الكود' : 'Regenerate'}
                >
                  <RefreshCw
                    className={`w-3 h-3 ${regeneratingCode ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                  />
                </button>
              </div>
            </div>

            {student.guardianPhone && (
              <div className="flex items-center justify-between text-[12px] bg-academic-surface px-2.5 py-1.5 rounded-[4px] border border-academic-border">
                <span className="text-academic-muted">
                  {isAr ? 'جوال ولي الأمر / الطوارئ' : 'Guardian Phone'}
                </span>
                <span className="font-mono font-semibold">{student.guardianPhone}</span>
              </div>
            )}

            {student.parentLinks && student.parentLinks.length > 0 ? (
              <div className="space-y-1.5">
                {student.parentLinks.map((link) => (
                  <div
                    key={link.id}
                    className="flex items-center justify-between text-[12px] bg-academic-surface px-2.5 py-1.5 rounded-[4px] border border-academic-border"
                  >
                    <span className="font-medium">{link.parentUser.fullName}</span>
                    <Badge tone="neutral">{link.parentUser.username}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-academic-muted">
                {isAr ? 'لم يرتبط ولي أمر بهذا الطالب بعد.' : 'No parent linked yet.'}
              </p>
            )}
          </Surface>
        </div>
      )}

      {/* TAB 2: Academics / Grades */}
      {activeTab === 'academics' && activeModules.includes('HOMEWORK') && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-semibold text-academic-text">
              {isAr
                ? `الدرجات والاختبارات (${gradeRows.length})`
                : `Exam Grades (${gradeRows.length})`}
            </p>
            {gradeRows.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  printStudentReportCard({
                    schoolName,
                    studentName: student.user.fullName,
                    academicCode: student.academicCode,
                    classroomLabel: student.classroom
                      ? `${student.classroom.grade.name} — ${student.classroom.name}`
                      : '—',
                    grades: gradeRows,
                  })
                }
              >
                <Printer className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'طباعة كشف الدرجات' : 'Print Report'}</span>
              </Button>
            )}
          </div>
          <Surface className="divide-y divide-academic-border">
            {gradeRows.length === 0 ? (
              <p className="p-4 text-center text-[12px] text-academic-muted">
                {isAr ? 'لا توجد درجات مسجلة لهذا الطالب بعد.' : 'No grades recorded yet.'}
              </p>
            ) : (
              gradeRows.map((g) => (
                <div
                  key={g.id}
                  className="px-3 py-2.5 flex items-center justify-between text-[12px]"
                >
                  <span>
                    {g.subjectName} <span className="text-academic-muted">({g.term})</span>
                  </span>
                  <span className="font-mono font-semibold text-academic-primary">
                    {g.score} / {g.maxScore}
                  </span>
                </div>
              ))
            )}
          </Surface>
          {studentPolicy.enableScholarships && hasScholarship && (
            <Surface className="p-3 space-y-1.5 border border-academic-border bg-academic-bg/40">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-academic-text">
                  {isAr ? `حالة المنحة: ${schName || schType}` : `Scholarship: ${schName || schType}`}
                </span>
                {schMinGrade && gradeAveragePct !== null ? (
                  <Badge tone={gradeAveragePct >= Number(schMinGrade) ? 'primary' : 'accent'}>
                    {gradeAveragePct >= Number(schMinGrade)
                      ? isAr
                        ? `مستوفي (${gradeAveragePct}% ≥ ${schMinGrade}%)`
                        : `Eligible (${gradeAveragePct}% ≥ ${schMinGrade}%)`
                      : isAr
                        ? `أقل من الحد (${gradeAveragePct}% < ${schMinGrade}%)`
                        : `Below min (${gradeAveragePct}% < ${schMinGrade}%)`}
                  </Badge>
                ) : (
                  <Badge tone="neutral">
                    {isAr ? `معدل: ${gradeAveragePct ?? '—'}%` : `Avg: ${gradeAveragePct ?? '—'}%`}
                  </Badge>
                )}
              </div>
              {schRequestedTrack && (
                <p className="text-[11px] text-academic-muted">
                  {isAr ? 'التخصص/المسار المطلوب:' : 'Requested track:'} {schRequestedTrack}
                </p>
              )}
            </Surface>
          )}
        </div>
      )}

      {/* TAB 3: Finance / Invoices */}
      {activeTab === 'finance' && activeModules.includes('FINANCE') && (
        <div className="space-y-2.5">
          <p className="text-[12px] font-semibold text-academic-text">
            {isAr ? `الفواتير والرسوم (${invoiceRows.length})` : `Invoices (${invoiceRows.length})`}
          </p>
          <Surface className="divide-y divide-academic-border">
            {invoiceRows.length === 0 ? (
              <p className="p-4 text-center text-[12px] text-academic-muted">
                {isAr ? 'لا توجد فواتير مسجلة.' : 'No invoices.'}
              </p>
            ) : (
              invoiceRows.map((inv) => (
                <div
                  key={inv.id}
                  className="px-3 py-2.5 flex items-center justify-between text-[12px]"
                >
                  <span className="font-medium">{inv.title}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{inv.amount}</span>
                    <Badge
                      tone={
                        inv.status === 'PAID'
                          ? 'primary'
                          : inv.status === 'PARTIAL'
                            ? 'accent'
                            : 'neutral'
                      }
                    >
                      {inv.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </Surface>

          {studentPolicy.enableCustomInstallments && (
            <Surface className="p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-semibold text-academic-text">
                  {isAr ? 'إنشاء أقساط مخصصة' : 'Custom Installments'}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setInstRows((prev) => [
                      ...prev,
                      {
                        title: isAr ? `القسط ${prev.length + 1}` : `Installment ${prev.length + 1}`,
                        amount: '',
                        dueDate: '',
                      },
                    ])
                  }
                >
                  {isAr ? '+ إضافة قسط' : '+ Add row'}
                </Button>
              </div>
              <form onSubmit={handleCreateInstallments} className="space-y-2">
                {instRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input
                      placeholder={isAr ? 'عنوان القسط' : 'Title'}
                      value={row.title}
                      onChange={(e) =>
                        setInstRows((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)),
                        )
                      }
                    />
                    <Input
                      type="number"
                      min="1"
                      step="0.01"
                      placeholder={isAr ? 'المبلغ' : 'Amount'}
                      value={row.amount}
                      onChange={(e) =>
                        setInstRows((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, amount: e.target.value } : item)),
                        )
                      }
                    />
                    <Input
                      type="date"
                      value={row.dueDate}
                      onChange={(e) =>
                        setInstRows((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, dueDate: e.target.value } : item)),
                        )
                      }
                    />
                  </div>
                ))}
                <Button type="submit" size="sm" disabled={savingInstallments}>
                  {savingInstallments
                    ? isAr
                      ? 'جاري الحفظ...'
                      : 'Saving...'
                    : isAr
                      ? 'اعتماد الأقساط المخصصة'
                      : 'Create Installments'}
                </Button>
              </form>
            </Surface>
          )}

          {studentPolicy.enableExitPledges && (
            <Surface className="p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-academic-text">
                  {isAr
                    ? `التعهدات عند الخروج (${pledges.length})`
                    : `Exit Pledges (${pledges.length})`}
                </p>
                <Button type="button" size="sm" variant="secondary" onClick={handleCheckPledgeAlerts}>
                  {isAr ? 'إرسال تنبيهات التعهدات القريبة' : 'Trigger Due Alerts'}
                </Button>
              </div>
              {pledges.length > 0 && (
                <div className="divide-y divide-academic-border border border-academic-border rounded-lg">
                  {pledges.map((p) => (
                    <div key={p.id} className="p-2.5 flex items-center justify-between gap-2 text-[12px]">
                      <div>
                        <p className="font-semibold">
                          {p.remainingAmount} — {isAr ? 'الاستحقاق:' : 'Due:'}{' '}
                          {String(p.dueDate).slice(0, 10)}
                        </p>
                        <p className="text-[11px] text-academic-muted">
                          {p.signedByName ? `${isAr ? 'الموقّع (في الواقع):' : 'Signed by:'} ${p.signedByName}` : ''}
                          {p.pledgeNotes ? ` • ${p.pledgeNotes}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          tone={
                            p.status === 'FULFILLED'
                              ? 'primary'
                              : p.status === 'OVERDUE'
                                ? 'accent'
                                : 'neutral'
                          }
                        >
                          {p.status}
                        </Badge>
                        {p.status !== 'FULFILLED' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => handleFulfillPledge(p.id)}
                          >
                            {isAr ? 'تم السداد' : 'Fulfill'}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <form onSubmit={handleCreatePledge} className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <Input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  placeholder={isAr ? 'المبلغ المتبقي في التعهد' : 'Remaining amount'}
                  value={pledgeAmount}
                  onChange={(e) => setPledgeAmount(e.target.value)}
                />
                <Input
                  type="date"
                  required
                  value={pledgeDueDate}
                  onChange={(e) => setPledgeDueDate(e.target.value)}
                />
                <Input
                  placeholder={isAr ? 'اسم الموقّع (في الواقع)' : 'Signed by (physical pledge)'}
                  value={pledgeSigner}
                  onChange={(e) => setPledgeSigner(e.target.value)}
                />
                <Input
                  placeholder={isAr ? 'ملاحظات التعهد' : 'Pledge notes'}
                  value={pledgeNotes}
                  onChange={(e) => setPledgeNotes(e.target.value)}
                />
                <div className="sm:col-span-2">
                  <Button type="submit" size="sm" disabled={savingPledge}>
                    {savingPledge
                      ? isAr
                        ? 'جاري التسجيل...'
                        : 'Saving...'
                      : isAr
                        ? 'تسجيل تعهد خروج جديد'
                        : 'Record Exit Pledge'}
                  </Button>
                </div>
              </form>
            </Surface>
          )}
        </div>
      )}

      {/* TAB 4: Profile Edit & App Account Credentials */}
      {activeTab === 'profile' && (
        <div className="space-y-4">
          <form onSubmit={handleSave} className="space-y-3">
            <p className="text-[12px] font-semibold text-academic-text">
              {isAr ? 'تعديل البيانات والفصل' : 'Edit Student Record'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'الاسم الكامل' : 'Full Name'}
                </label>
                <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'الفصل الدراسي' : 'Classroom'}
                </label>
                <Select value={classroomId} onChange={(e) => setClassroomId(e.target.value)}>
                  <option value="">{isAr ? 'بدون فصل' : 'Unassigned'}</option>
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.grade.name} — {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'حالة القيد' : 'Enrollment Status'}
                </label>
                <Select
                  value={studentStatus}
                  onChange={(e) =>
                    setStudentStatus(e.target.value as StudentLifecycleStatus)
                  }
                >
                  {Object.entries(STUDENT_STATUS_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {isAr ? meta.ar : meta.en}
                    </option>
                  ))}
                </Select>
              </div>
              {studentPolicy.enableEnrollmentNumber && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {isAr ? 'رقم القيد' : 'Enrollment Number'}
                  </label>
                  <Input
                    value={enrollmentNumber}
                    onChange={(e) => setEnrollmentNumber(e.target.value)}
                  />
                </div>
              )}
              {studentPolicy.enableGenderTrack && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {isAr ? 'المسار (بنين / بنات)' : 'Gender Track'}
                  </label>
                  <Select
                    value={genderTrack}
                    onChange={(e) => setGenderTrack(e.target.value as GenderTrack)}
                  >
                    <option value="BOYS">{isAr ? 'بنين' : 'Boys'}</option>
                    <option value="GIRLS">{isAr ? 'بنات' : 'Girls'}</option>
                  </Select>
                </div>
              )}
              {studentPolicy.enableHomeschoolMode && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {isAr ? 'نظام الدراسة' : 'Study Mode'}
                  </label>
                  <Select
                    value={studyMode}
                    onChange={(e) => setStudyMode(e.target.value as StudyMode)}
                  >
                    <option value="REGULAR">{isAr ? 'منتظم' : 'Regular'}</option>
                    <option value="HOMESCHOOL">{isAr ? 'منازلي (من المنزل)' : 'Homeschool'}</option>
                  </Select>
                </div>
              )}
              {studentPolicy.enableEnrollmentType && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {isAr ? 'نوع القيد' : 'Enrollment Type'}
                  </label>
                  <Select
                    value={enrollmentType}
                    onChange={(e) => setEnrollmentType(e.target.value as EnrollmentType)}
                  >
                    <option value="NEW">{isAr ? 'مستجد' : 'New'}</option>
                    <option value="TRANSFERRED">{isAr ? 'منقول' : 'Transferred'}</option>
                    <option value="REPEATING">{isAr ? 'معيد' : 'Repeating'}</option>
                  </Select>
                </div>
              )}
              {studentPolicy.requireBookingPayment && (
                <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                  <input
                    id="detail-seat-paid"
                    type="checkbox"
                    checked={seatBookedPaid}
                    onChange={(e) => setSeatBookedPaid(e.target.checked)}
                    className="h-4 w-4 rounded border-academic-border"
                  />
                  <label htmlFor="detail-seat-paid" className="text-[12px] font-medium">
                    {isAr ? 'تم دفع رسوم الحجز / تثبيت المقعد' : 'Seat booking payment completed'}
                  </label>
                </div>
              )}
              {birthCfg.isVisible && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {birthCfg.label}{birthCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    type="date"
                    required={birthCfg.isRequired}
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                  />
                </div>
              )}
              {districtCfg.isVisible && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {districtCfg.label}{districtCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    required={districtCfg.isRequired}
                    placeholder={isAr ? 'مثال: حي النرجس' : 'District'}
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                  />
                </div>
              )}
              {addressCfg.isVisible && (
                <div className="sm:col-span-2">
                  <label className="block text-[12px] font-medium mb-1">
                    {addressCfg.label}{addressCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    required={addressCfg.isRequired}
                    placeholder={isAr ? 'الشارع، المعلم القريب، رقم المنزل...' : 'Street / Address'}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
              )}
              {guardianPhoneCfg.isVisible && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {guardianPhoneCfg.label}{guardianPhoneCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    type="tel"
                    required={guardianPhoneCfg.isRequired}
                    placeholder="05xxxxxxxx"
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                  />
                </div>
              )}
              {studentPhoneCfg.isVisible && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {studentPhoneCfg.label}{studentPhoneCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    type="tel"
                    required={studentPhoneCfg.isRequired}
                    placeholder="05xxxxxxxx"
                    value={studentPhone}
                    onChange={(e) => setStudentPhone(e.target.value)}
                  />
                </div>
              )}
            </div>
            {studentPolicy.enableScholarships && (
              <div className="rounded-xl border border-academic-border p-3 space-y-2.5 bg-academic-bg/40">
                <label className="flex items-center gap-2 text-[12px] font-semibold text-academic-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasScholarship}
                    onChange={(e) => setHasScholarship(e.target.checked)}
                    className="h-4 w-4 rounded border-academic-border"
                  />
                  <span>{isAr ? 'طالب منحة دراسية' : 'Scholarship Student'}</span>
                </label>
                {hasScholarship && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      placeholder={isAr ? 'اسم المنحة' : 'Scholarship name'}
                      value={schName}
                      onChange={(e) => setSchName(e.target.value)}
                    />
                    <Input
                      placeholder={isAr ? 'نوع المنحة (تفوق / أيتام / ...)' : 'Type'}
                      value={schType}
                      onChange={(e) => setSchType(e.target.value)}
                    />
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      placeholder={isAr ? 'نسبة الخصم %' : 'Discount %'}
                      value={schDiscount}
                      onChange={(e) => setSchDiscount(e.target.value)}
                    />
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      placeholder={isAr ? 'الحد الأدنى للمعدل %' : 'Min required grade %'}
                      value={schMinGrade}
                      onChange={(e) => setSchMinGrade(e.target.value)}
                    />
                    <Input
                      placeholder={isAr ? 'التخصص أو المسار المطلوب' : 'Requested track'}
                      value={schRequestedTrack}
                      onChange={(e) => setSchRequestedTrack(e.target.value)}
                    />
                    <Input
                      placeholder={isAr ? 'ملاحظات المنحة' : 'Notes'}
                      value={schNotes}
                      onChange={(e) => setSchNotes(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
            <DynamicFieldsForm
              definitions={customFieldDefs}
              values={customFields}
              onChange={setCustomFields}
              locale={locale}
            />
            <Button type="submit" size="sm" disabled={saving}>
              {saving
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                  ? 'حفظ التعديلات'
                  : 'Save Changes'}
            </Button>
          </form>

          <Surface className="p-3.5 space-y-3 bg-academic-bg/40">
            <p className="text-[12px] font-semibold text-academic-text">
              {isAr ? 'بيانات دخول الطالب للتطبيق' : 'Student Account Credentials'}
            </p>

            <div className="grid grid-cols-2 gap-2 text-[12px]">
              <div className="bg-academic-surface p-2.5 rounded-[4px] border border-academic-border flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-academic-muted block">
                    {isAr ? 'اسم المستخدم' : 'Username'}
                  </span>
                  <span className="font-mono font-semibold">{student.user.username}</span>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('username', student.user.username)}
                  className="p-1 text-academic-muted hover:text-academic-primary"
                >
                  {copiedField === 'username' ? (
                    <Check className="w-3.5 h-3.5 text-academic-primary" strokeWidth={2} />
                  ) : (
                    <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                  )}
                </button>
              </div>

              <div className="bg-academic-surface p-2.5 rounded-[4px] border border-academic-border flex items-center justify-between">
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] text-academic-muted block">
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </span>
                  <span className="font-mono font-semibold tracking-wider">
                    {shownPassword ? (
                      passwordVisible ? (
                        shownPassword
                      ) : (
                        '••••••••'
                      )
                    ) : (
                      <span className="text-academic-muted text-[11px]">
                        {isAr ? 'غير محدد' : 'Not set'}
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {shownPassword && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPasswordVisible((v) => !v)}
                        className="p-1 text-academic-muted hover:text-academic-primary"
                        title={passwordVisible ? 'إخفاء' : 'إظهار'}
                      >
                        {passwordVisible ? (
                          <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
                        ) : (
                          <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText('pass', shownPassword)}
                        className="p-1 text-academic-muted hover:text-academic-primary"
                      >
                        {copiedField === 'pass' ? (
                          <Check className="w-3.5 h-3.5 text-academic-primary" strokeWidth={2} />
                        ) : (
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1 border-t border-academic-border">
              <Input
                placeholder={isAr ? 'كلمة مرور جديدة (اختياري)' : 'New password (optional)'}
                value={customPassword}
                onChange={(e) => setCustomPassword(e.target.value)}
                className="flex-1 text-[12px]"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleResetPassword}
                disabled={resetting}
              >
                <KeyRound className="w-3 h-3" strokeWidth={1.75} />
                <span>
                  {resetting ? (isAr ? 'جاري...' : '...') : isAr ? 'تعيين' : 'Set'}
                </span>
              </Button>
            </div>
            <p className="text-[11px] text-academic-muted">
              {isAr
                ? 'اتركه فارغاً لتوليد كلمة مرور عشوائية تلقائياً'
                : 'Leave blank to auto-generate a random password'}
            </p>
          </Surface>
        </div>
      )}
    </Drawer>
  );
}
