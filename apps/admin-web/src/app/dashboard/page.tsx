'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpLeft,
  Award,
  BookOpen,
  Bus,
  Calendar,
  CalendarCheck,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  GraduationCap,
  LayoutDashboard,
  MessageCircle,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Upload,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { API_URL, apiFetch, AuthSession, getSession, logoutSession } from '@/lib/api';
import {
  applyDocumentDirection,
  getSavedLocale,
  Locale,
} from '@/lib/design-tokens';
import { AppShell, NavGroup } from '@/components/ui/AppShell';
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
import {
  AttendancePanel,
} from '@/components/features/modules/AttendancePanel';
import {
  CommunicationPanel,
} from '@/components/features/modules/CommunicationPanel';
import {
  FinancePanel,
} from '@/components/features/modules/FinancePanel';
import {
  HomeworkPanel,
} from '@/components/features/modules/HomeworkPanel';
import {
  TransportPanel,
} from '@/components/features/modules/TransportPanel';
import {
  AcademicStructurePanel,
} from '@/components/features/academic/AcademicStructurePanel';
import {
  DashboardLayoutConfig,
  OverviewPanel,
} from '@/components/features/overview/OverviewPanel';
import {
  TimetablePanel,
} from '@/components/features/timetable/TimetablePanel';
import {
  AddStudentDrawer,
} from '@/components/features/students/AddStudentDrawer';
import {
  BulkImportStudentsPanel,
} from '@/components/features/students/BulkImportStudentsPanel';
import {
  ExtendedStudentStatus,
  StudentDetailDrawer,
  StudentDetailItem,
} from '@/components/features/students/StudentDetailDrawer';
import {
  ParentDirectoryItem,
  ParentsPanel,
} from '@/components/features/parents/ParentsPanel';
import {
  StaffMemberItem,
} from '@/components/features/staff/StaffDetailDrawer';
import {
  StaffPanel,
} from '@/components/features/staff/StaffPanel';
import {
  GroupsPanel,
} from '@/components/features/groups/GroupsPanel';
import { toast } from '@/components/ui/Toast';
import {
  CustomFieldFilterOperator,
  DEFAULT_STUDENT_POLICY_CONFIG,
  EnrollmentType,
  GenderTrack,
  normalizeCustomFieldOptions,
  StudentLifecycleStatus,
  SchoolStudentPolicyConfig,
  StudentScholarshipInfo,
  StudyMode,
} from '@school-saas/shared';
import { openPrintDocument } from '@/lib/print';
import { StudentPolicySettingsPanel } from '@/components/features/settings/StudentPolicySettingsPanel';
import {
  CustomFieldDefinition,
  CustomFieldSchemaResponse,
  formatCustomFieldValue,
  SchoolFieldOverride,
} from '@/components/features/settings/DynamicFieldsForm';
import { CustomFieldsSettingsPanel } from '@/components/features/settings/CustomFieldsSettingsPanel';
import { EnrollmentPolicyPanel } from '@/components/features/settings/EnrollmentPolicyPanel';
import { GradesCertificatesPanel } from '@/components/features/modules/GradesCertificatesPanel';
import { RolesTreePanel } from '@/components/features/roles/RolesTreePanel';
import { MyStudentsPanel } from '@/components/features/modules/MyStudentsPanel';
import { StudentRegistrationPanel } from '@/components/features/students/StudentRegistrationPanel';

type Tab =
  | 'overview'
  | 'academic'
  | 'timetable'
  | 'staff'
  | 'students'
  | 'student_registration'
  | 'my_students'
  | 'parents'
  | 'groups'
  | 'communication'
  | 'attendance'
  | 'homework'
  | 'grades'
  | 'transport'
  | 'finance'
  | 'roles'
  | 'customization'
  | 'enrollment-policy'
  | 'settings';

interface OverviewInsights {
  attendanceToday: {
    date: string;
    totalRecorded: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    attendanceRate: number;
  } | null;
  homeworkSummary: {
    activeHomeworks: number;
    totalSubmissions: number;
    pendingGrading: number;
  } | null;
  transportToday: {
    busCount: number;
    assignedCount: number;
    boardedToday: number;
    droppedOffToday: number;
  } | null;
  financeSummary: {
    billed: number;
    paid: number;
    remaining: number;
    overdueCount: number;
    overdueAmount: number;
    collectionRate: number;
  } | null;
  completeness: {
    totalStudents: number;
    missingRequiredStudentsCount: number;
    completionRate: number;
    requiredFieldsCount: number;
  } | null;
}

interface OverviewData {
  school: { id: string; name: string; code: string };
  stats: { staffCount: number; studentCount: number; classroomCount: number };
  academicYears: { id: string; name: string; isCurrent: boolean }[];
  grades: { id: string; name: string; order: number }[];
  classrooms: {
    id: string;
    name: string;
    homeroomTeacherId?: string | null;
    homeroomTeacherName?: string | null;
    periodsJson?: string | null;
    grade: { name: string };
    academicYear: { name: string };
    _count: { students: number };
  }[];
  insights?: OverviewInsights | null;
  dashboardLayout?: DashboardLayoutConfig | null;
}

interface StudentItem {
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
  user: { id: string; username: string; fullName: string };
  classroom?: { id?: string; name: string; grade: { name: string } } | null;
}

interface GroupItem {
  id: string;
  name: string;
  description?: string;
  type: string;
  _count: { members: number; posts: number };
}

export default function SchoolDashboardPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('ar');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [schoolId, setSchoolId] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [academicViewMode, setAcademicViewMode] = useState<'structure' | 'drag-assign'>('structure');
  const [assignmentBoardMode, setAssignmentBoardMode] = useState<'students' | 'staff'>('students');
  const [unsavedCustomization, setUnsavedCustomization] = useState(false);
  const [studentPolicy, setStudentPolicy] = useState<SchoolStudentPolicyConfig>(DEFAULT_STUDENT_POLICY_CONFIG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [parents, setParents] = useState<ParentDirectoryItem[]>([]);
  const [staff, setStaff] = useState<StaffMemberItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [studentFieldDefs, setStudentFieldDefs] = useState<CustomFieldDefinition[]>([]);
  const [studentFieldOverrides, setStudentFieldOverrides] = useState<SchoolFieldOverride[]>([]);

  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('');
  const [studentStatusFilter, setStudentStatusFilter] = useState<'ALL' | StudentLifecycleStatus>('ACTIVE');
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [cfFilterKey, setCfFilterKey] = useState('');
  const [cfFilterOp, setCfFilterOp] = useState<CustomFieldFilterOperator>('eq');
  const [cfFilterVal, setCfFilterVal] = useState('');
  const [appliedFilter, setAppliedFilter] = useState<{ fieldKey: string; operator: CustomFieldFilterOperator; value?: string } | null>(null);
  const [directoryPage, setDirectoryPage] = useState(1);
  const [directory, setDirectory] = useState<{ items: StudentItem[]; total: number; page: number; limit: number } | null>(null);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState('');
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const columnDefinitions = studentFieldDefs.filter((field) => field.isActive && field.showInTable);
  const visibleColumns = columnDefinitions.filter((field) => !hiddenColumns.includes(field.key)).slice(0, 6);
  const filterFieldType = studentFieldDefs.find((field) => field.key === cfFilterKey)?.fieldType;
  const [showCompleteness, setShowCompleteness] = useState(false);
  const [completenessReport, setCompletenessReport] = useState<{
    totalStudents: number;
    missingRequiredStudentsCount: number;
    fields: {
      key: string;
      labelAr: string;
      labelEn?: string | null;
      isRequired: boolean;
      completedCount: number;
      missingCount: number;
      completionPercent: number;
    }[];
  } | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentDetailItem | null>(null);
  const [copiedCode, setCopiedCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [alerts, setAlerts] = useState<
    {
      id: string;
      severity: 'danger' | 'warning' | 'info';
      titleAr: string;
      titleEn: string;
      detailAr: string;
      detailEn: string;
      targetTab: string;
    }[]
  >([]);
  const [showAlertsModal, setShowAlertsModal] = useState(false);

  const activeMembership = session?.memberships.find((m) => m.schoolId === schoolId);
  const activeModules = activeMembership?.activeModules || [];
  const hasGroupsModule = activeModules.includes('GROUPS');
  const userRoles = activeMembership?.roles ?? [];
  const userPermissions = activeMembership?.permissions ?? [];
  const customRoles = activeMembership?.customRoles ?? [];
  const isAdmin = userRoles.includes('SCHOOL_ADMIN');
  const isVicePrincipal = !isAdmin && userRoles.includes('VICE_PRINCIPAL');
  const isSupervisor = !isAdmin && !isVicePrincipal && userRoles.includes('SUPERVISOR');
  const isTeacher =
    !isAdmin && !isVicePrincipal && !isSupervisor && userRoles.includes('TEACHER');
  const canManageSchool = isAdmin || isVicePrincipal;
  const hasPerm = (perm: string) => canManageSchool || userPermissions.includes(perm);
  const isStaffPortalUser =
    canManageSchool || isSupervisor || isTeacher || customRoles.length > 0;

  const refreshStudentCustomFields = useCallback(async (sid: string) => {
    if (!sid) return;
    try {
      const cfSchema = await apiFetch<CustomFieldSchemaResponse>(
        '/custom-fields?entityType=STUDENT',
        { schoolId: sid },
      );
      setStudentFieldDefs(cfSchema.definitions || []);
      setStudentFieldOverrides(cfSchema.overrides || []);
    } catch {
      // Non-blocking background sync
    }
  }, []);

  const loadAll = useCallback(
    async (sid: string, groupsEnabled: boolean, manageAllowed = canManageSchool) => {
      setLoading(true);
      setError('');
      try {
        const [ov, st, sf, pr, al, cfSchema, policyRes] = await Promise.all([
          apiFetch<OverviewData>('/school-admin/overview', { schoolId: sid }),
          manageAllowed || userPermissions.includes('students.view')
            ? apiFetch<StudentItem[]>('/school-admin/students', { schoolId: sid }).catch(
                () => [] as StudentItem[],
              )
            : Promise.resolve([] as StudentItem[]),
          manageAllowed
            ? apiFetch<StaffMemberItem[]>('/school-admin/staff', { schoolId: sid })
            : Promise.resolve([] as StaffMemberItem[]),
          manageAllowed
            ? apiFetch<ParentDirectoryItem[]>('/school-admin/parents', { schoolId: sid })
            : Promise.resolve([] as ParentDirectoryItem[]),
          apiFetch<{ count: number; alerts: typeof alerts }>('/school-admin/alerts', {
            schoolId: sid,
          }).catch(() => ({ count: 0, alerts: [] })),
          apiFetch<CustomFieldSchemaResponse>('/custom-fields?entityType=STUDENT', {
            schoolId: sid,
          }).catch(() => ({
            entityType: 'STUDENT' as const,
            definitions: [],
            overrides: [],
            presets: [],
          })),
          apiFetch<{ config: SchoolStudentPolicyConfig }>('/school-admin/student-policy', {
            schoolId: sid,
          }).catch(() => ({ config: DEFAULT_STUDENT_POLICY_CONFIG })),
        ]);
        setOverview(ov);
        setStudents(st);
        setStaff(sf);
        setParents(pr);
        setAlerts(al.alerts);
        setStudentFieldDefs(cfSchema.definitions || []);
        setStudentFieldOverrides(cfSchema.overrides || []);
        setStudentPolicy(policyRes.config || DEFAULT_STUDENT_POLICY_CONFIG);

        if (groupsEnabled) {
          const gr = await apiFetch<GroupItem[]>('/groups', { schoolId: sid });
          setGroups(gr);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load school data');
      } finally {
        setLoading(false);
      }
    },
    [canManageSchool],
  );

  useEffect(() => {
    const saved = getSavedLocale();
    setLocale(saved);
    applyDocumentDirection(saved);

    const s = getSession();
    if (!s) {
      router.replace('/login');
      return;
    }
    if (s.user.isSuperAdmin) {
      router.replace('/super-admin');
      return;
    }
    const firstSchool = s.memberships[0];
    if (!firstSchool) {
      setError('No school membership found for this account');
      setLoading(false);
      return;
    }
    const roles = firstSchool.roles || [];
    const manageAllowed =
      roles.includes('SCHOOL_ADMIN') || roles.includes('VICE_PRINCIPAL');
    const staffAllowed =
      manageAllowed || roles.includes('SUPERVISOR') || roles.includes('TEACHER');
    setSession(s);
    setSchoolId(firstSchool.schoolId);
    if (!staffAllowed) {
      setLoading(false);
      return;
    }
    loadAll(
      firstSchool.schoolId,
      firstSchool.activeModules.includes('GROUPS'),
      manageAllowed,
    );
  }, [router, loadAll]);

  useEffect(() => {
    const onSchoolDisabled = (event: Event) => {
      const detail = (event as CustomEvent<{ schoolId?: string; message?: string }>).detail;
      const updated = getSession();
      if (!updated) {
        router.replace('/login?reason=session_expired');
        return;
      }
      setSession(updated);
      if (detail?.schoolId && detail.schoolId === schoolId) {
        const nextSchool = updated.memberships[0];
        if (!nextSchool) {
          setError(detail.message || 'No active school membership remaining');
          return;
        }
        const roles = nextSchool.roles || [];
        const manageAllowed =
          roles.includes('SCHOOL_ADMIN') || roles.includes('VICE_PRINCIPAL');
        const staffAllowed =
          manageAllowed || roles.includes('SUPERVISOR') || roles.includes('TEACHER');
        setSchoolId(nextSchool.schoolId);
        if (staffAllowed) {
          loadAll(
            nextSchool.schoolId,
            nextSchool.activeModules.includes('GROUPS'),
            manageAllowed,
          );
        }
      }
    };
    window.addEventListener('school_saas:school_disabled', onSchoolDisabled);
    return () => {
      window.removeEventListener('school_saas:school_disabled', onSchoolDisabled);
    };
  }, [router, schoolId, loadAll]);

  function toggleLocale() {
    const next: Locale = locale === 'ar' ? 'en' : 'ar';
    setLocale(next);
    applyDocumentDirection(next);
  }

  async function handleChangeMyPassword(e: React.FormEvent) {
    e.preventDefault();
    setChangingPassword(true);
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      toast.success(isAr ? 'تم تغيير كلمة المرور بنجاح' : 'Password updated successfully');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setChangingPassword(false);
    }
  }

  const activeStudents = useMemo(
    () => students.filter((s) => (s.status ?? 'ACTIVE') === 'ACTIVE'),
    [students],
  );

  const directoryParams = useMemo(() => {
    const params = new URLSearchParams();
    if (studentSearch.trim()) params.set('search', studentSearch.trim());
    if (studentClassFilter) params.set('classroomId', studentClassFilter);
    if (studentStatusFilter !== 'ALL') params.set('status', studentStatusFilter);
    if (appliedFilter) params.set('filters', JSON.stringify([appliedFilter]));
    return params.toString();
  }, [studentSearch, studentClassFilter, studentStatusFilter, appliedFilter]);

  useEffect(() => {
    if (tab !== 'students' || !schoolId) return;
    let current = true;
    setDirectoryLoading(true);
    setDirectoryError('');
    const timer = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams(directoryParams);
        query.set('paginated', 'true');
        query.set('page', String(directoryPage));
        query.set('limit', '25');
        const result = await apiFetch<NonNullable<typeof directory>>(
          '/school-admin/students?' + query.toString(), { schoolId },
        );
        if (current) {
          const lastPage = Math.max(1, Math.ceil(result.total / result.limit));
          if (directoryPage > lastPage) setDirectoryPage(lastPage);
          setDirectory(result);
        }
      } catch (err) {
        if (current) {
          setDirectory(null);
          setDirectoryError(err instanceof Error ? err.message : 'Could not load students');
        }
      } finally {
        if (current) setDirectoryLoading(false);
      }
    }, 230);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [directoryParams, directoryPage, schoolId, students, tab]);

  const filteredStudents = directory?.items ?? [];

  function applyCustomFieldFilter(fieldKey = cfFilterKey, operator = cfFilterOp, value = cfFilterVal) {
    setDirectoryPage(1);
    setAppliedFilter(fieldKey ? { fieldKey, operator, ...(
      operator === 'isEmpty' || operator === 'isNotEmpty' ? {} : { value }
    ) } : null);
  }

  async function toggleCompletenessReport() {
    const next = !showCompleteness;
    setShowCompleteness(next);
    if (next && schoolId) {
      try {
        const res = await apiFetch<NonNullable<typeof completenessReport>>(
          '/school-admin/students/completeness',
          { schoolId },
        );
        setCompletenessReport(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load completeness report');
      }
    }
  }

  function printGeneralGradeRoster() {
    const sourceList = (directory?.items && directory.items.length > 0 ? directory.items : students).filter(
      (s) => !studentClassFilter || s.classroom?.id === studentClassFilter,
    );
    const classroomLabel = studentClassFilter
      ? overview?.classrooms.find((c) => c.id === studentClassFilter)
      : null;
    const heading = classroomLabel
      ? `${classroomLabel.grade.name} — ${classroomLabel.name}`
      : isAr
        ? 'جميع الصفوف والفصول'
        : 'All Grades & Classrooms';

    const rowsHtml = sourceList
      .map((s, idx) => {
        const cls = s.classroom ? `${s.classroom.grade.name} - ${s.classroom.name}` : '—';
        const mode =
          s.studyMode === 'HOMESCHOOL'
            ? isAr
              ? 'منازلي'
              : 'Homeschool'
            : isAr
              ? 'منتظم'
              : 'Regular';
        const track =
          s.genderTrack === 'GIRLS' ? (isAr ? 'بنات' : 'Girls') : isAr ? 'بنين' : 'Boys';
        const sch = s.scholarshipJson?.isActive ? s.scholarshipJson.name : '—';
        return `<tr>
          <td>${idx + 1}</td>
          <td>${s.user.fullName}</td>
          <td>${s.enrollmentNumber || s.academicCode}</td>
          <td>${cls}</td>
          <td>${track} / ${mode}</td>
          <td>${s.status || 'ACTIVE'}</td>
          <td>${sch}</td>
        </tr>`;
      })
      .join('');

    const html = `
      <div class="sheet">
        <div class="header">
          <div class="brand">
            <h1>${activeMembership?.schoolName || 'المدرسة'}</h1>
            <p>${isAr ? 'كشف عام للطلاب حسب الصف' : 'General Student Roster'}</p>
          </div>
          <div class="doc-meta">
            <strong>${heading}</strong>
            <span>${new Date().toLocaleDateString(isAr ? 'ar-SA' : 'en-US')}</span>
          </div>
        </div>
        <div class="info-grid">
          <div class="info-item"><span>${isAr ? 'إجمالي الطلاب بالكشف' : 'Total Students'}</span><strong>${sourceList.length}</strong></div>
          <div class="info-item"><span>${isAr ? 'النطاق' : 'Scope'}</span><strong>${heading}</strong></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>${isAr ? 'اسم الطالب' : 'Student Name'}</th>
              <th>${isAr ? 'رقم القيد / الكود' : 'Enrollment / Code'}</th>
              <th>${isAr ? 'الصف والفصل' : 'Class'}</th>
              <th>${isAr ? 'المسار / الدراسة' : 'Track / Mode'}</th>
              <th>${isAr ? 'الحالة' : 'Status'}</th>
              <th>${isAr ? 'المنحة' : 'Scholarship'}</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="7" style="text-align:center">${isAr ? 'لا يوجد طلاب' : 'No students'}</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    openPrintDocument(isAr ? `كشف عام - ${heading}` : `General Roster - ${heading}`, html, isAr ? 'rtl' : 'ltr');
  }

  async function exportStudentsCSV() {
    if (!schoolId) return;
    setError('');
    try {
      const s = getSession();
      const params = new URLSearchParams(directoryParams);
      const res = await fetch(
        `${API_URL}/school-admin/students/export${params.toString() ? `?${params.toString()}` : ''}`,
        {
          headers: {
            ...(s?.accessToken ? { Authorization: `Bearer ${s.accessToken}` } : {}),
            'x-school-id': schoolId,
          },
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `students-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(isAr ? 'تم تصدير البيانات وتسجيل العملية' : 'Exported CSV securely');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    }
  }

  const isAr = locale === 'ar';

  const navGroups: NavGroup[] = [
    {
      title: isAr ? 'العمليات الأساسية' : 'Core Operations',
      items: [
        { id: 'overview', label: isAr ? 'نظرة عامة' : 'Overview', icon: LayoutDashboard },
        ...(canManageSchool
          ? [{ id: 'academic', label: isAr ? 'السنوات والفصول' : 'Academic Structure', icon: GraduationCap }]
          : []),
        {
          id: 'timetable',
          label: isTeacher ? (isAr ? 'جدولي الدراسي' : 'My Timetable') : isAr ? 'الجدول الدراسي' : 'Timetable',
          icon: Calendar,
        },
      ],
    },
    {
      title: isAr ? 'الأعضاء والسجلات' : 'Directory',
      items: [
        ...(hasPerm('staff.view') || hasPerm('staff.manage')
          ? [{ id: 'staff', label: isAr ? 'المعلمون والموظفون' : 'Staff & Faculty', icon: Users, badge: staff.length }]
          : []),
        ...(hasPerm('students.view') && !isTeacher
          ? [{
              id: 'students',
              label: isAr ? 'الطلاب' : 'Students',
              icon: BookOpen,
              badge: students.length,
            }]
          : []),
        ...(hasPerm('students.create')
          ? [{
              id: 'student_registration',
              label: isAr ? 'تسجيل طالب' : 'Register Student',
              icon: UserPlus,
            }]
          : []),
        ...(isTeacher || isSupervisor
          ? [{
              id: 'my_students',
              label: isAr ? 'فصولي وموادي' : 'My Classes & Subjects',
              icon: Users,
            }]
          : []),
        ...(hasPerm('parents.view') || hasPerm('parents.manage')
          ? [{ id: 'parents', label: isAr ? 'أولياء الأمور' : 'Parents', icon: Users, badge: parents.length }]
          : []),
      ],
    },
    ...(hasGroupsModule || activeModules.includes('COMMUNICATION')
      ? [
          {
            title: isAr ? 'التواصل والمجموعات' : 'Communication',
            items: [
              ...(hasGroupsModule
                ? [{ id: 'groups', label: isAr ? 'المجموعات والقنوات' : 'Channels & Groups', icon: MessageSquare, badge: groups.length }]
                : []),
              ...(activeModules.includes('COMMUNICATION')
                ? [{ id: 'communication', label: isAr ? 'المحادثات الخاصة' : 'Direct Chat', icon: MessageCircle }]
                : []),
            ],
          },
        ]
      : []),
    ...(activeModules.some((m) => ['ATTENDANCE', 'HOMEWORK', 'TRANSPORT', 'FINANCE'].includes(m))
      ? [
          {
            title: isAr ? 'الوحدات الأكاديمية والخدمات' : 'Modules',
            items: [
              ...(activeModules.includes('ATTENDANCE')
                ? [{ id: 'attendance', label: isAr ? 'الحضور والسلوك' : 'Attendance', icon: CalendarCheck }]
                : []),
              ...(activeModules.includes('HOMEWORK')
                ? [
                    { id: 'homework', label: isAr ? 'الواجبات والدرجات' : 'Homework', icon: FileText },
                    { id: 'grades', label: isAr ? 'الدرجات والشهادات' : 'Grades & Certificates', icon: Award },
                  ]
                : []),
              ...(hasPerm('transport.view') && activeModules.includes('TRANSPORT')
                ? [{ id: 'transport', label: isAr ? 'النقل المدرسي' : 'Transport', icon: Bus }]
                : []),
              ...(hasPerm('finance.view') && activeModules.includes('FINANCE')
                ? [{ id: 'finance', label: isAr ? 'المالية والرسوم' : 'Finance', icon: Wallet }]
                : []),
            ],
          },
        ]
      : []),
    {
      title: isAr ? 'النظام والتخصيص' : 'System & Customization',
      items: [
        ...(hasPerm('roles.manage')
          ? [{ id: 'roles', label: isAr ? 'الأدوار والصلاحيات' : 'Roles & Permissions', icon: Shield }]
          : []),
        ...(hasPerm('custom_fields.manage')
          ? [{ id: 'customization', label: isAr ? 'تخصيص البيانات والحقول' : 'Data Customization', icon: SlidersHorizontal }]
          : []),
        ...(hasPerm('academic.manage') || hasPerm('custom_fields.manage')
          ? [{ id: 'enrollment-policy', label: isAr ? 'سياسة القبول والتسجيل' : 'Enrollment Policy', icon: ClipboardCheck }]
          : []),
        { id: 'settings', label: isAr ? 'الإعدادات' : 'Settings', icon: Settings },
      ],
    },
  ];

  const roleBadgeLabel = isAr
    ? isAdmin
      ? 'مدير المدرسة'
      : isVicePrincipal
        ? 'وكيل المدرسة'
        : isSupervisor
          ? 'مشرف تربوي'
          : isTeacher
            ? 'معلم'
            : ''
    : isAdmin
      ? 'Principal'
      : isVicePrincipal
        ? 'Vice Principal'
        : isSupervisor
          ? 'Supervisor'
          : isTeacher
            ? 'Teacher'
            : '';

  if (session && !loading && !isStaffPortalUser) {
    return (
      <div className="min-h-screen bg-academic-bg flex items-center justify-center p-4">
        <Surface className="max-w-md w-full p-6 text-center space-y-3">
          <h2 className="text-[16px] font-semibold text-academic-text">
            {isAr ? 'هذه البوابة مخصصة للكادر الإداري والتعليمي' : 'Staff Portal Only'}
          </h2>
          <p className="text-[12px] text-academic-muted leading-relaxed">
            {isAr
              ? 'حسابات أولياء الأمور والطلاب يتم استخدامها عبر تطبيق الجوال المخصص لهم.'
              : 'Parent and student accounts are accessed through the dedicated mobile app.'}
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              void logoutSession().finally(() => {
                router.replace('/login');
              });
            }}
          >
            {isAr ? 'تسجيل الخروج' : 'Sign Out'}
          </Button>
        </Surface>
      </div>
    );
  }

  return (
    <AppShell
      brandTitle={activeMembership?.schoolName || (isAr ? 'إدارة المدرسة' : 'School Admin')}
      brandSubtitle={roleBadgeLabel || activeMembership?.schoolCode || 'ERP'}
      userName={session?.user.fullName || ''}
      groups={navGroups}
      activeTab={tab}
      onSelectTab={(id) => {
        if (tab === 'customization' && id !== tab && unsavedCustomization
          && !window.confirm(isAr ? 'هل تريد مغادرة التخصيص دون حفظ؟' : 'Leave customization without saving?')) return;
        setTab(id as Tab);
      }}
      onLogout={() => {
        void logoutSession().finally(() => {
          router.push('/login');
        });
      }}
      locale={locale}
      onToggleLocale={toggleLocale}
      alertCount={alerts.length}
      onOpenAlerts={() => setShowAlertsModal(true)}
    >
      <div className="space-y-4">
        <ErrorBanner message={error} />

        {loading && !overview ? (
          <LoadingState label={isAr ? 'جاري تحميل بيانات المدرسة...' : 'Loading workspace...'} />
        ) : (
          <>
            {tab === 'overview' && overview && (
              <OverviewPanel
                schoolId={schoolId}
                schoolName={overview.school.name}
                schoolCode={overview.school.code}
                userName={session?.user.fullName || ''}
                academicYears={overview.academicYears}
                grades={overview.grades}
                classrooms={overview.classrooms}
                students={students}
                staff={staff}
                parents={parents}
                activeModules={activeModules}
                insights={overview.insights}
                initialLayout={overview.dashboardLayout}
                onLayoutChange={(nextLayout) =>
                  setOverview((prev) => (prev ? { ...prev, dashboardLayout: nextLayout } : prev))
                }
                canManageSchool={canManageSchool}
                locale={locale}
                onNavigate={(nextTab) => setTab(nextTab as Tab)}
                onAddStudent={() => setShowAddStudent(true)}
                onOpenCompleteness={() => {
                  setShowCompleteness(true);
                  setTab('students');
                }}
                onSelectStudent={(studentId) => {
                  const found = students.find((s) => s.id === studentId);
                  if (found) {
                    setSelectedStudent(found);
                    setTab('students');
                  }
                }}
              />
            )}

            {tab === 'academic' && overview && (
              <AcademicStructurePanel
                schoolId={schoolId}
                academicYears={overview.academicYears}
                grades={overview.grades}
                classrooms={overview.classrooms}
                staff={staff}
                studentPolicy={studentPolicy}
                students={students}
                activeModules={activeModules}
                initialViewMode={academicViewMode}
                initialBoardMode={assignmentBoardMode}
                locale={locale}
                onRefresh={() => loadAll(schoolId, Boolean(hasGroupsModule))}
                onSelectStudent={(studentProfileId) => {
                  const found = students.find((s) => s.id === studentProfileId);
                  if (found) {
                    setSelectedStudent(found);
                    setTab('students');
                  }
                }}
                onOpenTimetable={() => setTab('timetable')}
              />
            )}

            {tab === 'staff' && overview && (
              <StaffPanel
                schoolId={schoolId}
                staff={staff}
                grades={overview.grades}
                classrooms={overview.classrooms}
                locale={locale}
                onRefresh={() => loadAll(schoolId, Boolean(hasGroupsModule))}
                onOpenDragAssign={() => {
                  setAssignmentBoardMode('staff');
                  setAcademicViewMode('drag-assign');
                  setTab('academic');
                }}
              />
            )}

            {tab === 'students' && (
              <div className="space-y-4">
                <PageHeader
                  title={isAr ? 'الطلاب وأكواد ربط أولياء الأمور' : 'Students & Parent Invite Codes'}
                  subtitle={
                    isAr
                      ? 'إضافة الطلاب، الاستيراد الجماعي، وتجديد أكواد أولياء الأمور'
                      : 'Enroll students, bulk import via CSV, and manage parent invite codes'
                  }
                />

                <div className="flex flex-wrap items-center gap-2">
                  {canManageSchool && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => setShowAddStudent(true)}
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{isAr ? 'إضافة طالب' : 'Add Student'}</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowBulkImport(!showBulkImport)}
                      >
                        <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{isAr ? 'استيراد جماعي (CSV)' : 'Bulk Import'}</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setAssignmentBoardMode('students');
                          setAcademicViewMode('drag-assign');
                          setTab('academic');
                        }}
                      >
                        <span>{isAr ? 'تسكين الفصول (سحب وإفلات)' : 'Drag & Drop to Class'}</span>
                      </Button>
                    </>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={toggleCompletenessReport}
                  >
                    <span>{isAr ? 'تقرير اكتمال البيانات' : 'Completeness'}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={exportStudentsCSV}
                    disabled={students.length === 0}
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isAr ? 'تصدير بيانات الطلاب' : 'Export CSV'}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={printGeneralGradeRoster}
                    disabled={students.length === 0}
                  >
                    <Printer className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isAr ? 'كشف عام للصف' : 'General Roster'}</span>
                  </Button>
                </div>

                {showCompleteness && completenessReport && (
                  <Surface className="p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <span className="font-semibold text-academic-text">
                        {isAr
                          ? `اكتمال بيانات الطلاب (${completenessReport.totalStudents} طالب — ${completenessReport.missingRequiredStudentsCount} لديهم حقول إلزامية ناقصة)`
                          : `Student Data Completeness (${completenessReport.totalStudents} students — ${completenessReport.missingRequiredStudentsCount} missing required fields)`}
                      </span>
                    </div>
                    <div className="divide-y divide-academic-border">
                      {completenessReport.fields.map((f) => (
                        <div
                          key={f.key}
                          className="grid items-center gap-2 py-2.5 text-xs sm:grid-cols-[minmax(0,1fr)_minmax(9rem,1fr)_auto]"
                        >
                          <span>
                            {isAr ? f.labelAr : f.labelEn || f.labelAr}
                            {f.isRequired ? (isAr ? ' · إلزامي' : ' · Required') : (isAr ? ' · اختياري' : ' · Optional')}
                          </span>
                          <div className="space-y-1">
                            <span className="text-academic-muted">
                              {f.completedCount}/{completenessReport.totalStudents} ({f.completionPercent}%) · {f.missingCount} {isAr ? 'ناقص' : 'missing'}
                            </span>
                            <progress className="block h-1.5 w-full accent-academic-primary" aria-label={isAr ? f.labelAr : f.labelEn || f.labelAr} value={f.completionPercent} max={100} />
                          </div>
                          {f.missingCount > 0 && (
                            <Button type="button" size="sm" variant="secondary" onClick={() => {
                              setCfFilterKey(f.key);
                              setCfFilterOp('isEmpty');
                              setCfFilterVal('');
                              setStudentSearch('');
                              setStudentClassFilter('');
                              setStudentStatusFilter(canManageSchool ? 'ALL' : 'ACTIVE');
                              void applyCustomFieldFilter(f.key, 'isEmpty', '');
                            }}>
                              {isAr ? `عرض الناقص (${f.missingCount})` : `View missing (${f.missingCount})`}
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  </Surface>
                )}

                {showBulkImport && overview && (
                  <BulkImportStudentsPanel
                    schoolId={schoolId}
                    classrooms={overview.classrooms}
                    locale={locale}
                    onImported={() => loadAll(schoolId, Boolean(hasGroupsModule))}
                    onClose={() => setShowBulkImport(false)}
                  />
                )}

                <div className="flex flex-wrap items-center gap-2.5 w-full">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search
                      className="w-3.5 h-3.5 text-academic-muted absolute start-3 top-2.5"
                      strokeWidth={1.75}
                    />
                    <Input
                      placeholder={isAr ? 'بحث بالاسم أو اسم المستخدم أو الكود...' : 'Search students, username, or code...'}
                      value={studentSearch}
                      aria-label={isAr ? "البحث عن طالب" : "Search students"}
                      onChange={(e) => { setStudentSearch(e.target.value); setDirectoryPage(1); }}
                      className="ps-8 h-8 text-[12px] w-full"
                    />
                  </div>
                  <div className="w-56 shrink-0">
                    <Select
                      value={studentClassFilter}
                      aria-label={isAr ? "الفصل" : "Classroom"}
                      onChange={(e) => { setStudentClassFilter(e.target.value); setDirectoryPage(1); }}
                      className="h-8 text-[12px]"
                    >
                      <option value="">{isAr ? 'جميع الفصول' : 'All Classrooms'}</option>
                      {overview?.classrooms.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.grade.name} — {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex flex-wrap items-center rounded-[4px] border border-academic-border bg-academic-bg p-0.5 shrink-0">
                    {(
                      [
                        { id: 'ACTIVE', label: isAr ? 'النشطون' : 'Active' },
                        { id: 'PROVISIONAL', label: isAr ? 'التسجيل المؤقت' : 'Provisional' },
                        { id: 'CONFIRMED', label: isAr ? 'بانتظار المباشرة' : 'Confirmed' },
                        { id: 'INACTIVE', label: isAr ? 'المتوقفون' : 'Inactive' },
                        { id: 'TRANSFERRED', label: isAr ? 'المنقولون' : 'Transferred' },
                        { id: 'GRADUATED', label: isAr ? 'الخريجون' : 'Graduated' },
                        { id: 'ARCHIVED', label: isAr ? 'الأرشيف' : 'Archived' },
                        { id: 'ALL', label: isAr ? 'الكل' : 'All' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={studentStatusFilter === opt.id}
                        onClick={() => { setStudentStatusFilter(opt.id); setDirectoryPage(1); }}
                        className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors ${
                          studentStatusFilter === opt.id
                            ? 'bg-academic-surface text-academic-primary shadow-2xs border border-academic-border/60'
                            : 'text-academic-muted hover:text-academic-text'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {studentFieldDefs.some((d) => d.isActive) && (
                  <div className="flex flex-wrap items-center gap-2 w-full">
                    <div className="w-48">
                      <Select
                        aria-label={isAr ? "حقل التصفية" : "Filter field"}
                        value={cfFilterKey}
                        onChange={(e) => {
                          setCfFilterKey(e.target.value);
                          const field = studentFieldDefs.find((def) => def.key === e.target.value);
                          setCfFilterOp(field?.fieldType === 'MULTI_SELECT' ? 'in' : 'eq');
                          setCfFilterVal('');
                        }}
                        className="h-8 text-[12px]"
                      >
                        <option value="">{isAr ? 'تصفية بحقل مخصص...' : 'Filter by custom field...'}</option>
                        {studentFieldDefs
                          .filter((d) => d.isActive)
                          .map((d) => (
                            <option key={d.id} value={d.key}>
                              {isAr ? d.labelAr : d.labelEn || d.labelAr}
                            </option>
                          ))}
                      </Select>
                    </div>
                    {cfFilterKey && (
                      <>
                        <div className="w-36">
                          <Select
                            aria-label={isAr ? "شرط التصفية" : "Filter operator"}
                            value={cfFilterOp}
                            onChange={(e) => setCfFilterOp(e.target.value as CustomFieldFilterOperator)}
                            className="h-8 text-[12px]"
                          >
                            {filterFieldType === 'MULTI_SELECT'
                              ? <option value="in">{isAr ? 'يتضمن الخيار' : 'Includes choice'}</option>
                              : <option value="eq">{isAr ? 'يساوي' : 'Equals'}</option>}
                            {['TEXT', 'TEXTAREA', 'EMAIL', 'PHONE'].includes(filterFieldType ?? '') && (
                              <option value="contains">{isAr ? 'يحتوي' : 'Contains'}</option>
                            )}
                            {(filterFieldType === 'NUMBER' || filterFieldType === 'DATE') && (
                              <>
                                <option value="gt">{isAr ? 'أكبر من' : 'Greater than'}</option>
                                <option value="gte">{isAr ? 'أكبر من أو يساوي' : 'Greater than or equal'}</option>
                                <option value="lt">{isAr ? 'أصغر من' : 'Less than'}</option>
                                <option value="lte">{isAr ? 'أصغر من أو يساوي' : 'Less than or equal'}</option>
                              </>
                            )}
                            <option value="isEmpty">{isAr ? 'فارغ' : 'Is Empty'}</option>
                            <option value="isNotEmpty">{isAr ? 'مكتمل' : 'Is Not Empty'}</option>
                          </Select>
                        </div>
                        {cfFilterOp !== 'isEmpty' && cfFilterOp !== 'isNotEmpty' && (() => {
                          const def = studentFieldDefs.find((d) => d.key === cfFilterKey);
                          if (def && (def.fieldType === 'SELECT' || def.fieldType === 'MULTI_SELECT')) {
                            const opts = normalizeCustomFieldOptions(def.optionsJson);
                            return (
                              <div className="w-44">
                                <Select
                                  value={cfFilterVal}
                                  onChange={(e) => setCfFilterVal(e.target.value)}
                                  className="h-8 text-[12px]"
                                >
                                  <option value="">{isAr ? 'اختر...' : 'Select...'}</option>
                                  {opts.map((o) => (
                                    <option key={o.id} value={o.id}>
                                      {isAr ? o.labelAr : o.labelEn || o.labelAr}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            );
                          }
                          if (filterFieldType === 'BOOLEAN') {
                            return (
                              <Select value={cfFilterVal} onChange={(e) => setCfFilterVal(e.target.value)} className="h-8 text-[12px] w-44">
                                <option value="">{isAr ? 'اختر...' : 'Select...'}</option>
                                <option value="true">{isAr ? 'نعم' : 'Yes'}</option>
                                <option value="false">{isAr ? 'لا' : 'No'}</option>
                              </Select>
                            );
                          }
                          return (
                            <Input
                              type={filterFieldType === 'DATE' ? 'date' : filterFieldType === 'NUMBER' ? 'number' : 'text'}
                              step={filterFieldType === 'NUMBER' ? 'any' : undefined}
                              value={cfFilterVal}
                              onChange={(e) => setCfFilterVal(e.target.value)}
                              placeholder={isAr ? 'القيمة...' : 'Value...'}
                              className="h-8 text-[12px] w-44"
                            />
                          );
                        })()}
                        <Button type="button" size="sm" disabled={!cfFilterVal && cfFilterOp !== 'isEmpty' && cfFilterOp !== 'isNotEmpty'} onClick={() => void applyCustomFieldFilter()}>
                          {isAr ? 'تطبيق التصفية' : 'Apply Filter'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setCfFilterKey('');
                            setCfFilterVal('');
                            applyCustomFieldFilter('');
                          }}
                        >
                          {isAr ? 'إلغاء' : 'Reset'}
                        </Button>
                      </>
                    )}
                  </div>
                )}

                {appliedFilter && (
                  <div className="flex flex-wrap items-center gap-2 text-xs" role="status">
                    <Badge tone="primary">{isAr ? 'تصفية مفعلة' : 'Filter applied'}</Badge>
                    <span>{studentFieldDefs.find((field) => field.key === appliedFilter.fieldKey)?.[isAr ? 'labelAr' : 'labelEn'] || studentFieldDefs.find((field) => field.key === appliedFilter.fieldKey)?.labelAr}</span>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setCfFilterKey(''); setCfFilterVal(''); applyCustomFieldFilter(''); }}>{isAr ? 'مسح التصفية' : 'Clear filter'}</Button>
                  </div>
                )}
                {columnDefinitions.length > 0 && (
                  <details className="rounded border border-academic-border px-3 py-2 text-xs">
                    <summary className="cursor-pointer font-medium">{isAr ? 'أعمدة الجدول' : 'Table columns'}</summary>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {columnDefinitions.map((field) => (
                        <label key={field.key} className="flex items-center gap-1.5">
                          <input type="checkbox" checked={visibleColumns.some((column) => column.key === field.key)}
                            disabled={visibleColumns.length >= 6 && !visibleColumns.some((column) => column.key === field.key)}
                            onChange={(event) => setHiddenColumns((previous) => {
                              const visible = new Set(visibleColumns.map((column) => column.key));
                              if (event.target.checked) visible.add(field.key); else visible.delete(field.key);
                              return [...previous.filter((key) => !columnDefinitions.some((column) => column.key === key)), ...columnDefinitions.filter((column) => !visible.has(column.key)).map((column) => column.key)];
                            })} />
                          {isAr ? field.labelAr : field.labelEn || field.labelAr}
                        </label>
                      ))}
                    </div>
                  </details>
                )}
                <ErrorBanner message={directoryError} />
                {directoryError ? null : directoryLoading ? <p role="status" className="text-xs text-academic-muted">{isAr ? 'جاري تحميل الطلاب…' : 'Loading students…'}</p> : filteredStudents.length === 0 ? (
                  <EmptyState title={isAr ? 'لا يوجد طلاب مطابقون' : 'No matching students'} />
                ) : (
                  <Surface className="overflow-x-auto">
                    <table className="w-full text-[13px] text-start border-collapse">
                      <thead>
                        <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                          <th className="py-2.5 px-3 text-start">{isAr ? 'الطالب' : 'Student'}</th>
                          <th className="py-2.5 px-3 text-start">{isAr ? 'اسم المستخدم' : 'Username'}</th>
                          <th className="py-2.5 px-3 text-start">{isAr ? 'الفصل' : 'Classroom'}</th>
                          {visibleColumns.map((d) => (
                              <th key={d.id} className="py-2.5 px-3 text-start">
                                {isAr ? d.labelAr : d.labelEn || d.labelAr}
                              </th>
                            ))}
                          <th className="py-2.5 px-3 text-start">{isAr ? 'كود ولي الأمر' : 'Parent Code'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-academic-border">
                        {filteredStudents.map((st) => (
                          <tr
                            key={st.id}
                            onClick={() => setSelectedStudent(st)}
                            className="hover:bg-academic-bg/70 cursor-pointer transition-colors duration-150"
                          >
                            <td className="py-2.5 px-3 font-medium text-academic-text">
                              <span>{st.user.fullName}</span>
                              {st.status === 'GRADUATED' && (
                                <Badge tone="primary" className="ms-2">
                                  {isAr ? 'متخرج' : 'Graduated'}
                                </Badge>
                              )}
                              {st.status === 'TRANSFERRED' && (
                                <Badge tone="neutral" className="ms-2">
                                  {isAr ? 'منقول' : 'Transferred'}
                                </Badge>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[12px] text-academic-muted">
                              {st.user.username}
                            </td>
                            <td className="py-2.5 px-3 text-[12px] text-academic-muted">
                              {st.classroom
                                ? `${st.classroom.grade.name} — ${st.classroom.name}`
                                : '—'}
                            </td>
                            {visibleColumns.map((d) => (
                                <td key={d.id} className="py-2.5 px-3 text-[12px] text-academic-text">
                                  {formatCustomFieldValue(d, st.customFields?.[d.key], isAr)}
                                </td>
                              ))}
                            <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => {
                                    navigator.clipboard?.writeText(st.parentInviteCode);
                                    setCopiedCode(st.parentInviteCode);
                                    setTimeout(() => setCopiedCode(''), 1500);
                                  }}
                                  className="inline-flex items-center gap-1.5 font-mono text-[12px] bg-academic-selected text-academic-primary px-2 py-0.5 rounded-[4px] border border-academic-primary/20 hover:bg-academic-selected/70 transition-colors duration-150"
                                >
                                  {copiedCode === st.parentInviteCode ? (
                                    <Check className="w-3 h-3" strokeWidth={2} />
                                  ) : (
                                    <Copy className="w-3 h-3" strokeWidth={1.75} />
                                  )}
                                  <span>{st.parentInviteCode}</span>
                                </button>
                                <button
                                  onClick={async () => {
                                    await apiFetch(
                                      `/school-admin/students/${st.id}/regenerate-code`,
                                      { method: 'POST', schoolId },
                                    );
                                    await loadAll(schoolId, Boolean(hasGroupsModule));
                                  }}
                                  className="p-1 rounded-[4px] border border-academic-border text-academic-muted hover:text-academic-text hover:bg-academic-bg"
                                  title={isAr ? 'توليد كود جديد' : 'Regenerate code'}
                                >
                                  <RefreshCw className="w-3 h-3" strokeWidth={1.75} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Surface>
                )}
              </div>
            )}

            {tab === 'students' && directory && directory.total > 0 && (
              <nav aria-label={isAr ? 'صفحات الطلاب' : 'Student pages'} className="flex items-center justify-between gap-3 text-xs">
                <Button type="button" variant="secondary" size="sm" disabled={directoryLoading || directoryPage <= 1} onClick={() => setDirectoryPage((page) => page - 1)}>{isAr ? 'السابق' : 'Previous'}</Button>
                <span role="status">{directory.page} / {Math.ceil(directory.total / directory.limit)} · {directory.total} {isAr ? 'طالب' : 'students'}</span>
                <Button type="button" variant="secondary" size="sm" disabled={directoryLoading || directoryPage * directory.limit >= directory.total} onClick={() => setDirectoryPage((page) => page + 1)}>{isAr ? 'التالي' : 'Next'}</Button>
              </nav>
            )}

            {tab === 'student_registration' && overview && (
              <StudentRegistrationPanel
                schoolId={schoolId}
                grades={overview.grades}
                classrooms={overview.classrooms}
                customFieldDefs={studentFieldDefs}
                fieldOverrides={studentFieldOverrides}
                studentPolicy={studentPolicy}
                locale={locale}
                onCreated={async () => {
                  if (hasPerm('students.view')) {
                    await loadAll(schoolId, Boolean(hasGroupsModule));
                  }
                }}
              />
            )}

            {tab === 'my_students' && overview && (
              <MyStudentsPanel
                schoolId={schoolId}
                currentUserId={session?.user.id ?? ''}
                canAssignTeachers={canManageSchool || isSupervisor}
                activeModules={activeModules}
                grades={overview.grades}
                classrooms={overview.classrooms}
                staff={staff}
                students={activeStudents}
                locale={locale}
              />
            )}

            {tab === 'groups' && overview && (
              <GroupsPanel
                schoolId={schoolId}
                groups={groups}
                classrooms={overview.classrooms}
                staff={staff}
                students={students}
                locale={locale}
                onRefresh={() => loadAll(schoolId, true)}
              />
            )}

            {tab === 'parents' && (
              <ParentsPanel
                schoolId={schoolId}
                parents={parents}
                locale={locale}
                onSelectStudent={(studentProfileId) => {
                  setTab('students');
                  const target = students.find((s) => s.id === studentProfileId);
                  if (target) setSelectedStudent(target);
                }}
              />
            )}
            {tab === 'timetable' && overview && (
              <TimetablePanel
                schoolId={schoolId}
                classrooms={overview.classrooms}
                staff={staff}
                locale={locale}
                onClassroomUpdated={() => loadAll(schoolId, Boolean(hasGroupsModule))}
              />
            )}
            {tab === 'communication' && (
              <CommunicationPanel schoolId={schoolId} locale={locale} />
            )}
            {tab === 'attendance' && overview && (
              <AttendancePanel
                schoolId={schoolId}
                classrooms={overview.classrooms}
                students={activeStudents}
                locale={locale}
              />
            )}
            {tab === 'homework' && overview && (
              <HomeworkPanel
                schoolId={schoolId}
                classrooms={overview.classrooms}
                students={activeStudents}
                canCustomizeGrading={canManageSchool}
                locale={locale}
              />
            )}
            {tab === 'grades' && overview && (
              <GradesCertificatesPanel
                schoolId={schoolId}
                schoolName={activeMembership?.schoolName}
                classrooms={overview.classrooms}
                students={activeStudents}
                canCustomizeGrading={canManageSchool}
                locale={locale}
              />
            )}
            {tab === 'transport' && (
              <TransportPanel
                schoolId={schoolId}
                students={activeStudents}
                staff={staff}
                locale={locale}
              />
            )}
            {tab === 'finance' && (
              <FinancePanel
                schoolId={schoolId}
                schoolName={activeMembership?.schoolName}
                students={students}
                classrooms={overview?.classrooms ?? []}
                locale={locale}
              />
            )}
            {tab === 'roles' && (
              <RolesTreePanel schoolId={schoolId} locale={locale} />
            )}
            {tab === 'customization' && (
              <CustomFieldsSettingsPanel
                schoolId={schoolId}
                locale={locale}
                onUnsavedChange={setUnsavedCustomization}
                onSchemaChanged={() => refreshStudentCustomFields(schoolId)}
              />
            )}
            {tab === 'enrollment-policy' && (
              <EnrollmentPolicyPanel schoolId={schoolId} locale={locale} />
            )}
            {tab === 'settings' && (
              <div className="space-y-4">
                <PageHeader
                  title={isAr ? 'الإعدادات' : 'Settings'}
                  subtitle={
                    isAr
                      ? 'إدارة الحساب وتفضيلات اللغة وكلمة المرور'
                      : 'Manage your account, language, and password preferences'
                  }
                />

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Profile Card */}
                  <Surface className="p-4 space-y-3">
                    <h3 className="text-[14px] font-semibold text-academic-text border-b border-academic-border pb-2">
                      {isAr ? 'الملف الشخصي' : 'My Profile'}
                    </h3>
                    <div className="space-y-2.5 text-[13px]">
                      <div className="flex items-center justify-between py-1 border-b border-academic-border/50">
                        <span className="text-academic-muted">{isAr ? 'الاسم الكامل' : 'Full Name'}</span>
                        <span className="font-semibold text-academic-text">{session?.user.fullName}</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-academic-border/50">
                        <span className="text-academic-muted">{isAr ? 'اسم المستخدم' : 'Username'}</span>
                        <span className="font-mono text-academic-text">{session?.user.username}</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-academic-border/50">
                        <span className="text-academic-muted">{isAr ? 'المدرسة' : 'School'}</span>
                        <span className="font-medium text-academic-text">
                          {activeMembership?.schoolName} ({activeMembership?.schoolCode})
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1">
                        <span className="text-academic-muted">{isAr ? 'الدور والصلاحية' : 'Role'}</span>
                        <Badge tone="primary">{roleBadgeLabel}</Badge>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-academic-border flex items-center justify-between">
                      <span className="text-[12px] text-academic-muted">
                        {isAr ? 'لغة واتجاه الواجهة' : 'Interface Language'}
                      </span>
                      <Button type="button" size="sm" variant="secondary" onClick={toggleLocale}>
                        {isAr ? 'التبديل إلى English (LTR)' : 'Switch to العربية (RTL)'}
                      </Button>
                    </div>
                  </Surface>

                  {/* Change Password Card */}
                  <Surface className="p-4 space-y-3">
                    <h3 className="text-[14px] font-semibold text-academic-text border-b border-academic-border pb-2">
                      {isAr ? 'تغيير كلمة المرور' : 'Change Password'}
                    </h3>
                    <form onSubmit={handleChangeMyPassword} className="space-y-3">
                      <div>
                        <label className="block text-[12px] font-medium mb-1">
                          {isAr ? 'كلمة المرور الحالية' : 'Current Password'}
                        </label>
                        <Input
                          type="password"
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium mb-1">
                          {isAr ? 'كلمة المرور الجديدة' : 'New Password'}
                        </label>
                        <Input
                          type="password"
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                        />
                      </div>
                      <Button type="submit" size="sm" disabled={changingPassword}>
                        {changingPassword
                          ? isAr
                            ? 'جاري الحفظ...'
                            : 'Updating...'
                          : isAr
                            ? 'تحديث كلمة المرور'
                            : 'Update Password'}
                      </Button>
                    </form>
                  </Surface>
                  </div>
              </div>
            )}
          </>
        )}
      </div>

      <StudentDetailDrawer
        student={selectedStudent}
        schoolId={schoolId}
        schoolName={activeMembership?.schoolName}
        classrooms={overview?.classrooms || []}
        activeModules={activeModules}
        customFieldDefs={studentFieldDefs}
        fieldOverrides={studentFieldOverrides}
        studentPolicy={studentPolicy}
        locale={locale}
        onClose={() => setSelectedStudent(null)}
        onUpdated={() => loadAll(schoolId, Boolean(hasGroupsModule))}
      />

      <AddStudentDrawer
        open={showAddStudent}
        schoolId={schoolId}
        classrooms={overview?.classrooms || []}
        customFieldDefs={studentFieldDefs}
        fieldOverrides={studentFieldOverrides}
        studentPolicy={studentPolicy}
        locale={locale}
        onClose={() => setShowAddStudent(false)}
        onCreated={() => loadAll(schoolId, Boolean(hasGroupsModule))}
      />

      <Modal
        open={showAlertsModal}
        title={isAr ? 'التنبيهات الذكية' : 'Smart Alerts'}
        onClose={() => setShowAlertsModal(false)}
      >
        {alerts.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-academic-muted">
            {isAr
              ? 'لا توجد تنبيهات عاجلة حالياً — كل الأمور تسير بشكل منتظم.'
              : 'No urgent alerts right now — everything looks good.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {alerts.map((al) => {
              const style =
                al.severity === 'danger'
                  ? {
                      card: 'border-s-red-600 hover:border-red-300',
                      iconWrap: 'bg-red-50 text-red-700 border-red-200',
                      pill: 'text-red-700 bg-red-50 border-red-200',
                    }
                  : al.severity === 'warning'
                    ? {
                        card: 'border-s-[#B49A65] hover:border-[#B49A65]/60',
                        iconWrap: 'bg-[#F7F3EA] text-[#846E3E] border-[#B49A65]/40',
                        pill: 'text-[#846E3E] bg-[#F7F3EA] border-[#B49A65]/40',
                      }
                    : {
                        card: 'border-s-academic-primary hover:border-academic-primary/40',
                        iconWrap: 'bg-academic-selected text-academic-primary border-academic-primary/20',
                        pill: 'text-academic-primary bg-academic-selected border-academic-primary/20',
                      };
              return (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => {
                    setTab(al.targetTab as Tab);
                    setShowAlertsModal(false);
                  }}
                  className={`group w-full text-start p-3 rounded-[4px] border border-academic-border border-s-[3px] bg-academic-surface hover:bg-academic-bg/50 transition-colors flex items-center justify-between gap-3 ${style.card}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-[4px] border flex items-center justify-center shrink-0 mt-0.5 ${style.iconWrap}`}
                    >
                      <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-academic-text leading-snug">
                        {isAr ? al.titleAr : al.titleEn}
                      </p>
                      <p className="text-[11px] text-academic-muted mt-0.5 leading-relaxed">
                        {isAr ? al.detailAr : al.detailEn}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border text-[11px] font-medium shrink-0 ${style.pill}`}
                  >
                    <span>{isAr ? 'معالجة' : 'Open'}</span>
                    <ArrowUpLeft className="w-3 h-3" strokeWidth={1.75} />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
