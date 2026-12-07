'use client';

import { useMemo, useState } from 'react';
import { Download, GripVertical, Plus, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/csv';
import { Locale } from '@/lib/design-tokens';
import { Badge, Button, EmptyState, Input, PageHeader, Surface } from '@/components/ui';
import { AddStaffDrawer } from './AddStaffDrawer';
import { StaffDetailDrawer, StaffMemberItem } from './StaffDetailDrawer';

const ROLE_LABELS: Record<string, { ar: string; en: string; tone: 'primary' | 'accent' | 'neutral' }> = {
  SCHOOL_ADMIN: { ar: 'مدير المدرسة', en: 'School Admin', tone: 'accent' },
  VICE_PRINCIPAL: { ar: 'وكيل', en: 'Vice Principal', tone: 'accent' },
  SUPERVISOR: { ar: 'مشرف', en: 'Supervisor', tone: 'primary' },
  TEACHER: { ar: 'معلم', en: 'Teacher', tone: 'neutral' },
};

export function StaffPanel({
  schoolId,
  staff,
  grades,
  classrooms,
  locale,
  onRefresh,
  onOpenDragAssign,
}: {
  schoolId: string;
  staff: StaffMemberItem[];
  grades: { id: string; name: string }[];
  classrooms: {
    id: string;
    name: string;
    homeroomTeacherName?: string | null;
    grade: { name: string };
  }[];
  locale: Locale;
  onRefresh: () => Promise<void>;
  onOpenDragAssign?: () => void;
}) {
  const isAr = locale === 'ar';
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const selectedMember = useMemo(
    () => staff.find((s) => s.id === selectedMemberId) || null,
    [staff, selectedMemberId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((m) => {
      if (roleFilter !== 'ALL' && !m.roles.some((r) => r.role === roleFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        m.user.fullName.toLowerCase().includes(q) ||
        m.user.username.toLowerCase().includes(q)
      );
    });
  }, [staff, search, roleFilter]);

  function handleExport() {
    exportToCsv(
      `staff-${new Date().toISOString().slice(0, 10)}.csv`,
      isAr
        ? ['الاسم الكامل', 'اسم المستخدم', 'كلمة المرور', 'الأدوار', 'الحالة']
        : ['Full Name', 'Username', 'Password', 'Roles', 'Status'],
      staff.map((m) => [
        m.user.fullName,
        m.user.username,
        m.user.initialPassword ?? '',
        m.roles
          .map((r) => (ROLE_LABELS[r.role] ? (isAr ? ROLE_LABELS[r.role].ar : ROLE_LABELS[r.role].en) : r.role))
          .join(' / '),
        (m.isActive ?? m.user.isActive ?? true)
          ? isAr
            ? 'نشط'
            : 'Active'
          : isAr
            ? 'موقوف'
            : 'Suspended',
      ]),
    );
  }

  const filterTabs = [
    { id: 'ALL', ar: 'الكل', en: 'All', count: staff.length },
    {
      id: 'SCHOOL_ADMIN',
      ar: 'المدير',
      en: 'Admin',
      count: staff.filter((s) => s.roles.some((r) => r.role === 'SCHOOL_ADMIN')).length,
    },
    {
      id: 'VICE_PRINCIPAL',
      ar: 'الوكلاء',
      en: 'Vice Principals',
      count: staff.filter((s) => s.roles.some((r) => r.role === 'VICE_PRINCIPAL')).length,
    },
    {
      id: 'SUPERVISOR',
      ar: 'المشرفون',
      en: 'Supervisors',
      count: staff.filter((s) => s.roles.some((r) => r.role === 'SUPERVISOR')).length,
    },
    {
      id: 'TEACHER',
      ar: 'المعلمون',
      en: 'Teachers',
      count: staff.filter((s) => s.roles.some((r) => r.role === 'TEACHER')).length,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'الكادر التعليمي والإداري' : 'Faculty & Staff Directory'}
        subtitle={
          isAr
            ? 'إدارة حسابات المعلمين والمشرفين والوكلاء، الصلاحيات، وكلمات المرور (اضغط على أي صف للتفاصيل)'
            : 'Manage teachers, supervisors, vice principals, permissions, and credentials'
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRoleFilter(f.id)}
              className={`px-3 py-1.5 rounded-[4px] text-[12px] font-medium border transition-colors ${
                roleFilter === f.id
                  ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                  : 'bg-academic-surface border-academic-border text-academic-muted hover:text-academic-text'
              }`}
            >
              {isAr ? f.ar : f.en} <span className="font-mono text-[11px]">({f.count})</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setShowAddDrawer(true)}>
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'إضافة موظف' : 'Add Staff'}</span>
          </Button>
          {onOpenDragAssign && (
            <Button size="sm" variant="secondary" onClick={onOpenDragAssign}>
              <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'توزيع على الفصول (سحب وإفلات)' : 'Drag & Drop Assign'}</span>
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={handleExport}
            disabled={staff.length === 0}
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'تصدير الكادر' : 'Export CSV'}</span>
          </Button>
        </div>
      </div>

      <div className="relative w-full">
        <Search
          className="w-3.5 h-3.5 text-academic-muted absolute start-3 top-2.5"
          strokeWidth={1.75}
        />
        <Input
          placeholder={isAr ? 'بحث بالاسم أو اسم المستخدم...' : 'Search by name or username...'}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="ps-8 h-8 text-[12px] w-full"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={isAr ? 'لا يوجد موظفون مطابقون' : 'No matching staff'} />
      ) : (
        <Surface className="overflow-x-auto">
          <table className="w-full text-[13px] text-start border-collapse">
            <thead>
              <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                <th className="py-2.5 px-3 text-start">{isAr ? 'الاسم' : 'Name'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'اسم المستخدم' : 'Username'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الأدوار' : 'Roles'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'مربي فصل' : 'Homeroom'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-academic-border">
              {filtered.map((m) => {
                const active = m.isActive ?? m.user.isActive ?? true;
                const homeroom = classrooms.filter(
                  (c) => c.homeroomTeacherName === m.user.fullName,
                );
                return (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedMemberId(m.id)}
                    className="hover:bg-academic-bg/70 cursor-pointer transition-colors duration-150"
                  >
                    <td className="py-2.5 px-3 font-medium text-academic-text">
                      {m.user.fullName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[12px] text-academic-muted">
                      {m.user.username}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1">
                        {m.customRoles && m.customRoles.length > 0
                          ? m.customRoles.map((cr) => (
                              <span
                                key={cr.customRole.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-academic-border bg-white text-academic-text"
                              >
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: cr.customRole.color }}
                                />
                                {isAr ? cr.customRole.nameAr : cr.customRole.nameEn}
                              </span>
                            ))
                          : m.roles.map((r) => {
                              const meta = ROLE_LABELS[r.role];
                              return (
                                <Badge key={r.role} tone={meta?.tone || 'neutral'}>
                                  {meta ? (isAr ? meta.ar : meta.en) : r.role}
                                </Badge>
                              );
                            })}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[12px] text-academic-muted">
                      {homeroom.length > 0
                        ? homeroom.map((c) => c.name).join('، ')
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone={active ? 'primary' : 'danger'}>
                        {active ? (isAr ? 'نشط' : 'Active') : isAr ? 'موقوف' : 'Suspended'}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Surface>
      )}

      <AddStaffDrawer
        open={showAddDrawer}
        schoolId={schoolId}
        grades={grades}
        classrooms={classrooms}
        locale={locale}
        onClose={() => setShowAddDrawer(false)}
        onCreated={onRefresh}
      />

      <StaffDetailDrawer
        member={selectedMember}
        schoolId={schoolId}
        classrooms={classrooms}
        locale={locale}
        onClose={() => setSelectedMemberId(null)}
        onUpdated={onRefresh}
      />
    </div>
  );
}
