'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpLeft,
  BookOpen,
  Bus,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  GripVertical,
  LayoutGrid,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { Badge, Button, Select, Surface } from '@/components/ui';
import { toast } from '@/components/ui/Toast';

export type DashboardWidgetId =
  | 'kpi_students'
  | 'kpi_staff'
  | 'kpi_classrooms'
  | 'kpi_parents'
  | 'attendance_today'
  | 'profile_completeness'
  | 'homework_summary'
  | 'transport_today'
  | 'alerts'
  | 'classroom_distribution'
  | 'finance_snapshot'
  | 'latest_students'
  | 'active_modules';

export type DashboardZone = 'top' | 'pulse' | 'main' | 'side';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  zone: DashboardZone;
  order: number;
  hidden: boolean;
}

export interface DashboardLayoutConfig {
  widgets: DashboardWidgetConfig[];
}

const DEFAULT_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'kpi_students', zone: 'top', order: 0, hidden: false },
  { id: 'kpi_staff', zone: 'top', order: 1, hidden: false },
  { id: 'kpi_classrooms', zone: 'top', order: 2, hidden: false },
  { id: 'kpi_parents', zone: 'top', order: 3, hidden: false },
  { id: 'attendance_today', zone: 'pulse', order: 0, hidden: false },
  { id: 'profile_completeness', zone: 'pulse', order: 1, hidden: false },
  { id: 'homework_summary', zone: 'pulse', order: 2, hidden: false },
  { id: 'transport_today', zone: 'pulse', order: 3, hidden: false },
  { id: 'alerts', zone: 'main', order: 0, hidden: false },
  { id: 'classroom_distribution', zone: 'main', order: 1, hidden: false },
  { id: 'finance_snapshot', zone: 'side', order: 0, hidden: false },
  { id: 'latest_students', zone: 'side', order: 1, hidden: false },
  { id: 'active_modules', zone: 'side', order: 2, hidden: false },
];

const WIDGET_LABELS: Record<DashboardWidgetId, { ar: string; en: string }> = {
  kpi_students: { ar: 'الطلاب المسجلون', en: 'Enrolled Students' },
  kpi_staff: { ar: 'الطاقم التعليمي والإداري', en: 'Staff & Faculty' },
  kpi_classrooms: { ar: 'الفصول الدراسية', en: 'Classrooms' },
  kpi_parents: { ar: 'أولياء الأمور المرتبطون', en: 'Linked Parents' },
  attendance_today: { ar: 'نبض الحضور اليوم', en: "Today's Attendance" },
  profile_completeness: { ar: 'اكتمال ملفات الطلاب', en: 'Profile Completeness' },
  homework_summary: { ar: 'الواجبات والتصحيح', en: 'Homework & Grading' },
  transport_today: { ar: 'حركة النقل اليوم', en: 'Transport Today' },
  alerts: { ar: 'تنبيهات تحتاج إجراء', en: 'Actionable Alerts' },
  classroom_distribution: { ar: 'توزيع الطلاب على الفصول', en: 'Classroom Distribution' },
  finance_snapshot: { ar: 'التحصيل المالي', en: 'Finance Collection' },
  latest_students: { ar: 'أحدث الطلاب المسجلين', en: 'Recent Students' },
  active_modules: { ar: 'الوحدات المفعّلة', en: 'Active Modules' },
};

const MODULE_LABELS: Record<string, { ar: string; en: string }> = {
  GROUPS: { ar: 'المجموعات والقنوات', en: 'Channels & Groups' },
  COMMUNICATION: { ar: 'المحادثات الخاصة', en: 'Direct Chat' },
  ATTENDANCE: { ar: 'الحضور والسلوك', en: 'Attendance & Behavior' },
  HOMEWORK: { ar: 'الواجبات والدرجات', en: 'Homework & Grades' },
  TRANSPORT: { ar: 'النقل المدرسي', en: 'School Transport' },
  FINANCE: { ar: 'المالية والرسوم', en: 'Tuition & Finance' },
};

export interface OverviewInsightsProp {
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

function mergeWithDefaultWidgets(
  saved?: DashboardLayoutConfig | null,
): DashboardWidgetConfig[] {
  if (!saved?.widgets || !Array.isArray(saved.widgets)) {
    return DEFAULT_WIDGETS.map((w) => ({ ...w }));
  }
  const map = new Map<DashboardWidgetId, DashboardWidgetConfig>();
  for (const w of saved.widgets) {
    if (WIDGET_LABELS[w.id]) {
      map.set(w.id, { ...w });
    }
  }
  return DEFAULT_WIDGETS.map((def) => map.get(def.id) ?? { ...def });
}

function WidgetHeader({
  title,
  icon: Icon,
  actionLabel,
  onAction,
  badge,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  actionLabel?: string;
  onAction?: () => void;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-academic-border/70 pb-2.5">
      <div className="flex items-center gap-2 min-w-0">
        <span className="grid size-7 shrink-0 place-items-center rounded-[5px] bg-academic-selected text-academic-primary">
          <Icon className="w-4 h-4" strokeWidth={1.75} />
        </span>
        <h3 className="text-[13px] font-semibold text-academic-text truncate">{title}</h3>
        {badge}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-academic-primary hover:underline shrink-0"
        >
          <span>{actionLabel}</span>
          <ArrowUpLeft className="w-3 h-3" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}

export function OverviewPanel({
  schoolId,
  schoolName,
  schoolCode,
  userName = '',
  academicYears,
  grades = [],
  classrooms,
  students,
  staff,
  parents,
  activeModules,
  insights = null,
  initialLayout = null,
  onLayoutChange,
  canManageSchool = true,
  locale,
  onNavigate,
  onAddStudent,
  onSelectStudent,
  onOpenCompleteness,
}: {
  schoolId: string;
  schoolName: string;
  schoolCode: string;
  userName?: string;
  academicYears: { id: string; name: string; isCurrent: boolean }[];
  grades?: { id: string; name: string; order: number }[];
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
  insights?: OverviewInsightsProp | null;
  initialLayout?: DashboardLayoutConfig | null;
  onLayoutChange?: (layout: DashboardLayoutConfig | null) => void;
  canManageSchool?: boolean;
  locale: Locale;
  onNavigate: (tab: string) => void;
  onAddStudent: () => void;
  onSelectStudent: (studentId: string) => void;
  onOpenCompleteness?: () => void;
}) {
  const isAr = locale === 'ar';
  const [gradeFilter, setGradeFilter] = useState('');
  const [customizing, setCustomizing] = useState(false);
  const [widgets, setWidgets] = useState<DashboardWidgetConfig[]>(() =>
    mergeWithDefaultWidgets(initialLayout),
  );
  const [draggedId, setDraggedId] = useState<DashboardWidgetId | null>(null);
  const [dropOverId, setDropOverId] = useState<string | null>(null);
  const [savingLayout, setSavingLayout] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setWidgets(mergeWithDefaultWidgets(initialLayout));
  }, [initialLayout]);

  const currentYear = useMemo(
    () => academicYears.find((y) => y.isCurrent) || academicYears[0],
    [academicYears],
  );

  const activeYearClassrooms = useMemo(() => {
    const base = currentYear
      ? classrooms.filter((c) => c.academicYear?.name === currentYear.name)
      : classrooms;
    const list = base.length > 0 ? base : classrooms;
    return gradeFilter ? list.filter((c) => c.grade.name === gradeFilter) : list;
  }, [classrooms, currentYear, gradeFilter]);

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
  const unlinkedStudentsCount = Math.max(0, students.length - linkedStudentIds.size);
  const linkedRate =
    students.length > 0
      ? Math.round((linkedStudentIds.size / students.length) * 100)
      : 0;
  const roomsWithoutHomeroom = useMemo(
    () => classrooms.filter((c) => !c.homeroomTeacherName),
    [classrooms],
  );
  const teacherCount = useMemo(
    () => staff.filter((s) => s.roles.some((r) => r.role === 'TEACHER')).length,
    [staff],
  );
  const avgPerClassroom =
    classrooms.length > 0 ? (students.length / classrooms.length).toFixed(1) : '0';
  const maxRoomStudents = useMemo(
    () => Math.max(1, ...activeYearClassrooms.map((c) => c._count.students)),
    [activeYearClassrooms],
  );

  const urgentCount =
    (unassignedStudents.length > 0 ? 1 : 0) +
    (unlinkedStudentsCount > 0 ? 1 : 0) +
    (roomsWithoutHomeroom.length > 0 ? 1 : 0) +
    ((insights?.financeSummary?.overdueCount ?? 0) > 0 ? 1 : 0);

  const hour = new Date().getHours();
  const greeting = isAr
    ? hour < 12
      ? 'صباح الخير'
      : 'مساء الخير'
    : hour < 12
      ? 'Good morning'
      : 'Good afternoon';
  const todayLabel = new Intl.DateTimeFormat(isAr ? 'ar-SA' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now ?? new Date());
  const timeDigits = now
    ? new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
        .format(now)
        .replace(/\s?(AM|PM)$/i, '')
    : '';
  const timePeriod = now
    ? now.getHours() < 12
      ? isAr
        ? 'ص'
        : 'AM'
      : isAr
        ? 'م'
        : 'PM'
    : '';

  const att = insights?.attendanceToday;
  const fin = insights?.financeSummary;
  const comp = insights?.completeness;
  const hw = insights?.homeworkSummary;
  const tr = insights?.transportToday;

  function isWidgetAvailable(id: DashboardWidgetId): boolean {
    switch (id) {
      case 'kpi_students':
      case 'kpi_classrooms':
      case 'classroom_distribution':
      case 'latest_students':
      case 'active_modules':
        return true;
      case 'kpi_staff':
      case 'kpi_parents':
      case 'alerts':
        return canManageSchool;
      case 'attendance_today':
        return Boolean(att);
      case 'profile_completeness':
        return Boolean(comp);
      case 'homework_summary':
        return Boolean(hw);
      case 'transport_today':
        return Boolean(tr);
      case 'finance_snapshot':
        return Boolean(canManageSchool && activeModules.includes('FINANCE') && fin);
    }
  }

  async function persistWidgets(nextWidgets: DashboardWidgetConfig[]) {
    setWidgets(nextWidgets);
    setSavingLayout(true);
    try {
      await apiFetch('/school-admin/dashboard-layout', {
        method: 'PUT',
        schoolId,
        body: JSON.stringify({ widgets: nextWidgets }),
      });
      onLayoutChange?.({ widgets: nextWidgets });
      toast.success(isAr ? 'تم حفظ تخطيط اللوحة' : 'Dashboard layout saved', 2200);
    } catch {
      toast.error(isAr ? 'تعذّر حفظ تخطيط اللوحة' : 'Could not save layout');
    } finally {
      setSavingLayout(false);
    }
  }

  async function handleResetLayout() {
    const defaults = DEFAULT_WIDGETS.map((w) => ({ ...w }));
    setWidgets(defaults);
    setSavingLayout(true);
    try {
      await apiFetch('/school-admin/dashboard-layout', {
        method: 'DELETE',
        schoolId,
      });
      onLayoutChange?.(null);
      toast.success(isAr ? 'تمت استعادة التخطيط الافتراضي' : 'Layout reset to default');
    } catch {
      toast.error(isAr ? 'تعذّر استعادة التخطيط' : 'Could not reset layout');
    } finally {
      setSavingLayout(false);
    }
  }

  function toggleHidden(id: DashboardWidgetId) {
    const next = widgets.map((w) =>
      w.id === id ? { ...w, hidden: !w.hidden } : w,
    );
    void persistWidgets(next);
  }

  function toggleMainSideZone(id: DashboardWidgetId) {
    const target = widgets.find((w) => w.id === id);
    if (!target || (target.zone !== 'main' && target.zone !== 'side')) return;
    const nextZone: DashboardZone = target.zone === 'main' ? 'side' : 'main';
    const maxOrder = widgets
      .filter((w) => w.zone === nextZone)
      .reduce((m, w) => Math.max(m, w.order), -1);
    const next = widgets.map((w) =>
      w.id === id ? { ...w, zone: nextZone, order: maxOrder + 1 } : w,
    );
    void persistWidgets(next);
  }

  function moveWidgetInZone(
    sourceId: DashboardWidgetId,
    targetZone: DashboardZone,
    targetId?: DashboardWidgetId,
  ) {
    if (sourceId === targetId) return;
    const src = widgets.find((w) => w.id === sourceId);
    if (!src) return;

    // Top & pulse cards can move freely across top <-> pulse; main/side can move freely across main <-> side
    if (src.zone === 'top' || src.zone === 'pulse') {
      if (targetZone !== 'top' && targetZone !== 'pulse') return;
    } else if (targetZone !== 'main' && targetZone !== 'side') {
      return;
    }

    const zoneItems = widgets
      .filter((w) => w.zone === targetZone && w.id !== sourceId)
      .sort((a, b) => a.order - b.order);

    const moved: DashboardWidgetConfig = { ...src, zone: targetZone };
    if (targetId) {
      const idx = zoneItems.findIndex((w) => w.id === targetId);
      if (idx >= 0) {
        zoneItems.splice(idx, 0, moved);
      } else {
        zoneItems.push(moved);
      }
    } else {
      zoneItems.push(moved);
    }

    const reindexed = new Map<DashboardWidgetId, DashboardWidgetConfig>();
    zoneItems.forEach((item, idx) => {
      reindexed.set(item.id, { ...item, order: idx });
    });

    const next = widgets.map((w) => reindexed.get(w.id) ?? w);
    void persistWidgets(next);
  }

  function stepWidgetOrder(id: DashboardWidgetId, direction: -1 | 1) {
    const w = widgets.find((x) => x.id === id);
    if (!w) return;
    const zoneList = widgets
      .filter((x) => x.zone === w.zone && !x.hidden && isWidgetAvailable(x.id))
      .sort((a, b) => a.order - b.order);
    const idx = zoneList.findIndex((x) => x.id === id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= zoneList.length) return;

    const reordered = [...zoneList];
    const [item] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, item);
    const orderMap = new Map(reordered.map((x, i) => [x.id, i]));
    const next = widgets.map((x) =>
      orderMap.has(x.id) ? { ...x, order: orderMap.get(x.id)! } : x,
    );
    void persistWidgets(next);
  }

  function renderWidgetShell(
    cfg: DashboardWidgetConfig,
    children: React.ReactNode,
  ) {
    const isMovableBetweenCols = cfg.zone === 'main' || cfg.zone === 'side';
    const zoneList = widgets
      .filter((w) => w.zone === cfg.zone && !w.hidden && isWidgetAvailable(w.id))
      .sort((a, b) => a.order - b.order);
    const idx = zoneList.findIndex((w) => w.id === cfg.id);
    const isDropTarget = dropOverId === cfg.id && draggedId !== cfg.id;

    return (
      <div
        key={cfg.id}
        draggable={customizing}
        onDragStart={(e) => {
          if (!customizing) return;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', cfg.id);
          setDraggedId(cfg.id);
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDropOverId(null);
        }}
        onDragOver={(e) => {
          if (!customizing || !draggedId || draggedId === cfg.id) return;
          const src = widgets.find((w) => w.id === draggedId);
          if (!src) return;
          if ((src.zone === 'pulse' || src.zone === 'top') && cfg.zone !== 'pulse' && cfg.zone !== 'top') return;
          if ((src.zone === 'main' || src.zone === 'side') && cfg.zone !== 'main' && cfg.zone !== 'side') return;
          e.preventDefault();
          setDropOverId(cfg.id);
        }}
        onDrop={(e) => {
          if (!customizing || !draggedId || draggedId === cfg.id) return;
          e.preventDefault();
          e.stopPropagation();
          moveWidgetInZone(draggedId, cfg.zone, cfg.id);
          setDraggedId(null);
          setDropOverId(null);
        }}
        className={`relative ${cfg.zone === 'pulse' || cfg.zone === 'top' ? 'h-full' : ''} rounded-[6px] transition-all ${
          customizing ? 'ring-2 ring-dashed ring-academic-primary/45 cursor-grab active:cursor-grabbing' : ''
        } ${draggedId === cfg.id ? 'opacity-50 scale-[0.99]' : ''} ${
          isDropTarget ? 'ring-2 ring-solid ring-academic-primary bg-academic-selected/20' : ''
        }`}
      >
        {customizing && (
          <div
            className="absolute -top-3 start-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-academic-surface px-2 py-0.5 border border-academic-primary/40 shadow-sm text-[11px]"
            title={WIDGET_LABELS[cfg.id][isAr ? 'ar' : 'en']}
          >
            <GripVertical className="w-3.5 h-3.5 text-academic-primary shrink-0" />
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                disabled={idx <= 0}
                onClick={() => stepWidgetOrder(cfg.id, -1)}
                className="p-0.5 rounded-full hover:bg-academic-bg disabled:opacity-30"
                title={isAr ? 'تقديم' : 'Move earlier'}
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={idx < 0 || idx >= zoneList.length - 1}
                onClick={() => stepWidgetOrder(cfg.id, 1)}
                className="p-0.5 rounded-full hover:bg-academic-bg disabled:opacity-30"
                title={isAr ? 'تأخير' : 'Move later'}
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              {isMovableBetweenCols && (
                <button
                  type="button"
                  onClick={() => toggleMainSideZone(cfg.id)}
                  className="px-1.5 py-0.5 rounded-full border border-academic-border hover:bg-academic-bg text-[10px] leading-none"
                >
                  {cfg.zone === 'main'
                    ? isAr
                      ? 'للجانبي'
                      : 'To side'
                    : isAr
                      ? 'للواسع'
                      : 'To main'}
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleHidden(cfg.id)}
                className="p-0.5 rounded-full text-red-600 hover:bg-red-50"
                title={isAr ? 'إخفاء' : 'Hide'}
              >
                <EyeOff className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
        {children}
      </div>
    );
  }

  function renderWidgetContent(id: DashboardWidgetId): React.ReactNode {
    switch (id) {
      case 'kpi_students':
        return (
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="w-full h-full text-start bg-academic-surface border border-academic-border rounded-[6px] p-4 hover:border-academic-primary/50 transition-colors duration-150 space-y-2"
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
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[26px] font-semibold font-mono text-academic-text">
                {students.length}
              </p>
              <span className="text-[11px] font-medium text-academic-primary">
                {isAr ? `${linkedRate}% مرتبط بأهل` : `${linkedRate}% linked`}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-academic-bg overflow-hidden">
              <div
                className="h-full rounded-full bg-academic-primary transition-all"
                style={{ width: `${linkedRate}%` }}
              />
            </div>
            <p className="text-[11px] text-academic-muted">
              {unassignedStudents.length === 0
                ? isAr
                  ? 'جميع الطلاب موزعين على الفصول'
                  : 'All assigned to classrooms'
                : isAr
                  ? `${unassignedStudents.length} طالب بدون فصل`
                  : `${unassignedStudents.length} unassigned`}
            </p>
          </button>
        );

      case 'kpi_staff':
        if (!canManageSchool) return null;
        return (
          <button
            type="button"
            onClick={() => onNavigate('staff')}
            className="w-full h-full text-start bg-academic-surface border border-academic-border rounded-[6px] p-4 hover:border-academic-primary/50 transition-colors duration-150 space-y-2"
          >
            <div className="flex items-center justify-between text-academic-muted">
              <span className="text-[11px] font-medium uppercase">
                {isAr ? 'الطاقم التعليمي والإداري' : 'Staff & Faculty'}
              </span>
              <Users className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[26px] font-semibold font-mono text-academic-text">
                {staff.length}
              </p>
              <span className="text-[11px] font-medium text-academic-muted">
                {isAr ? `${teacherCount} معلم` : `${teacherCount} teachers`}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-academic-bg overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{
                  width: `${staff.length > 0 ? Math.round((teacherCount / staff.length) * 100) : 0}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-academic-muted">
              {isAr ? 'الإدارة، المشرفون، والمعلمون' : 'Admins, supervisors & teachers'}
            </p>
          </button>
        );

      case 'kpi_classrooms':
        return (
          <button
            type="button"
            onClick={() => onNavigate(canManageSchool ? 'academic' : 'timetable')}
            className="w-full h-full text-start bg-academic-surface border border-academic-border rounded-[6px] p-4 hover:border-academic-primary/50 transition-colors duration-150 space-y-2"
          >
            <div className="flex items-center justify-between text-academic-muted">
              <span className="text-[11px] font-medium uppercase">
                {canManageSchool
                  ? isAr
                    ? 'الفصول الدراسية'
                    : 'Classrooms'
                  : isAr
                    ? 'الفصول في نطاقي'
                    : 'My Classrooms'}
              </span>
              <GraduationCap className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[26px] font-semibold font-mono text-academic-text">
                {classrooms.length}
              </p>
              <span className="text-[11px] font-medium text-academic-muted">
                {isAr ? `متوسط ${avgPerClassroom} طالب/فصل` : `~${avgPerClassroom} / room`}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-academic-bg overflow-hidden">
              <div
                className="h-full rounded-full bg-academic-accent transition-all"
                style={{
                  width: `${
                    classrooms.length > 0
                      ? Math.round(
                          ((classrooms.length - roomsWithoutHomeroom.length) /
                            classrooms.length) *
                            100,
                        )
                      : 0
                  }%`,
                }}
              />
            </div>
            <p className="text-[11px] text-academic-muted">
              {roomsWithoutHomeroom.length === 0
                ? isAr
                  ? 'كل الفصول لها مربي فصل'
                  : 'All rooms have homeroom teacher'
                : isAr
                  ? `${roomsWithoutHomeroom.length} فصول بدون مربي فصل`
                  : `${roomsWithoutHomeroom.length} without homeroom`}
            </p>
          </button>
        );

      case 'kpi_parents':
        if (!canManageSchool) return null;
        return (
          <button
            type="button"
            onClick={() => onNavigate('parents')}
            className="w-full h-full text-start bg-academic-surface border border-academic-border rounded-[6px] p-4 hover:border-academic-primary/50 transition-colors duration-150 space-y-2"
          >
            <div className="flex items-center justify-between text-academic-muted">
              <span className="text-[11px] font-medium uppercase">
                {isAr ? 'أولياء الأمور المرتبطون' : 'Linked Parents'}
              </span>
              <UserCheck className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[26px] font-semibold font-mono text-academic-text">
                {parents.length}
              </p>
              <span className="text-[11px] font-medium text-academic-primary">
                {linkedStudentIds.size}/{students.length}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-academic-bg overflow-hidden">
              <div
                className="h-full rounded-full bg-academic-primary transition-all"
                style={{ width: `${linkedRate}%` }}
              />
            </div>
            <p className="text-[11px] text-academic-muted">
              {unlinkedStudentsCount === 0
                ? isAr
                  ? 'جميع الطلاب مرتبطون بأولياء أمورهم'
                  : 'All students linked'
                : isAr
                  ? `${unlinkedStudentsCount} طالب بدون ولي أمر`
                  : `${unlinkedStudentsCount} unlinked students`}
            </p>
          </button>
        );

      case 'attendance_today':
        if (!att) return null;
        return (
          <Surface className="p-4 space-y-3 h-full">
            <WidgetHeader
              title={isAr ? 'نبض الحضور اليوم' : "Today's Attendance"}
              icon={CalendarCheck}
              actionLabel={isAr ? 'التحضير' : 'Open'}
              onAction={() => onNavigate('attendance')}
              badge={att.totalRecorded > 0 ? <Badge tone="primary">{att.attendanceRate}%</Badge> : undefined}
            />
            {att.totalRecorded === 0 ? (
              <p className="text-[12px] text-academic-muted py-1">
                {isAr ? 'لم يُرصد حضور اليوم بعد.' : 'No attendance recorded today yet.'}
              </p>
            ) : (
              <>
                <div className="h-2 w-full rounded-full bg-academic-bg overflow-hidden flex">
                  <div
                    className="bg-emerald-600 h-full"
                    style={{ width: `${Math.round((att.present / att.totalRecorded) * 100)}%` }}
                  />
                  <div
                    className="bg-amber-500 h-full"
                    style={{ width: `${Math.round((att.late / att.totalRecorded) * 100)}%` }}
                  />
                  <div
                    className="bg-red-500 h-full"
                    style={{ width: `${Math.round((att.absent / att.totalRecorded) * 100)}%` }}
                  />
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                  <div className="rounded bg-emerald-50 py-1 text-emerald-800">
                    <span className="block font-mono font-semibold">{att.present}</span>
                    <span>{isAr ? 'حاضر' : 'Pres.'}</span>
                  </div>
                  <div className="rounded bg-red-50 py-1 text-red-700">
                    <span className="block font-mono font-semibold">{att.absent}</span>
                    <span>{isAr ? 'غائب' : 'Abs.'}</span>
                  </div>
                  <div className="rounded bg-amber-50 py-1 text-amber-800">
                    <span className="block font-mono font-semibold">{att.late}</span>
                    <span>{isAr ? 'متأخر' : 'Late'}</span>
                  </div>
                  <div className="rounded bg-academic-bg py-1 text-academic-muted">
                    <span className="block font-mono font-semibold">{att.excused}</span>
                    <span>{isAr ? 'بعذر' : 'Exc.'}</span>
                  </div>
                </div>
              </>
            )}
          </Surface>
        );

      case 'profile_completeness':
        if (!comp) return null;
        return (
          <Surface className="p-4 space-y-3 h-full">
            <WidgetHeader
              title={isAr ? 'اكتمال ملفات الطلاب' : 'Profile Completeness'}
              icon={ClipboardCheck}
              actionLabel={isAr ? 'مراجعة' : 'Review'}
              onAction={onOpenCompleteness ?? (() => onNavigate('students'))}
              badge={<Badge tone="primary">{comp.completionRate}%</Badge>}
            />
            <div className="space-y-2">
              <div className="h-2 w-full rounded-full bg-academic-bg overflow-hidden">
                <div
                  className="h-full rounded-full bg-academic-primary transition-all"
                  style={{ width: `${comp.completionRate}%` }}
                />
              </div>
              <p className="text-[12px] text-academic-text">
                {comp.requiredFieldsCount === 0
                  ? isAr
                    ? 'لا توجد حقول مخصصة إلزامية حالياً.'
                    : 'No required custom fields configured.'
                  : comp.missingRequiredStudentsCount === 0
                    ? isAr
                      ? 'جميع الطلاب مستوفون للحقول الإلزامية.'
                      : 'All students have complete required fields.'
                    : isAr
                      ? `${comp.missingRequiredStudentsCount} من ${comp.totalStudents} طالب تنقصهم حقول إلزامية.`
                      : `${comp.missingRequiredStudentsCount} of ${comp.totalStudents} students missing required fields.`}
              </p>
            </div>
          </Surface>
        );

      case 'homework_summary':
        if (!hw) return null;
        return (
          <Surface className="p-4 space-y-3 h-full">
            <WidgetHeader
              title={isAr ? 'الواجبات والتصحيح' : 'Homework & Grading'}
              icon={FileText}
              actionLabel={isAr ? 'الواجبات' : 'Open'}
              onAction={() => onNavigate('homework')}
              badge={hw.pendingGrading > 0 ? <Badge tone="accent">{hw.pendingGrading}</Badge> : undefined}
            />
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded border border-academic-border/60 bg-academic-bg/50 p-2">
                <span className="block font-mono text-[16px] font-semibold text-academic-text">
                  {hw.activeHomeworks}
                </span>
                <span className="text-academic-muted">{isAr ? 'نشطة' : 'Active'}</span>
              </div>
              <div className="rounded border border-academic-border/60 bg-academic-bg/50 p-2">
                <span className="block font-mono text-[16px] font-semibold text-academic-text">
                  {hw.totalSubmissions}
                </span>
                <span className="text-academic-muted">{isAr ? 'تسليم' : 'Submitted'}</span>
              </div>
              <div className="rounded border border-academic-border/60 bg-academic-bg/50 p-2">
                <span className="block font-mono text-[16px] font-semibold text-amber-700">
                  {hw.pendingGrading}
                </span>
                <span className="text-academic-muted">{isAr ? 'بانتظار رصد' : 'Pending'}</span>
              </div>
            </div>
          </Surface>
        );

      case 'transport_today':
        if (!tr) return null;
        return (
          <Surface className="p-4 space-y-3 h-full">
            <WidgetHeader
              title={isAr ? 'حركة النقل اليوم' : 'Transport Today'}
              icon={Bus}
              actionLabel={isAr ? 'الباصات' : 'Open'}
              onAction={() => onNavigate('transport')}
              badge={<Badge tone="neutral">{tr.busCount}</Badge>}
            />
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded border border-academic-border/60 bg-academic-bg/50 p-2">
                <span className="block font-mono text-[16px] font-semibold text-academic-text">
                  {tr.assignedCount}
                </span>
                <span className="text-academic-muted">{isAr ? 'مشترك' : 'Riders'}</span>
              </div>
              <div className="rounded border border-emerald-200 bg-emerald-50/70 p-2 text-emerald-800">
                <span className="block font-mono text-[16px] font-semibold">
                  {tr.boardedToday}
                </span>
                <span>{isAr ? 'صعود' : 'Boarded'}</span>
              </div>
              <div className="rounded border border-academic-border/60 bg-academic-bg/50 p-2">
                <span className="block font-mono text-[16px] font-semibold text-academic-text">
                  {tr.droppedOffToday}
                </span>
                <span className="text-academic-muted">{isAr ? 'نزول' : 'Dropped'}</span>
              </div>
            </div>
          </Surface>
        );

      case 'alerts':
        if (!canManageSchool) return null;
        return (
          <Surface className="p-4 space-y-2.5 bg-[#F7F3EA]/40 border-academic-accent/35">
            <WidgetHeader
              title={isAr ? 'تنبيهات تحتاج إجراء' : 'Actionable Alerts'}
              icon={AlertTriangle}
              badge={
                urgentCount > 0 ? (
                  <Badge tone="accent">{urgentCount}</Badge>
                ) : (
                  <Badge tone="primary">{isAr ? 'ممتاز' : 'Clear'}</Badge>
                )
              }
            />
            {urgentCount === 0 ? (
              <div className="flex items-center gap-2 text-[12px] text-emerald-800 py-1">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isAr
                    ? 'كل الأمور التشغيلية والمالية منتظمة ولا توجد تنبيهات عاجلة.'
                    : 'All operational records look complete with no urgent alerts.'}
                </span>
              </div>
            ) : (
              <div className="space-y-1.5 text-[12px]">
                {unassignedStudents.length > 0 && (
                  <div className="flex items-center justify-between gap-2 bg-academic-surface px-3 py-2 rounded-[4px] border border-academic-border">
                    <span>
                      {isAr
                        ? `${unassignedStudents.length} طالب مسجل غير موزع على فصل دراسي`
                        : `${unassignedStudents.length} enrolled students unassigned`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('students')}
                      className="text-academic-primary font-medium hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      <span>{isAr ? 'توزيع' : 'Assign'}</span>
                      <ArrowUpLeft className="w-3 h-3" strokeWidth={1.75} />
                    </button>
                  </div>
                )}
                {unlinkedStudentsCount > 0 && (
                  <div className="flex items-center justify-between gap-2 bg-academic-surface px-3 py-2 rounded-[4px] border border-academic-border">
                    <span>
                      {isAr
                        ? `${unlinkedStudentsCount} طالب لم يرتبط بهم ولي أمر بعد`
                        : `${unlinkedStudentsCount} students without linked parent`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('students')}
                      className="text-academic-primary font-medium hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      <span>{isAr ? 'عرض الأكواد' : 'Codes'}</span>
                      <ArrowUpLeft className="w-3 h-3" strokeWidth={1.75} />
                    </button>
                  </div>
                )}
                {roomsWithoutHomeroom.length > 0 && (
                  <div className="flex items-center justify-between gap-2 bg-academic-surface px-3 py-2 rounded-[4px] border border-academic-border">
                    <span>
                      {isAr
                        ? `${roomsWithoutHomeroom.length} فصول بدون مربي فصل معين`
                        : `${roomsWithoutHomeroom.length} classrooms without homeroom teacher`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('academic')}
                      className="text-academic-primary font-medium hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      <span>{isAr ? 'تعيين' : 'Assign'}</span>
                      <ArrowUpLeft className="w-3 h-3" strokeWidth={1.75} />
                    </button>
                  </div>
                )}
                {fin && fin.overdueCount > 0 && (
                  <div className="flex items-center justify-between gap-2 bg-academic-surface px-3 py-2 rounded-[4px] border border-red-200">
                    <span className="text-red-700 font-medium">
                      {isAr
                        ? `${fin.overdueCount} فواتير متأخرة السداد (بمبلغ ${fin.overdueAmount.toLocaleString()} ر.س)`
                        : `${fin.overdueCount} overdue invoices (${fin.overdueAmount.toLocaleString()} SAR)`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('finance')}
                      className="text-red-700 font-medium hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      <span>{isAr ? 'متابعة' : 'Review'}</span>
                      <ArrowUpLeft className="w-3 h-3" strokeWidth={1.75} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </Surface>
        );

      case 'classroom_distribution':
        return (
          <Surface className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-academic-border/70 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-[5px] bg-academic-selected text-academic-primary">
                  <GraduationCap className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <h3 className="text-[13px] font-semibold text-academic-text">
                  {canManageSchool
                    ? isAr
                      ? 'توزيع الطلاب على الفصول'
                      : 'Classroom Distribution'
                    : isAr
                      ? 'فصولي الدراسية'
                      : 'My Classrooms'}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {grades.length > 1 && (
                  <Select
                    value={gradeFilter}
                    onChange={(e) => setGradeFilter(e.target.value)}
                    className="!h-7 !py-0 text-[11px]"
                  >
                    <option value="">{isAr ? 'كل المراحل' : 'All grades'}</option>
                    {grades.map((g) => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </Select>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate(canManageSchool ? 'academic' : 'timetable')}
                  className="text-[11px] text-academic-primary hover:underline shrink-0"
                >
                  {canManageSchool
                    ? isAr
                      ? 'إدارة الفصول'
                      : 'Manage'
                    : isAr
                      ? 'عرض الجدول'
                      : 'Timetable'}
                </button>
              </div>
            </div>
            {activeYearClassrooms.length === 0 ? (
              <p className="text-[12px] text-academic-muted py-4 text-center">
                {isAr ? 'لا توجد فصول مطابقة.' : 'No matching classrooms.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {activeYearClassrooms.slice(0, 8).map((c) => {
                  const pct = Math.round((c._count.students / maxRoomStudents) * 100);
                  return (
                    <div key={c.id} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-medium text-academic-text">
                          {c.grade.name} — {c.name}
                          {c.homeroomTeacherName ? (
                            <span className="text-[11px] text-academic-muted font-normal ms-2">
                              ({c.homeroomTeacherName})
                            </span>
                          ) : null}
                        </span>
                        <span className="font-mono text-[12px] text-academic-muted">
                          {c._count.students} {isAr ? 'طالب' : 'students'}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-academic-bg overflow-hidden">
                        <div
                          className="h-full rounded-full bg-academic-primary transition-all duration-300"
                          style={{ width: `${Math.max(pct, c._count.students > 0 ? 8 : 0)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Surface>
        );

      case 'finance_snapshot':
        if (!canManageSchool || !activeModules.includes('FINANCE') || !fin) return null;
        return (
          <Surface className="p-4 space-y-3">
            <WidgetHeader
              title={isAr ? 'التحصيل المالي' : 'Finance Collection'}
              icon={Wallet}
              actionLabel={isAr ? 'التفاصيل' : 'Details'}
              onAction={() => onNavigate('finance')}
              badge={<Badge tone="primary">{fin.collectionRate}%</Badge>}
            />
            <div className="h-2 w-full rounded-full bg-academic-bg overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${fin.collectionRate}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 text-[12px]">
              <div className="p-2 rounded bg-academic-bg/60">
                <span className="block text-[11px] text-academic-muted">
                  {isAr ? 'المحصّل' : 'Collected'}
                </span>
                <span className="font-mono font-semibold text-emerald-700">
                  {fin.paid.toLocaleString()} {isAr ? 'ر.س' : 'SAR'}
                </span>
              </div>
              <div className="p-2 rounded bg-academic-bg/60">
                <span className="block text-[11px] text-academic-muted">
                  {isAr ? 'المتبقي' : 'Remaining'}
                </span>
                <span className="font-mono font-semibold text-amber-800">
                  {fin.remaining.toLocaleString()} {isAr ? 'ر.س' : 'SAR'}
                </span>
              </div>
            </div>
            {fin.overdueCount > 0 && (
              <p className="text-[11px] text-red-700 font-medium">
                {isAr
                  ? `${fin.overdueCount} فواتير متأخرة بقيمة ${fin.overdueAmount.toLocaleString()} ر.س`
                  : `${fin.overdueCount} overdue (${fin.overdueAmount.toLocaleString()} SAR)`}
              </p>
            )}
          </Surface>
        );

      case 'latest_students':
        return (
          <Surface className="p-4 space-y-2.5">
            <WidgetHeader
              title={
                canManageSchool
                  ? isAr
                    ? 'أحدث الطلاب المسجلين'
                    : 'Recent Students'
                  : isAr
                    ? 'طلاب فصولي'
                    : 'My Students'
              }
              icon={BookOpen}
              actionLabel={isAr ? 'الكل' : 'All'}
              onAction={() => onNavigate('students')}
            />
            {students.length === 0 ? (
              <p className="text-[12px] text-academic-muted py-3 text-center">
                {isAr ? 'لا يوجد طلاب بعد.' : 'No students yet.'}
              </p>
            ) : (
              <div className="divide-y divide-academic-border/60">
                {students.slice(0, 5).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSelectStudent(st.id)}
                    className="w-full py-2 text-start flex items-center justify-between gap-2 hover:bg-academic-bg/60 px-1.5 rounded transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-academic-text truncate">
                        {st.user.fullName}
                      </p>
                      <p className="text-[11px] text-academic-muted truncate">
                        {st.classroom
                          ? `${st.classroom.grade.name} — ${st.classroom.name}`
                          : isAr
                            ? 'غير موزع'
                            : 'Unassigned'}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-academic-muted shrink-0">
                      {st.academicCode}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Surface>
        );

      case 'active_modules':
        return (
          <Surface className="p-4 space-y-2.5">
            <WidgetHeader
              title={isAr ? 'الوحدات المفعّلة' : 'Active Modules'}
              icon={CheckCircle2}
            />
            <div className="flex flex-wrap gap-1.5">
              {activeModules.map((m) => (
                <Badge key={m} tone="primary">
                  {MODULE_LABELS[m]?.[isAr ? 'ar' : 'en'] || m}
                </Badge>
              ))}
            </div>
          </Surface>
        );
    }
  }

  const topWidgets = widgets
    .filter((w) => w.zone === 'top' && !w.hidden && isWidgetAvailable(w.id))
    .sort((a, b) => a.order - b.order);
  const pulseWidgets = widgets
    .filter((w) => w.zone === 'pulse' && !w.hidden && isWidgetAvailable(w.id))
    .sort((a, b) => a.order - b.order);
  const mainWidgets = widgets
    .filter((w) => w.zone === 'main' && !w.hidden && isWidgetAvailable(w.id))
    .sort((a, b) => a.order - b.order);
  const sideWidgets = widgets
    .filter((w) => w.zone === 'side' && !w.hidden && isWidgetAvailable(w.id))
    .sort((a, b) => a.order - b.order);
  const hiddenWidgets = widgets.filter((w) => w.hidden && isWidgetAvailable(w.id));

  return (
    <div className="space-y-4 [overflow-anchor:none]">
      {/* Executive Welcome Header */}
      <Surface className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between bg-gradient-to-l from-academic-surface via-academic-surface to-academic-selected/35">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[18px] font-bold text-academic-text">
              {greeting}
              {userName ? `، ${userName}` : ''}
            </h2>
            {currentYear && (
              <Badge tone="primary">
                {isAr ? `العام ${currentYear.name}` : `AY ${currentYear.name}`}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-academic-muted">
            <span>
              {schoolName} ({schoolCode}) · {todayLabel}
            </span>
            {timeDigits && (
              <span className="inline-flex items-center gap-1.5 rounded bg-academic-bg px-2 py-0.5 font-mono text-[11px] font-medium text-academic-text border border-academic-border tabular-nums">
                <Clock className="w-3 h-3 text-academic-primary shrink-0" strokeWidth={1.75} />
                <span dir="ltr">{timeDigits}</span>
                <span className="font-sans text-[10px] text-academic-muted">{timePeriod}</span>
              </span>
            )}
          </div>
        </div>

        {/* Quick Actions + Customize Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {canManageSchool ? (
            <>
              <Button size="sm" onClick={onAddStudent}>
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'تسجيل طالب' : 'Enroll Student'}</span>
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onNavigate('timetable')}>
                <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'الجدول' : 'Timetable'}</span>
              </Button>
              {activeModules.includes('ATTENDANCE') && (
                <Button size="sm" variant="secondary" onClick={() => onNavigate('attendance')}>
                  <CalendarCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isAr ? 'الحضور' : 'Attendance'}</span>
                </Button>
              )}
              {activeModules.includes('FINANCE') && (
                <Button size="sm" variant="secondary" onClick={() => onNavigate('finance')}>
                  <Wallet className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isAr ? 'المالية' : 'Finance'}</span>
                </Button>
              )}
            </>
          ) : (
            <>
              {activeModules.includes('ATTENDANCE') && (
                <Button size="sm" onClick={() => onNavigate('attendance')}>
                  <CalendarCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isAr ? 'رصد الحضور' : 'Attendance'}</span>
                </Button>
              )}
              {activeModules.includes('HOMEWORK') && (
                <Button size="sm" variant="secondary" onClick={() => onNavigate('homework')}>
                  <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isAr ? 'الواجبات والدرجات' : 'Homework'}</span>
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => onNavigate('timetable')}>
                <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'الجدول' : 'Timetable'}</span>
              </Button>
            </>
          )}

          <Button
            size="sm"
            variant={customizing ? 'primary' : 'secondary'}
            onClick={() => setCustomizing((v) => !v)}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>
              {customizing
                ? isAr
                  ? 'إنهاء التخصيص'
                  : 'Done Customizing'
                : isAr
                  ? 'تخصيص اللوحة'
                  : 'Customize'}
            </span>
          </Button>
        </div>
      </Surface>

      {/* Customization Toolbar (Hidden Widgets + Reset) */}
      {customizing && (
        <Surface className="p-3 bg-academic-selected/35 border-academic-primary/30 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-academic-text">
              <LayoutGrid className="w-4 h-4 text-academic-primary" />
              {isAr
                ? 'اسحب أي بطاقة لإعادة ترتيبها أو نقلها بين العمودين'
                : 'Drag any widget to reorder or move between columns'}
            </span>
            {hiddenWidgets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 ms-2">
                <span className="text-academic-muted">
                  {isAr ? 'المخفية:' : 'Hidden:'}
                </span>
                {hiddenWidgets.map((hwItem) => (
                  <button
                    key={hwItem.id}
                    type="button"
                    onClick={() => toggleHidden(hwItem.id)}
                    className="inline-flex items-center gap-1 rounded border border-academic-border bg-academic-surface px-2 py-0.5 text-[11px] hover:border-academic-primary"
                  >
                    <Eye className="w-3 h-3 text-academic-primary" />
                    <span>{WIDGET_LABELS[hwItem.id][isAr ? 'ar' : 'en']}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={savingLayout}
            onClick={() => void handleResetLayout()}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isAr ? 'استعادة الافتراضي' : 'Reset Default'}</span>
          </Button>
        </Surface>
      )}

      {/* Top Zone */}
      {(topWidgets.length > 0 || customizing) && (
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            canManageSchool ? 'lg:grid-cols-4' : 'lg:grid-cols-2'
          } gap-3 ${customizing ? 'gap-y-5 pt-1' : ''} ${
            customizing && topWidgets.length === 0
              ? 'min-h-24 rounded-md border-2 border-dashed border-academic-primary/40 items-center justify-center p-4 text-[12px] text-academic-muted'
              : ''
          }`}
          onDragOver={(e) => {
            if (!customizing || !draggedId) return;
            const src = widgets.find((w) => w.id === draggedId);
            if (src && (src.zone === 'top' || src.zone === 'pulse')) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            if (!customizing || !draggedId) return;
            const src = widgets.find((w) => w.id === draggedId);
            if (src && (src.zone === 'top' || src.zone === 'pulse')) {
              e.preventDefault();
              moveWidgetInZone(draggedId, 'top');
              setDraggedId(null);
              setDropOverId(null);
            }
          }}
        >
          {topWidgets.length === 0 && customizing
            ? isAr
              ? 'اسحب بطاقة هنا (الصف الأول)'
              : 'Drop card here (Top row)'
            : topWidgets.map((cfg) => renderWidgetShell(cfg, renderWidgetContent(cfg.id)))}
        </div>
      )}

      {/* Operational Pulse Zone */}
      {(pulseWidgets.length > 0 || customizing) && (
        <div
          className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 ${
            customizing ? 'gap-y-5 pt-1' : ''
          } ${
            customizing && pulseWidgets.length === 0
              ? 'min-h-24 rounded-md border-2 border-dashed border-academic-primary/40 items-center justify-center p-4 text-[12px] text-academic-muted'
              : ''
          }`}
          onDragOver={(e) => {
            if (!customizing || !draggedId) return;
            const src = widgets.find((w) => w.id === draggedId);
            if (src && (src.zone === 'top' || src.zone === 'pulse')) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            if (!customizing || !draggedId) return;
            const src = widgets.find((w) => w.id === draggedId);
            if (src && (src.zone === 'top' || src.zone === 'pulse')) {
              e.preventDefault();
              moveWidgetInZone(draggedId, 'pulse');
              setDraggedId(null);
              setDropOverId(null);
            }
          }}
        >
          {pulseWidgets.length === 0 && customizing
            ? isAr
              ? 'اسحب بطاقة هنا (الصف الثاني)'
              : 'Drop card here (Pulse row)'
            : pulseWidgets.map((cfg) => renderWidgetShell(cfg, renderWidgetContent(cfg.id)))}
        </div>
      )}

      {/* Main 2-Column + Side 1-Column Drop Zones */}
      <div className={`grid grid-cols-1 lg:grid-cols-3 gap-4 ${customizing ? 'pt-1' : ''}`}>
        <div
          className={`lg:col-span-2 ${customizing ? 'space-y-5' : 'space-y-4'} ${
            customizing && mainWidgets.length === 0
              ? 'min-h-32 rounded-md border-2 border-dashed border-academic-primary/40 flex items-center justify-center p-4 text-[12px] text-academic-muted'
              : ''
          }`}
          onDragOver={(e) => {
            if (!customizing || !draggedId) return;
            const src = widgets.find((w) => w.id === draggedId);
            if (src && (src.zone === 'main' || src.zone === 'side')) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            if (!customizing || !draggedId) return;
            const src = widgets.find((w) => w.id === draggedId);
            if (src && (src.zone === 'main' || src.zone === 'side')) {
              e.preventDefault();
              moveWidgetInZone(draggedId, 'main');
              setDraggedId(null);
              setDropOverId(null);
            }
          }}
        >
          {mainWidgets.length === 0 && customizing
            ? isAr
              ? 'اسحب ويدجت هنا (العمود الواسع)'
              : 'Drop widget here (Main column)'
            : mainWidgets.map((cfg) => renderWidgetShell(cfg, renderWidgetContent(cfg.id)))}
        </div>

        <div
          className={`${customizing ? 'space-y-5' : 'space-y-4'} ${
            customizing && sideWidgets.length === 0
              ? 'min-h-32 rounded-md border-2 border-dashed border-academic-primary/40 flex items-center justify-center p-4 text-[12px] text-academic-muted'
              : ''
          }`}
          onDragOver={(e) => {
            if (!customizing || !draggedId) return;
            const src = widgets.find((w) => w.id === draggedId);
            if (src && (src.zone === 'main' || src.zone === 'side')) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            if (!customizing || !draggedId) return;
            const src = widgets.find((w) => w.id === draggedId);
            if (src && (src.zone === 'main' || src.zone === 'side')) {
              e.preventDefault();
              moveWidgetInZone(draggedId, 'side');
              setDraggedId(null);
              setDropOverId(null);
            }
          }}
        >
          {sideWidgets.length === 0 && customizing
            ? isAr
              ? 'اسحب ويدجت هنا (العمود الجانبي)'
              : 'Drop widget here (Side column)'
            : sideWidgets.map((cfg) => renderWidgetShell(cfg, renderWidgetContent(cfg.id)))}
        </div>
      </div>
    </div>
  );
}
