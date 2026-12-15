'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Check,
  Landmark,
  Layers,
  Plus,
  Search,
  X,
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
import { AppShell, NavGroup } from '@/components/ui/AppShell';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingState,
  PageHeader,
  Surface,
} from '@/components/ui';

interface ModuleDef {
  key: string;
  nameAr: string;
  nameEn: string;
  monthlyPrice: string;
}

interface SchoolItem {
  id: string;
  name: string;
  code: string;
  slug: string;
  isActive: boolean;
  modules: { moduleKey: string; isActive: boolean }[];
  _count: { memberships: number; studentProfiles: number; classrooms: number };
}

interface MinistryUserItem {
  id: string;
  username: string;
  fullName: string;
  ministryTitle?: string | null;
  ministryPermissions: MinistryPermissions;
  isActive: boolean;
  createdAt: string;
}

export default function SuperAdminPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('ar');
  const [userName, setUserName] = useState('Super Admin');
  const [activeTab, setActiveTab] = useState('schools');

  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [modulesCatalog, setModulesCatalog] = useState<ModuleDef[]>([]);
  const [ministryUsers, setMinistryUsers] = useState<MinistryUserItem[]>([]);
  const [showCreateMinistry, setShowCreateMinistry] = useState(false);
  const [minFullName, setMinFullName] = useState('');
  const [minUsername, setMinUsername] = useState('');
  const [minPassword, setMinPassword] = useState('');
  const [minTitle, setMinTitle] = useState('وزارة التربية والتعليم');
  const [minPerms, setMinPerms] = useState<MinistryPermissions>({
    ...DEFAULT_MINISTRY_PERMISSIONS,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [selectedModules, setSelectedModules] = useState<string[]>([
    'GROUPS',
    'COMMUNICATION',
  ]);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [schoolsRes, catalogRes, ministryRes] = await Promise.all([
        apiFetch<SchoolItem[]>('/tenants/schools'),
        apiFetch<ModuleDef[]>('/tenants/modules'),
        apiFetch<MinistryUserItem[]>('/tenants/ministry-users').catch(() => [] as MinistryUserItem[]),
      ]);
      setSchools(schoolsRes);
      setModulesCatalog(catalogRes);
      setMinistryUsers(ministryRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const saved = getSavedLocale();
    setLocale(saved);
    applyDocumentDirection(saved);

    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    if (!session.user.isSuperAdmin) {
      router.replace('/dashboard');
      return;
    }
    setUserName(session.user.fullName);
    loadData();
  }, [router]);

  function toggleLocale() {
    const next: Locale = locale === 'ar' ? 'en' : 'ar';
    setLocale(next);
    applyDocumentDirection(next);
  }

  async function handleCreateSchool(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/tenants/schools', {
        method: 'POST',
        body: JSON.stringify({
          name,
          code,
          adminFullName,
          adminUsername,
          adminPassword,
          modules: selectedModules,
        }),
      });
      setShowCreate(false);
      setName('');
      setCode('');
      setAdminFullName('');
      setAdminUsername('');
      setAdminPassword('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create school');
    }
  }

  async function toggleModule(
    schoolId: string,
    moduleKey: string,
    current: boolean,
  ) {
    setError('');
    try {
      await apiFetch(`/tenants/schools/${schoolId}/modules`, {
        method: 'PATCH',
        body: JSON.stringify({ moduleKey, isActive: !current }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update module');
    }
  }

  async function handleCreateMinistry(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/tenants/ministry-users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: minFullName,
          username: minUsername,
          password: minPassword,
          ministryTitle: minTitle,
          permissions: minPerms,
        }),
      });
      setShowCreateMinistry(false);
      setMinFullName('');
      setMinUsername('');
      setMinPassword('');
      setMinTitle('وزارة التربية والتعليم');
      setMinPerms({ ...DEFAULT_MINISTRY_PERMISSIONS });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ministry account');
    }
  }

  async function toggleMinistryPermission(
    user: MinistryUserItem,
    key: keyof MinistryPermissions,
  ) {
    setError('');
    try {
      await apiFetch(`/tenants/ministry-users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          permissions: {
            ...user.ministryPermissions,
            [key]: !user.ministryPermissions[key],
          },
        }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permission');
    }
  }

  async function toggleMinistryActive(user: MinistryUserItem) {
    setError('');
    try {
      await apiFetch(`/tenants/ministry-users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  }

  const filteredSchools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return schools;
    return schools.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q),
    );
  }, [schools, query]);

  const isAr = locale === 'ar';

  const navGroups: NavGroup[] = [
    {
      title: isAr ? 'إدارة المنصة' : 'Platform',
      items: [
        {
          id: 'schools',
          label: isAr ? 'المدارس والاشتراكات' : 'Schools & Tenants',
          icon: Building2,
          badge: schools.length,
        },
        {
          id: 'catalog',
          label: isAr ? 'كتالوج الوحدات' : 'Module Catalog',
          icon: Layers,
          badge: modulesCatalog.length,
        },
        {
          id: 'ministry',
          label: isAr ? 'وزارة التربية والتعليم' : 'Ministry Accounts',
          icon: Landmark,
          badge: ministryUsers.length,
        },
      ],
    },
  ];

  return (
    <AppShell
      brandTitle={isAr ? 'منصة المدارس' : 'School SaaS'}
      brandSubtitle={isAr ? 'لوحة مالك المنصة' : 'Platform Administration'}
      userName={userName}
      groups={navGroups}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onLogout={() => {
        void logoutSession().finally(() => {
          router.push('/login');
        });
      }}
      locale={locale}
      onToggleLocale={toggleLocale}
    >
      <div className="space-y-4">
        {activeTab === 'schools' && (
          <>
            <PageHeader
              title={isAr ? 'المدارس والاشتراكات المعيارية' : 'Schools & Module Subscriptions'}
              subtitle={
                isAr
                  ? 'إدارة المدارس المشتركة وتفعيل أو تعطيل الوحدات لكل مدرسة بشكل مستقل'
                  : 'Provision tenant schools and toggle modular entitlements per institution'
              }
              actions={
                <Button onClick={() => setShowCreate(!showCreate)}>
                  <Plus className="w-4 h-4" strokeWidth={1.75} />
                  <span>{isAr ? 'إضافة مدرسة' : 'New School'}</span>
                </Button>
              }
            />

            <ErrorBanner message={error} />

            {showCreate && (
              <Surface className="p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-academic-border pb-2.5">
                  <h2 className="text-[14px] font-semibold text-academic-text">
                    {isAr ? 'إنشاء مدرسة جديدة وحساب مديرها' : 'Provision New School'}
                  </h2>
                  <button
                    onClick={() => setShowCreate(false)}
                    className="text-academic-muted hover:text-academic-text"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>

                <form onSubmit={handleCreateSchool} className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <Input
                      required
                      placeholder={isAr ? 'اسم المدرسة' : 'School name'}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                    <Input
                      required
                      placeholder={isAr ? 'كود المدرسة (FAJR)' : 'School code (FAJR)'}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                    <Input
                      required
                      placeholder={isAr ? 'اسم مدير المدرسة' : 'Admin full name'}
                      value={adminFullName}
                      onChange={(e) => setAdminFullName(e.target.value)}
                    />
                    <Input
                      required
                      placeholder={isAr ? 'اسم مستخدم المدير' : 'Admin username'}
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                    />
                    <Input
                      required
                      type="password"
                      placeholder={isAr ? 'كلمة مرور المدير (6+)' : 'Admin password (6+)'}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                    />
                  </div>

                  <div>
                    <p className="text-[12px] font-medium text-academic-muted mb-1.5">
                      {isAr ? 'الوحدات المفعلة عند الإنشاء:' : 'Initial active modules:'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {modulesCatalog.map((m) => {
                        const active = selectedModules.includes(m.key);
                        return (
                          <button
                            type="button"
                            key={m.key}
                            onClick={() =>
                              setSelectedModules((prev) =>
                                active
                                  ? prev.filter((k) => k !== m.key)
                                  : [...prev, m.key],
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border text-[12px] font-medium transition-colors duration-150 ${
                              active
                                ? 'bg-academic-selected text-academic-primary border-academic-primary/30'
                                : 'bg-academic-surface text-academic-muted border-academic-border hover:bg-academic-bg'
                            }`}
                          >
                            {active && <Check className="w-3 h-3" strokeWidth={2} />}
                            <span>{isAr ? m.nameAr : m.nameEn}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-academic-border">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setShowCreate(false)}
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </Button>
                    <Button type="submit" size="sm">
                      {isAr ? 'حفظ وإنشاء' : 'Create School'}
                    </Button>
                  </div>
                </form>
              </Surface>
            )}

            {/* Attio-style Toolbar */}
            <div className="flex items-center justify-between gap-3">
              <div className="relative max-w-xs w-full">
                <Search
                  className="w-3.5 h-3.5 text-academic-muted absolute start-3 top-2.5"
                  strokeWidth={1.75}
                />
                <Input
                  placeholder={isAr ? 'بحث بالاسم أو الكود...' : 'Filter by name or code...'}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="ps-8 h-8 text-[12px]"
                />
              </div>
              <span className="text-[12px] text-academic-muted font-mono">
                {filteredSchools.length} {isAr ? 'مدرسة' : 'schools'}
              </span>
            </div>

            {loading ? (
              <LoadingState label={isAr ? 'جاري تحميل المدارس...' : 'Loading schools...'} />
            ) : filteredSchools.length === 0 ? (
              <EmptyState
                title={isAr ? 'لا توجد مدارس مطابقة' : 'No matching schools'}
                description={isAr ? 'أضف مدرسة جديدة أو عدّل كلمات البحث.' : 'Create a school or adjust your search.'}
              />
            ) : (
              <Surface className="overflow-x-auto">
                <table className="w-full text-[13px] text-start border-collapse">
                  <thead>
                    <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                      <th className="py-2.5 px-3 text-start">{isAr ? 'المدرسة' : 'School'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الكود' : 'Code'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الإحصائيات' : 'Usage'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الوحدات المفعلة (اضغط للتبديل)' : 'Entitlements'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-academic-border">
                    {filteredSchools.map((school) => (
                      <tr
                        key={school.id}
                        className="hover:bg-academic-bg/50 transition-colors duration-150"
                      >
                        <td className="py-2.5 px-3 font-medium text-academic-text whitespace-nowrap">
                          {school.name}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[12px] text-academic-muted">
                          <Badge tone="neutral">{school.code}</Badge>
                        </td>
                        <td className="py-2.5 px-3 text-[12px] text-academic-muted whitespace-nowrap font-mono">
                          {school._count.studentProfiles} {isAr ? 'طالب' : 'stu'} ·{' '}
                          {school._count.memberships} {isAr ? 'عضو' : 'usr'} ·{' '}
                          {school._count.classrooms} {isAr ? 'فصل' : 'cls'}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            {modulesCatalog.map((mod) => {
                              const found = school.modules.find(
                                (m) => m.moduleKey === mod.key,
                              );
                              const isActive = Boolean(found?.isActive);
                              return (
                                <button
                                  key={mod.key}
                                  onClick={() =>
                                    toggleModule(school.id, mod.key, isActive)
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[11px] font-medium transition-colors duration-150 ${
                                    isActive
                                      ? 'bg-academic-selected text-academic-primary border-academic-primary/30 hover:bg-academic-selected/80'
                                      : 'bg-academic-surface text-academic-muted border-academic-border hover:bg-academic-bg'
                                  }`}
                                >
                                  {isActive && (
                                    <Check className="w-3 h-3" strokeWidth={2} />
                                  )}
                                  <span>{isAr ? mod.nameAr : mod.nameEn}</span>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Surface>
            )}
          </>
        )}

        {activeTab === 'catalog' && (
          <>
            <PageHeader
              title={isAr ? 'كتالوج الوحدات والأسعار' : 'SaaS Module Catalog'}
              subtitle={
                isAr
                  ? 'الوحدات البرمجية القابلة للتفعيل والاشتراك لكل مدرسة'
                  : 'Modular capabilities available for per-tenant activation'
              }
            />
            <Surface className="overflow-x-auto">
              <table className="w-full text-[13px] text-start border-collapse">
                <thead>
                  <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المعرّف' : 'Key'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الاسم بالعربية' : 'Arabic Name'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'السعر الشهري' : 'Monthly Price'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-academic-border">
                  {modulesCatalog.map((m) => (
                    <tr key={m.key} className="hover:bg-academic-bg/50">
                      <td className="py-2.5 px-3 font-mono text-[12px]">
                        <Badge tone="accent">{m.key}</Badge>
                      </td>
                      <td className="py-2.5 px-3 font-medium">{m.nameAr}</td>
                      <td className="py-2.5 px-3 text-academic-muted">{m.nameEn}</td>
                      <td className="py-2.5 px-3 font-mono text-academic-primary font-medium">
                        ${m.monthlyPrice}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Surface>
          </>
        )}

        {activeTab === 'ministry' && (
          <>
            <PageHeader
              title={isAr ? 'حسابات وزارة التربية والتعليم' : 'Ministry of Education Accounts'}
              subtitle={
                isAr
                  ? 'إنشاء حسابات الوزارة وتخصيص صلاحيات الاطلاع على المدارس وبوابة البحث الشامل للطلاب'
                  : 'Create Ministry accounts and customize per-account oversight permissions'
              }
              actions={
                <Button
                  size="sm"
                  onClick={() => setShowCreateMinistry((v) => !v)}
                >
                  {showCreateMinistry ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{showCreateMinistry ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'إضافة حساب وزارة' : 'Add Ministry Account')}</span>
                </Button>
              }
            />

            {showCreateMinistry && (
              <Surface className="p-4">
                <form onSubmit={handleCreateMinistry} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <Input
                      required
                      placeholder={isAr ? 'الاسم الكامل للمسؤول' : 'Full Name'}
                      value={minFullName}
                      onChange={(e) => setMinFullName(e.target.value)}
                    />
                    <Input
                      required
                      placeholder={isAr ? 'اسم المستخدم' : 'Username'}
                      value={minUsername}
                      onChange={(e) => setMinUsername(e.target.value)}
                    />
                    <Input
                      required
                      type="password"
                      minLength={6}
                      placeholder={isAr ? 'كلمة المرور' : 'Password'}
                      value={minPassword}
                      onChange={(e) => setMinPassword(e.target.value)}
                    />
                    <Input
                      placeholder={isAr ? 'المسمى الوظيفي / الجهة' : 'Title'}
                      value={minTitle}
                      onChange={(e) => setMinTitle(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 text-[12px]">
                    {(
                      [
                        ['canViewSchoolsStats', isAr ? 'إحصائيات المدارس' : 'Schools Stats'],
                        ['canSearchAllStudents', isAr ? 'البحث عن جميع الطلاب' : 'Search All Students'],
                        ['canViewAcademicRecords', isAr ? 'الدرجات والشهادات' : 'Academic Records'],
                        ['canViewAttendance', isAr ? 'الحضور والسلوك' : 'Attendance'],
                        ['canViewFinanceSummary', isAr ? 'ملخص المالية والتعهدات' : 'Finance Summary'],
                        ['canExportReports', isAr ? 'تصدير التقارير' : 'Export Reports'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={minPerms[key]}
                          onChange={(e) =>
                            setMinPerms((prev) => ({ ...prev, [key]: e.target.checked }))
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                  <Button type="submit" size="sm">
                    {isAr ? 'إنشاء حساب الوزارة' : 'Create Account'}
                  </Button>
                </form>
              </Surface>
            )}

            <Surface className="overflow-x-auto">
              <table className="w-full text-[13px] text-start border-collapse">
                <thead>
                  <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المسؤول' : 'Officer'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المسمى' : 'Title'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الصلاحيات المخصصة' : 'Permissions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-academic-border">
                  {ministryUsers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-academic-muted">
                        {isAr ? 'لا توجد حسابات لوزارة التربية والتعليم بعد.' : 'No Ministry accounts yet.'}
                      </td>
                    </tr>
                  ) : (
                    ministryUsers.map((mu) => (
                      <tr key={mu.id} className="hover:bg-academic-bg/50">
                        <td className="py-2.5 px-3">
                          <p className="font-semibold">{mu.fullName}</p>
                          <p className="text-[11px] font-mono text-academic-muted">{mu.username}</p>
                        </td>
                        <td className="py-2.5 px-3 text-academic-muted">{mu.ministryTitle || '—'}</td>
                        <td className="py-2.5 px-3">
                          <button type="button" onClick={() => toggleMinistryActive(mu)}>
                            <Badge tone={mu.isActive ? 'primary' : 'neutral'}>
                              {mu.isActive ? (isAr ? 'نشط' : 'Active') : (isAr ? 'معطل' : 'Disabled')}
                            </Badge>
                          </button>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            {(
                              [
                                ['canViewSchoolsStats', isAr ? 'إحصائيات المدارس' : 'Schools'],
                                ['canSearchAllStudents', isAr ? 'بحث الطلاب' : 'Students'],
                                ['canViewAcademicRecords', isAr ? 'الدرجات' : 'Grades'],
                                ['canViewAttendance', isAr ? 'الحضور' : 'Attendance'],
                                ['canViewFinanceSummary', isAr ? 'المالية' : 'Finance'],
                                ['canExportReports', isAr ? 'التصدير' : 'Export'],
                              ] as const
                            ).map(([key, label]) => {
                              const enabled = mu.ministryPermissions[key];
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => toggleMinistryPermission(mu, key)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[11px] font-medium ${
                                    enabled
                                      ? 'bg-academic-selected text-academic-primary border-academic-primary/30'
                                      : 'bg-academic-surface text-academic-muted border-academic-border'
                                  }`}
                                >
                                  {enabled && <Check className="w-3 h-3" strokeWidth={2} />}
                                  <span>{label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </Surface>
          </>
        )}
      </div>
    </AppShell>
  );
}
