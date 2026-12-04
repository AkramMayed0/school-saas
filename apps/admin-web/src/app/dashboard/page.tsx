'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpLeft,
  BookOpen,
  Bus,
  Calendar,
  CalendarCheck,
  Check,
  Copy,
  Download,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Lock,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Unlock,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch, AuthSession, clearSession, getSession } from '@/lib/api';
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
import { exportToCsv } from '@/lib/csv';
import { toast } from '@/components/ui/Toast';

type Tab =
  | 'overview'
  | 'academic'
  | 'timetable'
  | 'staff'
  | 'students'
  | 'parents'
  | 'groups'
  | 'communication'
  | 'attendance'
  | 'homework'
  | 'transport'
  | 'finance'
  | 'settings';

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
}

interface StudentItem {
  id: string;
  academicCode: string;
  parentInviteCode: string;
  status?: 'ACTIVE' | 'GRADUATED' | 'TRANSFERRED';
  graduatedYear?: string | null;
  initialPassword?: string | null;
  birthDate?: string | null;
  district?: string | null;
  address?: string | null;
  studentPhone?: string | null;
  guardianPhone?: string | null;
  user: { id: string; username: string; fullName: string };
  classroom?: { id?: string; name: string; grade: { name: string } } | null;
}

interface StaffItem {
  id: string;
  user: { id: string; username: string; fullName: string };
  roles: { role: string }[];
}

interface GroupItem {
  id: string;
  name: string;
  description?: string;
  type: string;
  _count: { members: number; posts: number };
}

interface PostItem {
  id: string;
  content: string;
  allowComments: boolean;
  isPinned: boolean;
  createdAt: string;
  author: { fullName: string };
  _count: { comments: number };
}

interface CommentItem {
  id: string;
  content: string;
  createdAt: string;
  author: { fullName: string };
}

export default function SchoolDashboardPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('ar');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [schoolId, setSchoolId] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [parents, setParents] = useState<ParentDirectoryItem[]>([]);
  const [staff, setStaff] = useState<StaffMemberItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);

  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('');
  const [studentStatusFilter, setStudentStatusFilter] = useState<'ALL' | 'ACTIVE' | 'GRADUATED' | 'TRANSFERRED'>('ACTIVE');
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentDetailItem | null>(null);
  const [staffSearch, setStaffSearch] = useState('');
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

  const [newStudentCreds, setNewStudentCreds] = useState<{
    fullName: string;
    username: string;
    temporaryPassword: string;
    parentInviteCode: string;
  } | null>(null);

  // Academic forms
  const [yearName, setYearName] = useState('');
  const [gradeName, setGradeName] = useState('');
  const [className, setClassName] = useState('');
  const [selectedGradeId, setSelectedGradeId] = useState('');
  const [selectedYearId, setSelectedYearId] = useState('');

  // Staff form
  const [staffName, setStaffName] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState('TEACHER');

  // Student form
  const [studentName, setStudentName] = useState('');
  const [studentClassId, setStudentClassId] = useState('');

  // Groups state
  const [groupName, setGroupName] = useState('');
  const [groupClassId, setGroupClassId] = useState('');
  const [activeGroup, setActiveGroup] = useState<GroupItem | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [postContent, setPostContent] = useState('');
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CommentItem[]>>({});
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});

  const activeMembership = session?.memberships.find((m) => m.schoolId === schoolId);
  const activeModules = activeMembership?.activeModules || [];
  const hasGroupsModule = activeModules.includes('GROUPS');
  const userRoles = activeMembership?.roles ?? [];
  const isAdmin = userRoles.includes('SCHOOL_ADMIN');
  const isVicePrincipal = !isAdmin && userRoles.includes('VICE_PRINCIPAL');
  const isSupervisor = !isAdmin && !isVicePrincipal && userRoles.includes('SUPERVISOR');
  const isTeacher =
    !isAdmin && !isVicePrincipal && !isSupervisor && userRoles.includes('TEACHER');
  const canManageSchool = isAdmin || isVicePrincipal;
  const isStaffPortalUser = canManageSchool || isSupervisor || isTeacher;

  const loadAll = useCallback(
    async (sid: string, groupsEnabled: boolean, manageAllowed = canManageSchool) => {
      setLoading(true);
      setError('');
      try {
        const [ov, st, sf, pr, al] = await Promise.all([
          apiFetch<OverviewData>('/school-admin/overview', { schoolId: sid }),
          apiFetch<StudentItem[]>('/school-admin/students', { schoolId: sid }),
          manageAllowed
            ? apiFetch<StaffMemberItem[]>('/school-admin/staff', { schoolId: sid })
            : Promise.resolve([] as StaffMemberItem[]),
          manageAllowed
            ? apiFetch<ParentDirectoryItem[]>('/school-admin/parents', { schoolId: sid })
            : Promise.resolve([] as ParentDirectoryItem[]),
          apiFetch<{ count: number; alerts: typeof alerts }>('/school-admin/alerts', {
            schoolId: sid,
          }).catch(() => ({ count: 0, alerts: [] })),
        ]);
        setOverview(ov);
        setStudents(st);
        setStaff(sf);
        setParents(pr);
        setAlerts(al.alerts);
        if (ov.grades[0]) setSelectedGradeId((prev) => prev || ov.grades[0].id);
        if (ov.academicYears[0]) setSelectedYearId((prev) => prev || ov.academicYears[0].id);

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

  async function openGroup(group: GroupItem) {
    setActiveGroup(group);
    const list = await apiFetch<PostItem[]>(`/groups/${group.id}/posts`, { schoolId });
    setPosts(list);
  }

  async function loadComments(postId: string) {
    const list = await apiFetch<CommentItem[]>(`/groups/posts/${postId}/comments`, {
      schoolId,
    });
    setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
  }

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{
        fullName: string;
        credentials: { username: string; temporaryPassword: string };
        parentInviteCode: string;
      }>('/school-admin/students', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          fullName: studentName,
          classroomId: studentClassId || undefined,
        }),
      });
      setNewStudentCreds({
        fullName: res.fullName,
        username: res.credentials.username,
        temporaryPassword: res.credentials.temporaryPassword,
        parentInviteCode: res.parentInviteCode,
      });
      setStudentName('');
      await loadAll(schoolId, Boolean(hasGroupsModule));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create student');
    }
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/school-admin/staff', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          fullName: staffName,
          username: staffUsername,
          password: staffPassword,
          roles: [staffRole],
          allClassrooms: staffRole === 'SUPERVISOR',
        }),
      });
      setStaffName('');
      setStaffUsername('');
      setStaffPassword('');
      await loadAll(schoolId, Boolean(hasGroupsModule));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add staff');
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/groups', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          name: groupName,
          type: 'CLASS',
          classroomId: groupClassId || undefined,
        }),
      });
      setGroupName('');
      await loadAll(schoolId, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group');
    }
  }

  async function handlePublishPost(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup || !postContent.trim()) return;
    await apiFetch(`/groups/${activeGroup.id}/posts`, {
      method: 'POST',
      schoolId,
      body: JSON.stringify({ content: postContent }),
    });
    setPostContent('');
    await openGroup(activeGroup);
  }

  async function handleToggleComments(post: PostItem) {
    await apiFetch(`/groups/posts/${post.id}/settings`, {
      method: 'PATCH',
      schoolId,
      body: JSON.stringify({ allowComments: !post.allowComments }),
    });
    if (activeGroup) await openGroup(activeGroup);
  }

  async function handleAddComment(postId: string) {
    const text = commentDraft[postId]?.trim();
    if (!text) return;
    await apiFetch(`/groups/posts/${postId}/comments`, {
      method: 'POST',
      schoolId,
      body: JSON.stringify({ content: text }),
    });
    setCommentDraft((prev) => ({ ...prev, [postId]: '' }));
    await loadComments(postId);
  }

  const activeStudents = useMemo(
    () => students.filter((s) => (s.status ?? 'ACTIVE') === 'ACTIVE'),
    [students],
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      const stStatus = s.status ?? 'ACTIVE';
      if (studentStatusFilter !== 'ALL' && stStatus !== studentStatusFilter) {
        return false;
      }
      if (studentClassFilter && s.classroom?.name !== studentClassFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.user.fullName.toLowerCase().includes(q) ||
        s.user.username.toLowerCase().includes(q) ||
        s.academicCode.toLowerCase().includes(q) ||
        s.parentInviteCode.toLowerCase().includes(q)
      );
    });
  }, [students, studentSearch, studentClassFilter, studentStatusFilter]);

  function exportStudentsCSV() {
    exportToCsv(
      `students-${new Date().toISOString().slice(0, 10)}.csv`,
      isAr
        ? [
            'الاسم الكامل',
            'اسم المستخدم',
            'كلمة المرور',
            'الرقم الأكاديمي',
            'تاريخ الميلاد',
            'المنطقة',
            'السكن',
            'جوال ولي الأمر',
            'جوال الطالب',
            'الفصل',
            'كود ولي الأمر',
          ]
        : [
            'Full Name',
            'Username',
            'Password',
            'Academic Code',
            'Date of Birth',
            'District',
            'Address',
            'Guardian Phone',
            'Student Phone',
            'Classroom',
            'Parent Code',
          ],
      students.map((s) => [
        s.user.fullName,
        s.user.username,
        s.initialPassword ?? '',
        s.academicCode,
        s.birthDate ?? '',
        s.district ?? '',
        s.address ?? '',
        s.guardianPhone ?? '',
        s.studentPhone ?? '',
        s.classroom ? `${s.classroom.grade.name} - ${s.classroom.name}` : '',
        s.parentInviteCode,
      ]),
    );
  }

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (m) =>
        m.user.fullName.toLowerCase().includes(q) ||
        m.user.username.toLowerCase().includes(q),
    );
  }, [staff, staffSearch]);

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
        ...(canManageSchool
          ? [{ id: 'staff', label: isAr ? 'المعلمون والمشرفون' : 'Staff & Faculty', icon: Users, badge: staff.length }]
          : []),
        {
          id: 'students',
          label: isTeacher ? (isAr ? 'طلابي' : 'My Students') : isAr ? 'الطلاب' : 'Students',
          icon: BookOpen,
          badge: students.length,
        },
        ...(canManageSchool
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
                ? [{ id: 'homework', label: isAr ? 'الواجبات والدرجات' : 'Homework', icon: FileText }]
                : []),
              ...(canManageSchool && activeModules.includes('TRANSPORT')
                ? [{ id: 'transport', label: isAr ? 'النقل المدرسي' : 'Transport', icon: Bus }]
                : []),
              ...(canManageSchool && activeModules.includes('FINANCE')
                ? [{ id: 'finance', label: isAr ? 'المالية والرسوم' : 'Finance', icon: Wallet }]
                : []),
            ],
          },
        ]
      : []),
    {
      title: isAr ? 'النظام' : 'System',
      items: [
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
              clearSession();
              router.replace('/login');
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
      onSelectTab={(id) => setTab(id as Tab)}
      onLogout={() => {
        clearSession();
        router.push('/login');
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
                academicYears={overview.academicYears}
                classrooms={overview.classrooms}
                students={students}
                staff={staff}
                parents={parents}
                activeModules={activeModules}
                canManageSchool={canManageSchool}
                locale={locale}
                onNavigate={(nextTab) => setTab(nextTab as Tab)}
                onAddStudent={() => setShowAddStudent(true)}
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
                students={students}
                activeModules={activeModules}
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
                    </>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={exportStudentsCSV}
                    disabled={students.length === 0}
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isAr ? 'تصدير بيانات الطلاب' : 'Export CSV'}</span>
                  </Button>
                </div>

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
                      onChange={(e) => setStudentSearch(e.target.value)}
                      className="ps-8 h-8 text-[12px] w-full"
                    />
                  </div>
                  <div className="w-56 shrink-0">
                    <Select
                      value={studentClassFilter}
                      onChange={(e) => setStudentClassFilter(e.target.value)}
                      className="h-8 text-[12px]"
                    >
                      <option value="">{isAr ? 'جميع الفصول' : 'All Classrooms'}</option>
                      {overview?.classrooms.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.grade.name} — {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex items-center rounded-[4px] border border-academic-border bg-academic-bg p-0.5 shrink-0">
                    {(
                      [
                        { id: 'ACTIVE', label: isAr ? 'النشطون' : 'Active' },
                        { id: 'GRADUATED', label: isAr ? 'الخريجون' : 'Graduated' },
                        { id: 'TRANSFERRED', label: isAr ? 'المنقولون' : 'Transferred' },
                        { id: 'ALL', label: isAr ? 'الكل' : 'All' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStudentStatusFilter(opt.id)}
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

                {filteredStudents.length === 0 ? (
                  <EmptyState title={isAr ? 'لا يوجد طلاب مطابقون' : 'No matching students'} />
                ) : (
                  <Surface className="overflow-x-auto">
                    <table className="w-full text-[13px] text-start border-collapse">
                      <thead>
                        <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                          <th className="py-2.5 px-3 text-start">{isAr ? 'الطالب' : 'Student'}</th>
                          <th className="py-2.5 px-3 text-start">{isAr ? 'اسم المستخدم' : 'Username'}</th>
                          <th className="py-2.5 px-3 text-start">{isAr ? 'الفصل' : 'Classroom'}</th>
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
                locale={locale}
              />
            )}
            {tab === 'transport' && (
              <TransportPanel
                schoolId={schoolId}
                students={activeStudents}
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
            {tab === 'settings' && (
              <div className="space-y-4">
                <PageHeader
                  title={isAr ? 'الإعدادات والملف الشخصي' : 'Settings & Profile'}
                  subtitle={
                    isAr
                      ? 'إدارة بيانات حسابك الشخصي وكلمة المرور وتفضيلات اللغة'
                      : 'Manage your profile, password, and workspace preferences'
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
        locale={locale}
        onClose={() => setSelectedStudent(null)}
        onUpdated={() => loadAll(schoolId, Boolean(hasGroupsModule))}
      />

      <AddStudentDrawer
        open={showAddStudent}
        schoolId={schoolId}
        classrooms={overview?.classrooms || []}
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
