'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  BookOpen,
  Calendar,
  CalendarCheck,
  GraduationCap,
  Plus,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { Badge, Button, PageHeader, Surface } from '@/components/ui';

const MODULE_LABELS: Record<string, { ar: string; en: string }> = {
  GROUPS: { ar: 'المجموعات والقنوات', en: 'Channels & Groups' },
  COMMUNICATION: { ar: 'المحادثات الخاصة', en: 'Direct Chat' },
  ATTENDANCE: { ar: 'الحضور والسلوك', en: 'Attendance & Behavior' },
  HOMEWORK: { ar: 'الواجبات والدرجات', en: 'Homework & Grades' },
  TRANSPORT: { ar: 'النقل المدرسي', en: 'School Transport' },
  FINANCE: { ar: 'المالية والرسوم', en: 'Tuition & Finance' },
};

export function OverviewPanel({
  schoolId,
  schoolName,
  schoolCode,
  academicYears,
  classrooms,
  students,
  staff,
  parents,
  activeModules,
  canManageSchool = true,
  locale,
  onNavigate,
  onAddStudent,
  onSelectStudent,
}: {
  schoolId: string;
  schoolName: string;
  schoolCode: string;
  academicYears: { id: string; name: string; isCurrent: boolean }[];
  classrooms: {
    id: string;
    name: string;
    homeroomTeacherName?: string | null;
    grade: { name: string };
    academicYear: { name: string };
    _count: { students: number };
  }[];
  students: {
    id: string;
    academicCode: string;
    parentInviteCode: string;
    user: { id: string; username: string; fullName: string };
    classroom?: { id?: string; name: string; grade: { name: string } } | null;
    parentLinks?: { id: string }[];
  }[];
  staff: {
    id: string;
    user: { id: string; username: string; fullName: string };
    roles: { role: string }[];
  }[];
  parents: {
    membershipId: string;
    children: { studentProfileId: string }[];
  }[];
  activeModules: string[];
  canManageSchool?: boolean;
  locale: Locale;
  onNavigate: (tab: string) => void;
  onAddStudent: () => void;
  onSelectStudent: (studentId: string) => void;
}) {
  const isAr = locale === 'ar';
  const [financeSummary, setFinanceSummary] = useState<{
    billed: number;
    paid: number;
  } | null>(null);

  useEffect(() => {
    if (!canManageSchool || !activeModules.includes('FINANCE')) {
      setFinanceSummary(null);
      return;
    }
    apiFetch<{ amount: string; payments: { amount: string }[] }[]>('/finance/invoices', {
      schoolId,
    })
      .then((list) => {
        const billed = list.reduce((s, i) => s + Number(i.amount), 0);
        const paid = list.reduce(
          (s, i) => s + i.payments.reduce((ps, p) => ps + Number(p.amount), 0),
          0,
        );
        setFinanceSummary({ billed, paid });
      })
      .catch(() => setFinanceSummary(null));
  }, [schoolId, activeModules]);

  const currentYear = useMemo(
    () => academicYears.find((y) => y.isCurrent) || academicYears[0],
    [academicYears],
  );

  const activeYearClassrooms = useMemo(() => {
    if (!currentYear) return classrooms;
    const matched = classrooms.filter((c) => c.academicYear?.name === currentYear.name);
    return matched.length > 0 ? matched : classrooms;
  }, [classrooms, currentYear]);

  const linkedStudentIds = useMemo(() => {
    const ids = new Set<string>();
    parents.forEach((p) => p.children.forEach((c) => ids.add(c.studentProfileId)));
    students.forEach((s) => {
      if (s.parentLinks && s.parentLinks.length > 0) ids.add(s.id);
    });
    return ids;
  }, [parents, students]);

  const unassignedStudents = useMemo(
    () => students.filter((s) => !s.classroom),
    [students],
  );
  const unlinkedStudentsCount = students.length - linkedStudentIds.size;
  const roomsWithoutHomeroom = useMemo(
    () => classrooms.filter((c) => !c.homeroomTeacherName),
    [classrooms],
  );
  const teacherCount = useMemo(
    () => staff.filter((s) => s.roles.some((r) => r.role === 'TEACHER')).length,
    [staff],
  );
  const maxRoomStudents = useMemo(
    () => Math.max(1, ...classrooms.map((c) => c._count.students)),
    [classrooms],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'لوحة المتابعة العامة' : 'School Operations Overview'}
        subtitle={`${schoolName} (${schoolCode})${
          currentYear ? ` · ${isAr ? 'العام الدراسي' : 'Academic Year'} ${currentYear.name}` : ''
        }`}
      />

      {/* Quick Actions Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {canManageSchool ? (
          <>
            <Button size="sm" onClick={onAddStudent}>
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'تسجيل طالب جديد' : 'Enroll Student'}</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('timetable')}>
              <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'الجدول الدراسي' : 'Timetable'}</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('academic')}>
              <GraduationCap className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'إدارة الفصول' : 'Classrooms'}</span>
            </Button>
            {activeModules.includes('ATTENDANCE') && (
              <Button size="sm" variant="secondary" onClick={() => onNavigate('attendance')}>
                <CalendarCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'رصد الحضور' : 'Attendance'}</span>
              </Button>
            )}
            {activeModules.includes('FINANCE') && (
              <Button size="sm" variant="secondary" onClick={() => onNavigate('finance')}>
                <Wallet className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'المالية والرسوم' : 'Finance'}</span>
              </Button>
            )}
          </>
        ) : (
          <>
            {activeModules.includes('ATTENDANCE') && (
              <Button size="sm" onClick={() => onNavigate('attendance')}>
                <CalendarCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'رصد الحضور والسلوك' : 'Attendance'}</span>
              </Button>
            )}
            {activeModules.includes('HOMEWORK') && (
              <Button size="sm" variant="secondary" onClick={() => onNavigate('homework')}>
                <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'الواجبات والدرجات' : 'Homework & Grades'}</span>
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => onNavigate('timetable')}>
              <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'الجدول الدراسي' : 'Timetable'}</span>
            </Button>
          </>
        )}
      </div>

      {/* Top KPI Cards */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          canManageSchool ? 'lg:grid-cols-4' : 'lg:grid-cols-2'
        } gap-3`}
      >
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="text-start bg-academic-surface border border-academic-border rounded-[6px] p-4 hover:border-academic-primary/40 transition-colors duration-150"
        >
          <div className="flex items-center justify-between text-academic-muted">
            <span className="text-[11px] font-medium uppercase">
              {canManageSchool
                ? isAr
                  ? 'الطلاب المسجلون'
                  : 'Enrolled Students'
                : isAr
                  ? 'الطلاب في نطاقي'
                  : 'My Students'}
            </span>
            <BookOpen className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
          </div>
          <p className="text-[26px] font-semibold font-mono text-academic-text mt-1">
            {students.length}
          </p>
          <p className="text-[11px] text-academic-muted mt-1">
            {unassignedStudents.length === 0
              ? isAr
                ? 'جميع الطلاب موزعين على الفصول'
                : 'All assigned to classrooms'
              : isAr
                ? `${unassignedStudents.length} طالب بدون فصل`
                : `${unassignedStudents.length} unassigned`}
          </p>
        </button>

        {canManageSchool && (
          <button
            type="button"
            onClick={() => onNavigate('parents')}
            className="text-start bg-academic-surface border border-academic-border rounded-[6px] p-4 hover:border-academic-primary/40 transition-colors duration-150"
          >
            <div className="flex items-center justify-between text-academic-muted">
              <span className="text-[11px] font-medium uppercase">
                {isAr ? 'أولياء الأمور المفعّلون' : 'Activated Parents'}
              </span>
              <UserCheck className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
            </div>
            <p className="text-[26px] font-semibold font-mono text-academic-text mt-1">
              {parents.length}
            </p>
            <p className="text-[11px] text-academic-muted mt-1">
              {students.length > 0
                ? isAr
                  ? `تغطية الربط: ${Math.round((linkedStudentIds.size / students.length) * 100)}% من الطلاب`
                  : `${Math.round((linkedStudentIds.size / students.length) * 100)}% student coverage`
                : isAr
                  ? 'لا يوجد طلاب بعد'
                  : 'No students yet'}
            </p>
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigate(canManageSchool ? 'academic' : 'timetable')}
          className="text-start bg-academic-surface border border-academic-border rounded-[6px] p-4 hover:border-academic-primary/40 transition-colors duration-150"
        >
          <div className="flex items-center justify-between text-academic-muted">
            <span className="text-[11px] font-medium uppercase">
              {canManageSchool
                ? isAr
                  ? 'الفصول الدراسية'
                  : 'Active Classrooms'
                : isAr
                  ? 'الفصول المسندة لي'
                  : 'Assigned Classrooms'}
            </span>
            <GraduationCap className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
          </div>
          <p className="text-[26px] font-semibold font-mono text-academic-text mt-1">
            {activeYearClassrooms.length}
          </p>
          <p className="text-[11px] text-academic-muted mt-1">
            {currentYear
              ? `${isAr ? 'السنة الحالية:' : 'Year:'} ${currentYear.name}`
              : isAr
                ? 'بدون سنة محددة'
                : 'No active year'}
          </p>
        </button>

        {canManageSchool && (
          <button
            type="button"
            onClick={() => onNavigate('staff')}
            className="text-start bg-academic-surface border border-academic-border rounded-[6px] p-4 hover:border-academic-primary/40 transition-colors duration-150"
          >
            <div className="flex items-center justify-between text-academic-muted">
              <span className="text-[11px] font-medium uppercase">
                {isAr ? 'الطاقم التعليمي والإداري' : 'Faculty & Staff'}
              </span>
              <Users className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
            </div>
            <p className="text-[26px] font-semibold font-mono text-academic-text mt-1">
              {staff.length}
            </p>
            <p className="text-[11px] text-academic-muted mt-1">
              {isAr
                ? `${teacherCount} معلم · ${Math.max(0, staff.length - teacherCount)} إداري ومشرف`
                : `${teacherCount} teachers · ${Math.max(0, staff.length - teacherCount)} admin`}
            </p>
          </button>
        )}
      </div>

      {/* Main Operational 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left/Start 2 cols: Classroom Distribution + Alerts */}
        <div className="lg:col-span-2 space-y-4">
          {/* Actionable Alerts (admin / vice principal only) */}
          {canManageSchool &&
            (unassignedStudents.length > 0 ||
              unlinkedStudentsCount > 0 ||
              roomsWithoutHomeroom.length > 0) && (
            <Surface className="p-4 space-y-2.5 bg-[#F7F3EA]/50 border-academic-accent/35">
              <div className="flex items-center gap-2 text-[#846E3E]">
                <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <h3 className="text-[13px] font-semibold">
                  {isAr ? 'تنبيهات تحتاج متابعة' : 'Items Needing Attention'}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {unassignedStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('students')}
                    className="text-start p-2.5 rounded-[4px] bg-academic-surface border border-academic-border hover:border-academic-primary/40 transition-colors"
                  >
                    <p className="text-[12px] font-semibold text-academic-text">
                      {unassignedStudents.length} {isAr ? 'طالب بدون فصل' : 'Unassigned students'}
                    </p>
                    <p className="text-[11px] text-academic-primary mt-0.5">
                      {isAr ? 'توزيع على الفصول ←' : 'Assign classrooms →'}
                    </p>
                  </button>
                )}
                {unlinkedStudentsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('students')}
                    className="text-start p-2.5 rounded-[4px] bg-academic-surface border border-academic-border hover:border-academic-primary/40 transition-colors"
                  >
                    <p className="text-[12px] font-semibold text-academic-text">
                      {unlinkedStudentsCount}{' '}
                      {isAr ? 'طالب لم يرتبط ولي أمره' : 'Without linked parent'}
                    </p>
                    <p className="text-[11px] text-academic-primary mt-0.5">
                      {isAr ? 'عرض أكواد الربط ←' : 'View invite codes →'}
                    </p>
                  </button>
                )}
                {roomsWithoutHomeroom.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('academic')}
                    className="text-start p-2.5 rounded-[4px] bg-academic-surface border border-academic-border hover:border-academic-primary/40 transition-colors"
                  >
                    <p className="text-[12px] font-semibold text-academic-text">
                      {roomsWithoutHomeroom.length}{' '}
                      {isAr ? 'فصل بدون مربي فصل' : 'Rooms without homeroom'}
                    </p>
                    <p className="text-[11px] text-academic-primary mt-0.5">
                      {isAr ? 'تعيين المربي ←' : 'Assign teacher →'}
                    </p>
                  </button>
                )}
              </div>
            </Surface>
          )}

          {/* Classroom Distribution */}
          <Surface className="p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-academic-border pb-2.5">
              <div>
                <h3 className="text-[14px] font-semibold text-academic-text">
                  {isAr ? 'توزيع الفصول والطلاب' : 'Classroom Distribution'}
                </h3>
                <p className="text-[11px] text-academic-muted">
                  {isAr
                    ? 'نظرة سريعة على كثافة الفصول ومربي كل فصل'
                    : 'Student count and homeroom teacher per classroom'}
                </p>
              </div>
              {canManageSchool && (
                <button
                  type="button"
                  onClick={() => onNavigate('academic')}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-academic-primary hover:underline"
                >
                  <span>{isAr ? 'إدارة الفصول' : 'Manage'}</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>

            {classrooms.length === 0 ? (
              <p className="text-[12px] text-academic-muted py-6 text-center">
                {isAr ? 'لا توجد فصول مضافة بعد.' : 'No classrooms created yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {classrooms.map((room) => {
                  const pct = Math.round((room._count.students / maxRoomStudents) * 100);
                  return (
                    <div
                      key={room.id}
                      onClick={() => onNavigate('academic')}
                      className="p-2.5 rounded-[4px] border border-academic-border bg-academic-bg/30 hover:bg-academic-selected/25 cursor-pointer transition-colors duration-150 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-academic-text">
                            {room.grade.name} — {room.name}
                          </span>
                          <span className="text-[11px] text-academic-muted truncate">
                            {room.homeroomTeacherName
                              ? `(${room.homeroomTeacherName})`
                              : isAr
                                ? '(بدون مربي)'
                                : '(No homeroom)'}
                          </span>
                        </div>
                        <span className="font-mono font-semibold text-academic-primary shrink-0">
                          {room._count.students} {isAr ? 'طالب' : 'students'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-academic-border/60 overflow-hidden">
                        <div
                          className="h-full bg-academic-primary rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(pct, room._count.students > 0 ? 8 : 0)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Surface>
        </div>

        {/* Right/End Column: Latest Students + Finance Snapshot + Modules */}
        <div className="space-y-4">
          {financeSummary && (
            <Surface className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-academic-text">
                  {isAr ? 'ملخص التحصيل المالي' : 'Finance Snapshot'}
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('finance')}
                  className="text-[11px] text-academic-primary hover:underline"
                >
                  {isAr ? 'التفاصيل' : 'Details'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[12px]">
                <div className="p-2.5 rounded-[4px] bg-academic-bg/50 border border-academic-border">
                  <span className="text-[11px] text-academic-muted block">
                    {isAr ? 'المحصل' : 'Collected'}
                  </span>
                  <span className="font-mono font-semibold text-academic-primary text-[15px]">
                    {financeSummary.paid.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 rounded-[4px] bg-academic-bg/50 border border-academic-border">
                  <span className="text-[11px] text-academic-muted block">
                    {isAr ? 'المتبقي' : 'Outstanding'}
                  </span>
                  <span className="font-mono font-semibold text-[#846E3E] text-[15px]">
                    {Math.max(0, financeSummary.billed - financeSummary.paid).toLocaleString()}
                  </span>
                </div>
              </div>
            </Surface>
          )}

          {/* Latest Students */}
          <Surface className="p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-academic-border pb-2">
              <h3 className="text-[13px] font-semibold text-academic-text">
                {isAr ? 'أحدث الطلاب المسجلين' : 'Recent Students'}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="text-[11px] text-academic-primary hover:underline"
              >
                {isAr ? 'عرض الكل' : 'View all'}
              </button>
            </div>
            {students.length === 0 ? (
              <p className="text-[12px] text-academic-muted py-3 text-center">
                {isAr ? 'لا يوجد طلاب بعد' : 'No students yet'}
              </p>
            ) : (
              <div className="divide-y divide-academic-border">
                {students.slice(0, 5).map((st) => {
                  const isLinked = linkedStudentIds.has(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onSelectStudent(st.id)}
                      className="w-full text-start py-2 flex items-center justify-between gap-2 hover:bg-academic-bg/60 rounded-[4px] px-1 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium text-academic-text truncate">
                          {st.user.fullName}
                        </p>
                        <p className="text-[10px] font-mono text-academic-muted truncate">
                          {st.classroom
                            ? `${st.classroom.grade.name} — ${st.classroom.name}`
                            : isAr
                              ? 'بدون فصل'
                              : 'Unassigned'}
                        </p>
                      </div>
                      <Badge tone={isLinked ? 'primary' : 'neutral'}>
                        {isLinked
                          ? isAr
                            ? 'مرتبط'
                            : 'Linked'
                          : isAr
                            ? 'بانتظار الأهل'
                            : 'Pending'}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </Surface>

          {/* Active Modules */}
          <Surface className="p-4 space-y-2">
            <p className="text-[12px] font-semibold text-academic-text">
              {isAr ? 'الوحدات المفعلة في المدرسة' : 'Active School Modules'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {activeModules
                .filter((m) => canManageSchool || !['TRANSPORT', 'FINANCE'].includes(m))
                .map((m) => (
                  <Badge key={m} tone="primary">
                    {MODULE_LABELS[m] ? (isAr ? MODULE_LABELS[m].ar : MODULE_LABELS[m].en) : m}
                  </Badge>
                ))}
            </div>
          </Surface>
        </div>
      </div>
    </div>
  );
}
