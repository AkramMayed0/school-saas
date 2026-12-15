'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Download,
  GraduationCap,
  Landmark,
  Search,
  Users,
} from 'lucide-react';
import {
  DEFAULT_MINISTRY_PERMISSIONS,
  MinistryPermissions,
} from '@school-saas/shared';
import { apiFetch, getSession, logoutSession } from '@/lib/api';
import {
  applyDocumentDirection,
  getSavedLocale,
  Locale,
} from '@/lib/design-tokens';
import { exportToCsv } from '@/lib/csv';
import { AppShell, NavGroup } from '@/components/ui/AppShell';
import {
  Badge,
  Button,
  Drawer,
  ErrorBanner,
  Input,
  LoadingState,
  PageHeader,
  Select,
  Surface,
} from '@/components/ui';

interface MinistryOverviewRes {
  summary: {
    totalSchools: number;
    activeSchools: number;
    totalStudents: number;
    regularCount: number;
    homeschoolCount: number;
    boysCount: number;
    girlsCount: number;
    scholarshipStudentsCount: number;
    byStatus: { status: string; count: number }[];
  };
  schools: {
    id: string;
    name: string;
    code: string;
    isActive: boolean;
    _count: {
      studentProfiles: number;
      classrooms: number;
      memberships: number;
    };
  }[];
}

interface MinistryStudentItem {
  id: string;
  academicCode: string;
  enrollmentNumber?: string | null;
  status: string;
  genderTrack?: string | null;
  studyMode?: string | null;
  enrollmentType?: string | null;
  seatBookedPaid?: boolean;
  scholarshipJson?: { isActive?: boolean; name?: string; discountPercent?: number } | null;
  user: { id: string; fullName: string; username: string };
  school: { id: string; name: string; code: string };
  classroom?: { id: string; name: string; grade: { id: string; name: string } } | null;
}

interface MinistryStudentDossier {
  student: MinistryStudentItem & {
    birthDate?: string | null;
    district?: string | null;
    graduatedYear?: string | null;
  };
  grades:
    | { id: string; subjectName: string; term: string; score: string; maxScore: string }[]
    | null;
  attendance: { id: string; date: string; status: string }[] | null;
  finance: {
    invoices: { id: string; title: string; amount: string; status: string; dueDate: string }[];
    pledges: {
      id: string;
      remainingAmount: number;
      dueDate: string;
      status: string;
      signedByName?: string | null;
    }[];
  } | null;
}

export default function MinistryPortalPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('ar');
  const [userName, setUserName] = useState('وزارة التربية والتعليم');
  const [ministryTitle, setMinistryTitle] = useState('وزارة التربية والتعليم');
  const [perms, setPerms] = useState<MinistryPermissions>(DEFAULT_MINISTRY_PERMISSIONS);
  const [activeTab, setActiveTab] = useState<'schools' | 'students'>('schools');

  const [overview, setOverview] = useState<MinistryOverviewRes | null>(null);
  const [selectedSchoolDetail, setSelectedSchoolDetail] = useState<{
    school: {
      id: string;
      name: string;
      code: string;
      grades: {
        id: string;
        name: string;
        classrooms: { id: string; name: string; _count: { students: number } }[];
      }[];
      _count: { studentProfiles: number; memberships: number; classrooms: number };
    };
    breakdown: {
      byStatus: { status: string; count: number }[];
      byStudyMode: { studyMode: string; count: number }[];
      byGenderTrack: { genderTrack: string; count: number }[];
    };
    financeSummary?: {
      totalInvoices: number;
      unpaidInvoices: number;
      activePledges: number;
    } | null;
  } | null>(null);

  const [searchQ, setSearchQ] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [studyModeFilter, setStudyModeFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [scholarshipOnly, setScholarshipOnly] = useState(false);
  const [studentPage, setStudentPage] = useState(1);
  const [studentRes, setStudentRes] = useState<{
    total: number;
    page: number;
    limit: number;
    items: MinistryStudentItem[];
  } | null>(null);
  const [selectedDossier, setSelectedDossier] = useState<MinistryStudentDossier | null>(null);

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  const isAr = locale === 'ar';

  const loadOverview = useCallback(async (canStats: boolean) => {
    if (!canStats) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const ov = await apiFetch<MinistryOverviewRes>('/ministry/overview');
      setOverview(ov);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ministry overview');
    } finally {
      setLoading(false);
    }
  }, []);

  const searchStudents = useCallback(
    async (page = 1) => {
      setSearching(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (searchQ.trim()) params.set('q', searchQ.trim());
        if (schoolFilter) params.set('schoolId', schoolFilter);
        if (statusFilter) params.set('status', statusFilter);
        if (studyModeFilter) params.set('studyMode', studyModeFilter);
        if (genderFilter) params.set('genderTrack', genderFilter);
        if (scholarshipOnly) params.set('hasScholarship', 'true');
        params.set('page', String(page));
        params.set('limit', '25');
        const res = await apiFetch<NonNullable<typeof studentRes>>(
          `/ministry/students?${params.toString()}`,
        );
        setStudentRes(res);
        setStudentPage(page);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to search students');
      } finally {
        setSearching(false);
      }
    },
    [searchQ, schoolFilter, statusFilter, studyModeFilter, genderFilter, scholarshipOnly],
  );

  useEffect(() => {
    const saved = getSavedLocale();
    setLocale(saved);
    applyDocumentDirection(saved);

    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    if (!session.user.isMinistryAdmin && !session.user.isSuperAdmin) {
      router.replace('/dashboard');
      return;
    }

    const effectivePerms = session.user.isSuperAdmin
      ? {
          canViewSchoolsStats: true,
          canSearchAllStudents: true,
          canViewAcademicRecords: true,
          canViewAttendance: true,
          canViewFinanceSummary: true,
          canExportReports: true,
        }
      : session.user.ministryPermissions || DEFAULT_MINISTRY_PERMISSIONS;

    setUserName(session.user.fullName);
    setMinistryTitle(session.user.ministryTitle || 'وزارة التربية والتعليم');
    setPerms(effectivePerms);
    setActiveTab(effectivePerms.canViewSchoolsStats ? 'schools' : 'students');
    loadOverview(effectivePerms.canViewSchoolsStats);
  }, [router, loadOverview]);

  useEffect(() => {
    if (activeTab === 'students' && perms.canSearchAllStudents && !studentRes) {
      searchStudents(1);
    }
  }, [activeTab, perms.canSearchAllStudents, studentRes, searchStudents]);

  function toggleLocale() {
    const next: Locale = locale === 'ar' ? 'en' : 'ar';
    setLocale(next);
    applyDocumentDirection(next);
  }

  async function openSchoolDetail(schoolId: string) {
    setError('');
    try {
      const detail = await apiFetch<NonNullable<typeof selectedSchoolDetail>>(
        `/ministry/schools/${schoolId}`,
      );
      setSelectedSchoolDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load school detail');
    }
  }

  async function openStudentDossier(studentId: string) {
    setError('');
    try {
      const dossier = await apiFetch<MinistryStudentDossier>(`/ministry/students/${studentId}`);
      setSelectedDossier(dossier);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student dossier');
    }
  }

  function handleExportStudents() {
    if (!studentRes?.items?.length) return;
    exportToCsv(
      `ministry-students-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        isAr ? 'الاسم الكامل' : 'Full Name',
        isAr ? 'الكود الأكاديمي' : 'Academic Code',
        isAr ? 'رقم القيد' : 'Enrollment No.',
        isAr ? 'المدرسة' : 'School',
        isAr ? 'الصف' : 'Grade',
        isAr ? 'الفصل' : 'Classroom',
        isAr ? 'المسار' : 'Track',
        isAr ? 'نظام الدراسة' : 'Study Mode',
        isAr ? 'الحالة' : 'Status',
        isAr ? 'المنحة' : 'Scholarship',
      ],
      studentRes.items.map((st) => [
        st.user.fullName,
        st.academicCode,
        st.enrollmentNumber || '',
        st.school.name,
        st.classroom?.grade.name || '',
        st.classroom?.name || '',
        st.genderTrack || '',
        st.studyMode || '',
        st.status,
        st.scholarshipJson?.isActive ? st.scholarshipJson.name || 'Yes' : '',
      ]),
    );
  }

  const navGroups: NavGroup[] = [
    {
      title: isAr ? 'بوابة وزارة التربية والتعليم' : 'Ministry Oversight',
      items: [
        ...(perms.canViewSchoolsStats
          ? [
              {
                id: 'schools',
                label: isAr ? 'المدارس والإحصائيات' : 'Schools & Statistics',
                icon: Building2,
                badge: overview?.schools.length,
              },
            ]
          : []),
        ...(perms.canSearchAllStudents
          ? [
              {
                id: 'students',
                label: isAr ? 'بوابة البحث عن الطلاب' : 'Global Student Portal',
                icon: Users,
                badge: studentRes?.total,
              },
            ]
          : []),
      ],
    },
  ];

  return (
    <AppShell
      brandTitle={isAr ? 'وزارة التربية والتعليم' : 'Ministry of Education'}
      brandSubtitle={ministryTitle}
      groups={navGroups}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as 'schools' | 'students')}
      userName={userName}
      locale={locale}
      onToggleLocale={toggleLocale}
      onLogout={() => {
        void logoutSession().finally(() => {
          router.push('/login');
        });
      }}
    >
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}

        {loading && activeTab === 'schools' ? (
          <LoadingState label={isAr ? 'جاري تحميل إحصائيات المدارس...' : 'Loading ministry data...'} />
        ) : activeTab === 'schools' && perms.canViewSchoolsStats && overview ? (
          <>
            <PageHeader
              title={isAr ? 'لوحة متابعة المدارس' : 'Schools Oversight Dashboard'}
              subtitle={
                isAr
                  ? 'إحصائيات القيد والانتظام والمنازلي والمنح الدراسية على مستوى جميع المدارس'
                  : 'Platform-wide enrollment, study mode, and scholarship oversight'
              }
            />

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Surface className="p-3.5 space-y-1">
                <div className="flex items-center justify-between text-[12px] text-academic-muted">
                  <span>{isAr ? 'إجمالي المدارس' : 'Total Schools'}</span>
                  <Landmark className="w-4 h-4 text-academic-primary" />
                </div>
                <p className="text-[20px] font-bold text-academic-text">
                  {overview.summary.totalSchools}
                </p>
              </Surface>
              <Surface className="p-3.5 space-y-1">
                <div className="flex items-center justify-between text-[12px] text-academic-muted">
                  <span>{isAr ? 'إجمالي الطلاب' : 'Total Students'}</span>
                  <GraduationCap className="w-4 h-4 text-academic-primary" />
                </div>
                <p className="text-[20px] font-bold text-academic-text">
                  {overview.summary.totalStudents}
                </p>
              </Surface>
              <Surface className="p-3.5 space-y-1">
                <div className="flex items-center justify-between text-[12px] text-academic-muted">
                  <span>{isAr ? 'منتظم / منازلي' : 'Regular / Homeschool'}</span>
                  <Users className="w-4 h-4 text-academic-primary" />
                </div>
                <p className="text-[20px] font-bold text-academic-text">
                  {overview.summary.regularCount} / {overview.summary.homeschoolCount}
                </p>
              </Surface>
              <Surface className="p-3.5 space-y-1">
                <div className="flex items-center justify-between text-[12px] text-academic-muted">
                  <span>{isAr ? 'طلاب المنح الدراسية' : 'Scholarship Students'}</span>
                  <Building2 className="w-4 h-4 text-academic-primary" />
                </div>
                <p className="text-[20px] font-bold text-academic-text">
                  {overview.summary.scholarshipStudentsCount}
                </p>
              </Surface>
            </div>

            <Surface className="overflow-x-auto">
              <table className="w-full text-[13px] text-start border-collapse">
                <thead>
                  <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المدرسة' : 'School'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الكود' : 'Code'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الطلاب' : 'Students'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الفصول' : 'Classrooms'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الكادر' : 'Staff/Users'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'استطلاع' : 'Inspect'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-academic-border">
                  {overview.schools.map((sc) => (
                    <tr key={sc.id} className="hover:bg-academic-bg/50">
                      <td className="py-2.5 px-3 font-semibold">{sc.name}</td>
                      <td className="py-2.5 px-3 font-mono text-[12px] text-academic-muted">{sc.code}</td>
                      <td className="py-2.5 px-3 font-mono">{sc._count.studentProfiles}</td>
                      <td className="py-2.5 px-3 font-mono">{sc._count.classrooms}</td>
                      <td className="py-2.5 px-3 font-mono">{sc._count.memberships}</td>
                      <td className="py-2.5 px-3">
                        <Badge tone={sc.isActive ? 'primary' : 'neutral'}>
                          {sc.isActive ? (isAr ? 'نشطة' : 'Active') : (isAr ? 'موقوفة' : 'Inactive')}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3">
                        <Button size="sm" variant="secondary" onClick={() => openSchoolDetail(sc.id)}>
                          {isAr ? 'عرض التفاصيل' : 'View'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Surface>
          </>
        ) : null}

        {activeTab === 'students' && perms.canSearchAllStudents && (
          <>
            <PageHeader
              title={isAr ? 'بوابة البحث الشامل عن الطلاب' : 'Global Student Search Portal'}
              subtitle={
                isAr
                  ? 'البحث عن جميع الطلاب عبر كافة المدارس بالاسم، الكود الأكاديمي، أو رقم القيد'
                  : 'Search students across all schools by name, academic code, or enrollment number'
              }
              actions={
                perms.canExportReports && studentRes?.items?.length ? (
                  <Button size="sm" variant="secondary" onClick={handleExportStudents}>
                    <Download className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
                  </Button>
                ) : undefined
              }
            />

            <Surface className="p-3 space-y-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  searchStudents(1);
                }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2"
              >
                <div className="lg:col-span-2 relative">
                  <Search className="w-3.5 h-3.5 text-academic-muted absolute top-2.5 start-2.5 pointer-events-none" />
                  <Input
                    className="ps-8"
                    placeholder={isAr ? 'الاسم، الكود الأكاديمي، أو رقم القيد...' : 'Name, code, enrollment...'}
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                  />
                </div>
                <Select value={schoolFilter} onChange={(e) => setSchoolFilter(e.target.value)}>
                  <option value="">{isAr ? 'كل المدارس' : 'All Schools'}</option>
                  {(overview?.schools || []).map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </Select>
                <Select value={studyModeFilter} onChange={(e) => setStudyModeFilter(e.target.value)}>
                  <option value="">{isAr ? 'منتظم ومنازلي' : 'All Study Modes'}</option>
                  <option value="REGULAR">{isAr ? 'منتظم' : 'Regular'}</option>
                  <option value="HOMESCHOOL">{isAr ? 'منازلي' : 'Homeschool'}</option>
                </Select>
                <Select value={genderFilter} onChange={(e) => setGenderFilter(e.target.value)}>
                  <option value="">{isAr ? 'بنين وبنات' : 'All Tracks'}</option>
                  <option value="BOYS">{isAr ? 'بنين' : 'Boys'}</option>
                  <option value="GIRLS">{isAr ? 'بنات' : 'Girls'}</option>
                </Select>
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
                  <option value="ACTIVE">{isAr ? 'نشط' : 'Active'}</option>
                  <option value="REPEATING">{isAr ? 'باقي للإعادة' : 'Repeating'}</option>
                  <option value="SUPPLEMENTARY">{isAr ? 'راسب / ملحق' : 'Supplementary'}</option>
                  <option value="ON_HOLD">{isAr ? 'متوقف / معلق' : 'On Hold'}</option>
                  <option value="TRANSFERRED">{isAr ? 'منقول' : 'Transferred'}</option>
                  <option value="WITHDRAWN">{isAr ? 'منسحب' : 'Withdrawn'}</option>
                  <option value="GRADUATED">{isAr ? 'متخرج' : 'Graduated'}</option>
                </Select>
                <div className="lg:col-span-6 flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-[12px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scholarshipOnly}
                      onChange={(e) => setScholarshipOnly(e.target.checked)}
                    />
                    <span>{isAr ? 'طلاب المنح الدراسية فقط' : 'Scholarship students only'}</span>
                  </label>
                  <Button type="submit" size="sm" disabled={searching}>
                    {searching ? (isAr ? 'جاري البحث...' : 'Searching...') : (isAr ? 'بحث' : 'Search')}
                  </Button>
                </div>
              </form>
            </Surface>

            <Surface className="overflow-x-auto">
              <table className="w-full text-[13px] text-start border-collapse">
                <thead>
                  <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الطالب' : 'Student'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'القيد / الكود' : 'Enrollment / Code'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المدرسة' : 'School'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الصف والفصل' : 'Classroom'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'النظام' : 'Mode'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'ملف الطالب' : 'Dossier'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-academic-border">
                  {!studentRes || studentRes.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-academic-muted">
                        {isAr ? 'لا توجد نتائج مطابقة لبحثك.' : 'No matching students.'}
                      </td>
                    </tr>
                  ) : (
                    studentRes.items.map((st) => (
                      <tr key={st.id} className="hover:bg-academic-bg/50">
                        <td className="py-2.5 px-3">
                          <p className="font-semibold">{st.user.fullName}</p>
                          {st.scholarshipJson?.isActive && (
                            <span className="text-[10px] text-academic-primary font-medium">
                              {isAr ? `منحة: ${st.scholarshipJson.name}` : `Scholarship: ${st.scholarshipJson.name}`}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[12px]">
                          {st.enrollmentNumber || st.academicCode}
                        </td>
                        <td className="py-2.5 px-3">{st.school.name}</td>
                        <td className="py-2.5 px-3">
                          {st.classroom ? `${st.classroom.grade.name} — ${st.classroom.name}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[12px]">
                          {st.genderTrack === 'GIRLS' ? (isAr ? 'بنات' : 'Girls') : isAr ? 'بنين' : 'Boys'} /{' '}
                          {st.studyMode === 'HOMESCHOOL' ? (isAr ? 'منازلي' : 'Homeschool') : isAr ? 'منتظم' : 'Regular'}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge tone={st.status === 'ACTIVE' ? 'primary' : 'neutral'}>
                            {st.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openStudentDossier(st.id)}
                          >
                            {isAr ? 'استطلاع' : 'Inspect'}
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              {studentRes && studentRes.total > studentRes.limit && (
                <div className="p-3 flex items-center justify-between border-t border-academic-border text-[12px]">
                  <span>
                    {isAr
                      ? `إجمالي النتائج: ${studentRes.total}`
                      : `Total: ${studentRes.total}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={studentPage <= 1}
                      onClick={() => searchStudents(studentPage - 1)}
                    >
                      {isAr ? 'السابق' : 'Prev'}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={studentPage * studentRes.limit >= studentRes.total}
                      onClick={() => searchStudents(studentPage + 1)}
                    >
                      {isAr ? 'التالي' : 'Next'}
                    </Button>
                  </div>
                </div>
              )}
            </Surface>
          </>
        )}
      </div>

      {/* School Detail Drawer */}
      <Drawer
        open={Boolean(selectedSchoolDetail)}
        onClose={() => setSelectedSchoolDetail(null)}
        title={selectedSchoolDetail?.school.name || ''}
        subtitle={selectedSchoolDetail ? `${isAr ? 'كود المدرسة:' : 'Code:'} ${selectedSchoolDetail.school.code}` : ''}
      >
        {selectedSchoolDetail && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Surface className="p-2.5">
                <p className="text-[11px] text-academic-muted">{isAr ? 'الطلاب' : 'Students'}</p>
                <p className="text-[16px] font-bold">{selectedSchoolDetail.school._count.studentProfiles}</p>
              </Surface>
              <Surface className="p-2.5">
                <p className="text-[11px] text-academic-muted">{isAr ? 'الفصول' : 'Classrooms'}</p>
                <p className="text-[16px] font-bold">{selectedSchoolDetail.school._count.classrooms}</p>
              </Surface>
              <Surface className="p-2.5">
                <p className="text-[11px] text-academic-muted">{isAr ? 'المنتسبون' : 'Members'}</p>
                <p className="text-[16px] font-bold">{selectedSchoolDetail.school._count.memberships}</p>
              </Surface>
            </div>

            {selectedSchoolDetail.financeSummary && (
              <Surface className="p-3 space-y-1 text-[12px]">
                <p className="font-semibold">{isAr ? 'الملخص المالي والتعهدات' : 'Finance Summary'}</p>
                <p>
                  {isAr ? 'إجمالي الفواتير:' : 'Invoices:'} {selectedSchoolDetail.financeSummary.totalInvoices} •{' '}
                  {isAr ? 'غير مسددة:' : 'Unpaid:'} {selectedSchoolDetail.financeSummary.unpaidInvoices} •{' '}
                  {isAr ? 'تعهدات نشطة:' : 'Active pledges:'} {selectedSchoolDetail.financeSummary.activePledges}
                </p>
              </Surface>
            )}

            <Surface className="p-3 space-y-2">
              <p className="text-[12px] font-semibold">{isAr ? 'الصفوف والفصول' : 'Grades & Classrooms'}</p>
              {selectedSchoolDetail.school.grades.map((g) => (
                <div key={g.id} className="text-[12px] border-b border-academic-border/60 pb-1.5">
                  <p className="font-medium">{g.name}</p>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {g.classrooms.map((c) => (
                      <Badge key={c.id} tone="neutral">
                        {c.name} ({c._count.students})
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </Surface>
          </div>
        )}
      </Drawer>

      {/* Student Dossier Drawer (Read-Only) */}
      <Drawer
        open={Boolean(selectedDossier)}
        onClose={() => setSelectedDossier(null)}
        title={selectedDossier?.student.user.fullName || ''}
        subtitle={
          selectedDossier
            ? `${selectedDossier.student.school.name} • ${selectedDossier.student.enrollmentNumber || selectedDossier.student.academicCode}`
            : ''
        }
      >
        {selectedDossier && (
          <div className="space-y-4">
            <Surface className="p-3 space-y-1.5 text-[12px]">
              <p className="font-semibold">{isAr ? 'بيانات القيد' : 'Enrollment Info'}</p>
              <div className="grid grid-cols-2 gap-2">
                <span>{isAr ? 'الحالة:' : 'Status:'} <strong>{selectedDossier.student.status}</strong></span>
                <span>{isAr ? 'المسار:' : 'Track:'} <strong>{selectedDossier.student.genderTrack || '—'}</strong></span>
                <span>{isAr ? 'الدراسة:' : 'Mode:'} <strong>{selectedDossier.student.studyMode || '—'}</strong></span>
                <span>{isAr ? 'نوع القيد:' : 'Type:'} <strong>{selectedDossier.student.enrollmentType || '—'}</strong></span>
              </div>
              {selectedDossier.student.scholarshipJson?.isActive && (
                <p className="text-academic-primary font-medium pt-1">
                  {isAr ? 'المنحة:' : 'Scholarship:'} {selectedDossier.student.scholarshipJson.name} (
                  {selectedDossier.student.scholarshipJson.discountPercent ?? 0}%)
                </p>
              )}
            </Surface>

            {selectedDossier.grades && (
              <Surface className="p-3 space-y-2">
                <p className="text-[12px] font-semibold">
                  {isAr ? `السجل الأكاديمي والدرجات (${selectedDossier.grades.length})` : `Grades (${selectedDossier.grades.length})`}
                </p>
                {selectedDossier.grades.length === 0 ? (
                  <p className="text-[12px] text-academic-muted">{isAr ? 'لا توجد درجات مسجلة.' : 'No grades.'}</p>
                ) : (
                  <div className="divide-y divide-academic-border text-[12px]">
                    {selectedDossier.grades.map((g) => (
                      <div key={g.id} className="py-1.5 flex items-center justify-between">
                        <span>{g.subjectName} ({g.term})</span>
                        <span className="font-mono font-semibold">{g.score} / {g.maxScore}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Surface>
            )}

            {selectedDossier.attendance && (
              <Surface className="p-3 space-y-2">
                <p className="text-[12px] font-semibold">
                  {isAr ? `سجل الحضور الأخير (${selectedDossier.attendance.length})` : `Recent Attendance (${selectedDossier.attendance.length})`}
                </p>
                <div className="divide-y divide-academic-border text-[12px]">
                  {selectedDossier.attendance.map((a) => (
                    <div key={a.id} className="py-1 flex items-center justify-between">
                      <span>{String(a.date).slice(0, 10)}</span>
                      <Badge tone="neutral">{a.status}</Badge>
                    </div>
                  ))}
                </div>
              </Surface>
            )}

            {selectedDossier.finance && (
              <Surface className="p-3 space-y-2">
                <p className="text-[12px] font-semibold">{isAr ? 'الملخص المالي والتعهدات' : 'Finance & Pledges'}</p>
                <p className="text-[12px]">
                  {isAr ? 'الفواتير:' : 'Invoices:'} {selectedDossier.finance.invoices.length} •{' '}
                  {isAr ? 'التعهدات:' : 'Pledges:'} {selectedDossier.finance.pledges.length}
                </p>
              </Surface>
            )}
          </div>
        )}
      </Drawer>
    </AppShell>
  );
}
