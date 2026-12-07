'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, GraduationCap, GripVertical, Pencil, Plus, Trash2, UserCheck, Users } from 'lucide-react';
import { DEFAULT_STUDENT_POLICY_CONFIG, SchoolStudentPolicyConfig } from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { toast } from '@/components/ui/Toast';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  Select,
  Surface,
} from '@/components/ui';
import {
  AssignmentBoardMode,
  ClassroomAssignmentBoard,
} from './ClassroomAssignmentBoard';
import {
  ClassroomDetailDrawer,
  ClassroomItem,
  ClassroomStudentSummary,
} from './ClassroomDetailDrawer';

export function AcademicStructurePanel({
  schoolId,
  academicYears,
  grades,
  classrooms,
  staff = [],
  students = [],
  activeModules = [],
  studentPolicy = DEFAULT_STUDENT_POLICY_CONFIG,
  initialViewMode = 'structure',
  initialBoardMode = 'students',
  locale,
  onRefresh,
  onSelectStudent,
  onOpenTimetable,
}: {
  schoolId: string;
  academicYears: { id: string; name: string; isCurrent: boolean }[];
  grades: { id: string; name: string; order: number }[];
  classrooms: ClassroomItem[];
  staff?: { id: string; user: { id: string; username: string; fullName: string; isActive?: boolean }; roles: { role: string }[]; supervisorScopes?: { id: string; allClassrooms: boolean; grade?: { name: string } | null; classroom?: { name: string } | null }[] }[];
  students?: ClassroomStudentSummary[];
  activeModules?: string[];
  studentPolicy?: SchoolStudentPolicyConfig;
  initialViewMode?: 'structure' | 'drag-assign';
  initialBoardMode?: AssignmentBoardMode;
  locale: Locale;
  onRefresh: () => Promise<void>;
  onSelectStudent?: (studentId: string) => void;
  onOpenTimetable?: () => void;
}) {
  const isAr = locale === 'ar';
  const [viewMode, setViewMode] = useState<'structure' | 'drag-assign'>(initialViewMode);
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>('ALL');

  useEffect(() => {
    setViewMode(initialViewMode);
  }, [initialViewMode]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [detailRoomId, setDetailRoomId] = useState<string | null>(null);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<ClassroomItem | null>(null);

  const [showGradeModal, setShowGradeModal] = useState(false);
  const [gradeName, setGradeName] = useState('');
  const [showYearModal, setShowYearModal] = useState(false);
  const [newYearName, setNewYearName] = useState('');
  const [newYearIsCurrent, setNewYearIsCurrent] = useState(true);

  // Year-End Rollover Wizard
  const [showRolloverModal, setShowRolloverModal] = useState(false);
  const [rolloverSourceYearId, setRolloverSourceYearId] = useState('');
  const [rolloverNewYearName, setRolloverNewYearName] = useState('');
  const [rolloverCopyRooms, setRolloverCopyRooms] = useState(true);
  const [rolloverPromote, setRolloverPromote] = useState(true);
  const [rolloverDecisions, setRolloverDecisions] = useState<
    Record<string, 'PROMOTED' | 'REPEATING' | 'SUPPLEMENTARY' | 'ON_HOLD' | 'WITHDRAWN'>
  >({});
  const [repeatSearch, setRepeatSearch] = useState('');
  const [repeatClassFilter, setRepeatClassFilter] = useState('');

  const [classroomModal, setClassroomModal] = useState<{
    mode: 'create' | 'edit';
    classroomId?: string;
    name: string;
    gradeId: string;
    academicYearId: string;
    homeroomTeacherName: string;
    capacity: string;
  } | null>(null);

  const teacherOptions = useMemo(
    () =>
      staff.filter((s) =>
        s.roles.some((r) => r.role === 'TEACHER' || r.role === 'SUPERVISOR'),
      ),
    [staff],
  );

  const filteredClassrooms = useMemo(() => {
    if (selectedYearFilter === 'ALL') return classrooms;
    return classrooms.filter((c) => c.academicYear.name === selectedYearFilter);
  }, [classrooms, selectedYearFilter]);

  const detailRoom = useMemo(
    () => classrooms.find((c) => c.id === detailRoomId) || null,
    [classrooms, detailRoomId],
  );

  function openCreateClassroom(defaultGradeId?: string) {
    const currentYear = academicYears.find((y) => y.isCurrent) || academicYears[0];
    setClassroomModal({
      mode: 'create',
      name: '',
      gradeId: defaultGradeId || grades[0]?.id || '',
      academicYearId: currentYear?.id || '',
      homeroomTeacherName: '',
      capacity: String(studentPolicy.defaultClassroomCapacity || 30),
    });
  }

  async function handleSaveGrade(e: React.FormEvent) {
    e.preventDefault();
    if (!gradeName.trim()) return;
    setError('');
    setBusy(true);
    try {
      await apiFetch('/school-admin/grades', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ name: gradeName }),
      });
      setGradeName('');
      setShowGradeModal(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create grade');
    } finally {
      setBusy(false);
    }
  }

  function openCreateYearModal() {
    setNewYearName('');
    setNewYearIsCurrent(academicYears.length === 0);
    setShowYearModal(true);
  }

  async function handleCreateAcademicYear(e: React.FormEvent) {
    e.preventDefault();
    if (!newYearName.trim()) return;
    setError('');
    setBusy(true);
    try {
      await apiFetch('/school-admin/academic-years', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          name: newYearName.trim(),
          isCurrent: newYearIsCurrent,
        }),
      });
      toast.success(
        isAr ? 'تم إنشاء السنة الدراسية بنجاح' : 'Academic year created',
      );
      setShowYearModal(false);
      setNewYearName('');
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create academic year';
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleActivateAcademicYear(yearId: string, yearName: string) {
    setError('');
    setBusy(true);
    try {
      await apiFetch(`/school-admin/academic-years/${yearId}/activate`, {
        method: 'POST',
        schoolId,
      });
      toast.success(
        isAr
          ? `تم تعيين "${yearName}" كسنة دراسية حالية`
          : `Set "${yearName}" as current academic year`,
      );
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to activate academic year';
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function loadRolloverPreview(sourceYearId: string) {
    if (!sourceYearId || !studentPolicy.autoRolloverByGrades) return;
    try {
      const preview = await apiFetch<{
        students: Array<{
          studentProfileId: string;
          suggestedDecision: 'PROMOTED' | 'REPEATING' | 'SUPPLEMENTARY';
        }>;
      }>(`/school-admin/academic-years/${sourceYearId}/rollover-preview`, {
        schoolId,
      });
      const autoDecisions: Record<
        string,
        'PROMOTED' | 'REPEATING' | 'SUPPLEMENTARY' | 'ON_HOLD' | 'WITHDRAWN'
      > = {};
      for (const st of preview.students) {
        if (st.suggestedDecision !== 'PROMOTED') {
          autoDecisions[st.studentProfileId] = st.suggestedDecision;
        }
      }
      setRolloverDecisions(autoDecisions);
    } catch {
      // Non-blocking fallback to manual selection
    }
  }

  function openRolloverWizard() {
    const current = academicYears.find((y) => y.isCurrent) || academicYears[0];
    const sourceId = current?.id || '';
    setRolloverSourceYearId(sourceId);
    setRolloverNewYearName('');
    setRolloverCopyRooms(true);
    setRolloverPromote(true);
    setRolloverDecisions({});
    setRepeatSearch('');
    setRepeatClassFilter('');
    setShowRolloverModal(true);
    if (sourceId) {
      loadRolloverPreview(sourceId);
    }
  }

  async function handleRollover(e: React.FormEvent) {
    e.preventDefault();
    if (!rolloverSourceYearId || !rolloverNewYearName.trim()) return;
    setError('');
    setBusy(true);
    const repeatStudentIds = Object.entries(rolloverDecisions)
      .filter(([, v]) => v === 'REPEATING')
      .map(([id]) => id);
    const supplementaryStudentIds = Object.entries(rolloverDecisions)
      .filter(([, v]) => v === 'SUPPLEMENTARY')
      .map(([id]) => id);
    const holdStudentIds = Object.entries(rolloverDecisions)
      .filter(([, v]) => v === 'ON_HOLD')
      .map(([id]) => id);
    const withdrawnStudentIds = Object.entries(rolloverDecisions)
      .filter(([, v]) => v === 'WITHDRAWN')
      .map(([id]) => id);
    try {
      const res = await apiFetch<{
        classroomsCreated: number;
        promotedCount: number;
        repeatedCount: number;
        supplementaryCount?: number;
        holdCount?: number;
        withdrawnCount?: number;
        graduatedCount: number;
      }>('/school-admin/academic-years/rollover', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          sourceYearId: rolloverSourceYearId,
          newYearName: rolloverNewYearName.trim(),
          copyClassrooms: rolloverCopyRooms,
          promoteStudents: rolloverPromote,
          repeatStudentIds,
          supplementaryStudentIds,
          holdStudentIds,
          withdrawnStudentIds,
        }),
      });
      toast.success(
        isAr
          ? `تم الترحيل للسنة الجديدة — ترقية: ${res.promotedCount} | تخرج: ${res.graduatedCount} | إعادة: ${res.repeatedCount} | ملحق: ${res.supplementaryCount ?? 0} | معلق: ${res.holdCount ?? 0} | منسحب: ${res.withdrawnCount ?? 0}`
          : `Rollover complete — Promoted: ${res.promotedCount}, Graduated: ${res.graduatedCount}, Repeated: ${res.repeatedCount}, Supplementary: ${res.supplementaryCount ?? 0}, On Hold: ${res.holdCount ?? 0}, Withdrawn: ${res.withdrawnCount ?? 0}`,
      );
      setShowRolloverModal(false);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to rollover academic year';
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveClassroom(e: React.FormEvent) {
    e.preventDefault();
    if (!classroomModal || !classroomModal.name.trim()) return;
    setError('');
    setBusy(true);
    try {
      const matchedTeacher = teacherOptions.find(
        (t) => t.user.fullName === classroomModal.homeroomTeacherName.trim(),
      );
      if (classroomModal.mode === 'create') {
        await apiFetch('/school-admin/classrooms', {
          method: 'POST',
          schoolId,
          body: JSON.stringify({
            name: classroomModal.name,
            gradeId: classroomModal.gradeId,
            academicYearId: classroomModal.academicYearId,
            capacity: classroomModal.capacity ? Number(classroomModal.capacity) : null,
            homeroomTeacherId: matchedTeacher?.user.id || undefined,
            homeroomTeacherName: classroomModal.homeroomTeacherName.trim() || undefined,
          }),
        });
      } else if (classroomModal.classroomId) {
        await apiFetch(`/school-admin/classrooms/${classroomModal.classroomId}`, {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({
            name: classroomModal.name,
            gradeId: classroomModal.gradeId,
            capacity: classroomModal.capacity ? Number(classroomModal.capacity) : null,
            homeroomTeacherId: matchedTeacher?.user.id || null,
            homeroomTeacherName: classroomModal.homeroomTeacherName.trim() || null,
          }),
        });
      }
      setClassroomModal(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save classroom');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'الهيكل الدراسي والفصول' : 'Academic Structure & Classrooms'}
        subtitle={
          isAr
            ? 'إدارة السنوات الدراسية، الصفوف، الفصول وتوزيع الطلاب والمعلمين بالسحب والإفلات'
            : 'Organize academic years, grade levels, classrooms, and drag-and-drop assignments'
        }
        actions={
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'structure' ? 'primary' : 'secondary'}
              onClick={() => setViewMode('structure')}
            >
              <GraduationCap className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'السنوات والفصول' : 'Structure'}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'drag-assign' ? 'primary' : 'secondary'}
              onClick={() => setViewMode('drag-assign')}
            >
              <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'توزيع بالسحب والإفلات' : 'Drag & Drop Assign'}</span>
            </Button>
          </div>
        }
      />

      {viewMode === 'drag-assign' ? (
        <ClassroomAssignmentBoard
          schoolId={schoolId}
          academicYears={academicYears}
          grades={grades}
          classrooms={classrooms}
          students={students}
          staff={staff}
          studentPolicy={studentPolicy}
          initialMode={initialBoardMode}
          locale={locale}
          onRefresh={onRefresh}
        />
      ) : (
        <>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedYearFilter('ALL')}
            className={`px-3 py-1.5 rounded-[4px] text-[12px] font-medium border transition-colors duration-150 ${
              selectedYearFilter === 'ALL'
                ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                : 'bg-academic-surface border-academic-border text-academic-muted hover:text-academic-text'
            }`}
          >
            {isAr ? 'كل السنوات' : 'All Years'}
          </button>
          {academicYears.map((y) => (
            <div key={y.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedYearFilter(y.name)}
                className={`px-3 py-1.5 rounded-[4px] text-[12px] font-mono border transition-colors duration-150 inline-flex items-center gap-1.5 ${
                  selectedYearFilter === y.name
                    ? 'bg-academic-selected border-academic-primary/40 text-academic-primary font-semibold'
                    : 'bg-academic-surface border-academic-border text-academic-muted hover:text-academic-text'
                }`}
              >
                <span>{y.name}</span>
                {y.isCurrent && (
                  <span className="text-[10px] font-sans px-1.5 py-0.2 rounded bg-academic-primary/15 text-academic-primary">
                    {isAr ? 'الحالية' : 'Current'}
                  </span>
                )}
              </button>
              {!y.isCurrent && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleActivateAcademicYear(y.id, y.name)}
                  className="px-2 py-1.5 rounded-[4px] text-[11px] border border-academic-border bg-academic-surface text-academic-muted hover:text-academic-primary hover:border-academic-primary/40 transition-colors"
                  title={isAr ? 'تعيين كسنة حالية' : 'Set as current year'}
                >
                  {isAr ? 'تفعيل' : 'Set Current'}
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={openCreateYearModal}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'إضافة سنة دراسية' : 'Add Year'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => openCreateClassroom()}
            disabled={grades.length === 0 || academicYears.length === 0}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'إضافة فصل' : 'Add Classroom'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setShowGradeModal(true)}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'إضافة صف' : 'Add Grade'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={openRolloverWizard}
            disabled={academicYears.length === 0}
          >
            <ArrowUpRight className="w-3.5 h-3.5 text-academic-primary" strokeWidth={1.75} />
            <span>{isAr ? 'ترحيل لسنة جديدة' : 'Year Rollover'}</span>
          </Button>
        </div>
      </div>

      <ErrorBanner message={error} />

      {grades.length === 0 ? (
        <EmptyState
          title={isAr ? 'ابدأ بإضافة الصفوف الدراسية' : 'Start by adding grade levels'}
          description={
            isAr
              ? 'أضف السنة الدراسية والصفوف (مثل الصف الأول الابتدائي) ثم أنشئ الفصول وعيّن مربي الفصل.'
              : 'Add an academic year and grade levels to begin organizing classrooms.'
          }
        />
      ) : (
        <div className="space-y-4">
          {grades.map((grade) => {
            const gradeRooms = filteredClassrooms.filter((c) => c.grade.name === grade.name);
            const totalStudents = gradeRooms.reduce((acc, r) => acc + r._count.students, 0);

            return (
              <Surface key={grade.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-academic-border">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-[4px] bg-academic-selected text-academic-primary flex items-center justify-center">
                      <GraduationCap className="w-4 h-4" strokeWidth={1.75} />
                    </div>
                    <div>
                      <h3 className="text-[14px] font-semibold text-academic-text">{grade.name}</h3>
                      <p className="text-[11px] text-academic-muted">
                        {isAr
                          ? `${gradeRooms.length} فصول · ${totalStudents} طالب`
                          : `${gradeRooms.length} classrooms · ${totalStudents} students`}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => openCreateClassroom(grade.id)}
                    disabled={academicYears.length === 0}
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isAr ? 'فصل جديد' : 'New Room'}</span>
                  </Button>
                </div>

                {gradeRooms.length === 0 ? (
                  <p className="text-[12px] text-academic-muted py-3 text-center">
                    {isAr ? 'لا توجد فصول مضافة في هذا الصف بعد.' : 'No classrooms in this grade yet.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {gradeRooms.map((room) => (
                      <div
                        key={room.id}
                        onClick={() => setDetailRoomId(room.id)}
                        className="group p-3.5 rounded-[4px] border border-academic-border bg-academic-bg/30 hover:bg-academic-selected/25 hover:border-academic-primary/40 cursor-pointer transition-colors duration-150 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-[15px] font-semibold text-academic-text">
                                {room.name}
                              </span>
                              <Badge tone="neutral">{room.academicYear.name}</Badge>
                            </div>
                            <div className="flex items-center gap-1.5 mt-2 text-[12px]">
                              <UserCheck
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  room.homeroomTeacherName
                                    ? 'text-academic-primary'
                                    : 'text-academic-muted'
                                }`}
                                strokeWidth={1.75}
                              />
                              <span
                                className={
                                  room.homeroomTeacherName
                                    ? 'text-academic-text font-medium'
                                    : 'text-academic-muted'
                                }
                              >
                                {room.homeroomTeacherName
                                  ? `${isAr ? 'مربي الفصل:' : 'Homeroom:'} ${room.homeroomTeacherName}`
                                  : isAr
                                    ? 'لم يُعيّن مربي فصل'
                                    : 'No homeroom teacher'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setClassroomModal({
                                  mode: 'edit',
                                  classroomId: room.id,
                                  name: room.name,
                                  gradeId: grade.id,
                                  academicYearId: '',
                                  homeroomTeacherName: room.homeroomTeacherName || '',
                                  capacity: String(room.capacity ?? studentPolicy.defaultClassroomCapacity ?? 30),
                                });
                              }}
                              className="p-1 rounded-[4px] border border-academic-border bg-academic-surface text-academic-muted hover:text-academic-primary"
                              title={isAr ? 'تعديل / تعيين مربي الفصل' : 'Edit'}
                            >
                              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteRoom(room);
                              }}
                              className="p-1 rounded-[4px] border border-academic-border bg-academic-surface text-academic-muted hover:text-red-700"
                              title={isAr ? 'حذف الفصل' : 'Delete'}
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-academic-border flex items-center justify-between text-[11px] text-academic-muted">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>
                              {room._count.students} / {room.capacity ?? studentPolicy.defaultClassroomCapacity}{' '}
                              {isAr ? 'طالب' : 'students'}
                            </span>
                          </span>
                          <span className="text-academic-primary font-medium">
                            {isAr ? 'عرض التفاصيل' : 'View details'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Surface>
            );
          })}
        </div>
      )}

      <ClassroomDetailDrawer
        room={detailRoom}
        schoolId={schoolId}
        students={students}
        teacherOptions={teacherOptions}
        activeModules={activeModules}
        locale={locale}
        onClose={() => setDetailRoomId(null)}
        onRefresh={onRefresh}
        onSelectStudent={onSelectStudent}
        onOpenTimetable={onOpenTimetable}
        onError={setError}
      />

      <Modal
        open={showGradeModal}
        title={isAr ? 'إضافة صف دراسي' : 'Add Grade Level'}
        onClose={() => setShowGradeModal(false)}
      >
        <form onSubmit={handleSaveGrade} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'اسم الصف' : 'Grade Name'}
            </label>
            <Input
              required
              placeholder={isAr ? 'مثال: الصف الثالث الابتدائي' : 'e.g. Grade 3'}
              value={gradeName}
              onChange={(e) => setGradeName(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={busy} className="w-full">
            {isAr ? 'حفظ الصف' : 'Save Grade'}
          </Button>
        </form>
      </Modal>

      <Modal
        open={Boolean(classroomModal)}
        title={
          classroomModal?.mode === 'create'
            ? isAr
              ? 'إضافة فصل دراسي'
              : 'Add Classroom'
            : isAr
              ? 'تعديل الفصل ومربي الفصل'
              : 'Edit Classroom & Homeroom'
        }
        onClose={() => setClassroomModal(null)}
      >
        {classroomModal && (
          <form onSubmit={handleSaveClassroom} className="space-y-3">
            {classroomModal.mode === 'create' && (
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'السنة الدراسية' : 'Academic Year'}
                </label>
                <Select
                  value={classroomModal.academicYearId}
                  onChange={(e) =>
                    setClassroomModal({ ...classroomModal, academicYearId: e.target.value })
                  }
                >
                  {academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الصف الدراسي' : 'Grade'}
              </label>
              <Select
                value={classroomModal.gradeId}
                onChange={(e) =>
                  setClassroomModal({ ...classroomModal, gradeId: e.target.value })
                }
              >
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'اسم الفصل / الشعبة' : 'Classroom Name'}
              </label>
              <Input
                required
                placeholder={isAr ? 'مثال: 1-ج' : 'e.g. 1-C'}
                value={classroomModal.name}
                onChange={(e) =>
                  setClassroomModal({ ...classroomModal, name: e.target.value })
                }
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'السعة القصوى للشعبة (عدد الطلاب)' : 'Section Max Capacity'}
              </label>
              <Input
                type="number"
                min="1"
                placeholder={String(studentPolicy.defaultClassroomCapacity || 30)}
                value={classroomModal.capacity}
                onChange={(e) =>
                  setClassroomModal({ ...classroomModal, capacity: e.target.value })
                }
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'مربي / مشرف الفصل (اختياري)' : 'Homeroom Teacher / Supervisor'}
              </label>
              <Select
                value={classroomModal.homeroomTeacherName}
                onChange={(e) =>
                  setClassroomModal({
                    ...classroomModal,
                    homeroomTeacherName: e.target.value,
                  })
                }
              >
                <option value="">{isAr ? 'بدون مربي فصل' : 'No homeroom teacher'}</option>
                {classroomModal.homeroomTeacherName &&
                  !teacherOptions.some(
                    (t) => t.user.fullName === classroomModal.homeroomTeacherName,
                  ) && (
                    <option value={classroomModal.homeroomTeacherName}>
                      {classroomModal.homeroomTeacherName}
                    </option>
                  )}
                {teacherOptions.map((t) => (
                  <option key={t.id} value={t.user.fullName}>
                    {t.user.fullName}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" size="sm" disabled={busy} className="w-full">
              {busy
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                  ? 'حفظ الفصل'
                  : 'Save Classroom'}
            </Button>
          </form>
        )}
      </Modal>

      <Modal
        open={showYearModal}
        title={isAr ? 'إضافة سنة دراسية جديدة' : 'New Academic Year'}
        onClose={() => setShowYearModal(false)}
      >
        <form onSubmit={handleCreateAcademicYear} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'اسم السنة الدراسية' : 'Academic Year Name'}
            </label>
            <Input
              required
              placeholder={isAr ? 'مثال: 2026-2027' : 'e.g. 2026-2027'}
              value={newYearName}
              onChange={(e) => setNewYearName(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-[12px] cursor-pointer">
            <input
              type="checkbox"
              checked={newYearIsCurrent}
              onChange={(e) => setNewYearIsCurrent(e.target.checked)}
            />
            <span>{isAr ? 'تعيين كسنة دراسية حالية' : 'Set as current academic year'}</span>
          </label>
          <Button type="submit" size="sm" disabled={busy} className="w-full">
            {busy
              ? isAr
                ? 'جاري الإنشاء...'
                : 'Creating...'
              : isAr
                ? 'إنشاء السنة الدراسية'
                : 'Create Academic Year'}
          </Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDeleteRoom)}
        title={isAr ? 'حذف الفصل الدراسي' : 'Delete Classroom'}
        message={
          confirmDeleteRoom
            ? isAr
              ? `هل أنت متأكد من حذف الفصل "${confirmDeleteRoom.name}"؟ سيتم فك ارتباط الطلاب وجدول هذا الفصل.`
              : `Are you sure you want to delete classroom "${confirmDeleteRoom.name}"?`
            : ''
        }
        confirmLabel={isAr ? 'حذف الفصل' : 'Delete'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        loading={busy}
        onCancel={() => setConfirmDeleteRoom(null)}
        onConfirm={async () => {
          if (!confirmDeleteRoom) return;
          setBusy(true);
          try {
            await apiFetch(`/school-admin/classrooms/${confirmDeleteRoom.id}`, {
              method: 'DELETE',
              schoolId,
            });
            setConfirmDeleteRoom(null);
            await onRefresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to delete classroom');
          } finally {
            setBusy(false);
          }
        }}
      />
      {/* Year-End Rollover Wizard Modal */}
      <Modal
        open={showRolloverModal}
        title={isAr ? 'ترحيل إلى سنة دراسية جديدة' : 'Academic Year Rollover'}
        onClose={() => setShowRolloverModal(false)}
      >
        <form onSubmit={handleRollover} className="space-y-3">
          <p className="text-[12px] text-academic-muted leading-relaxed">
            {isAr
              ? 'ينشئ سنة دراسية جديدة ويجعلها الحالية، وينسخ الفصول تلقائياً، ويرقّي الطلاب النشطين للمرحلة التالية مع تخريج طلاب المرحلة الأخيرة.'
              : 'Creates a new current academic year, copies classrooms, promotes active students to the next grade, and graduates final-grade students.'}
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'السنة المصدر' : 'Source Year'}
              </label>
              <Select
                value={rolloverSourceYearId}
                onChange={(e) => setRolloverSourceYearId(e.target.value)}
              >
                {academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name} {y.isCurrent ? (isAr ? '(الحالية)' : '(Current)') : ''}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'اسم السنة الجديدة' : 'New Year Name'}
              </label>
              <Input
                required
                placeholder="2027-2028"
                value={rolloverNewYearName}
                onChange={(e) => setRolloverNewYearName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-[4px] border border-academic-border bg-academic-bg/40 p-2.5 text-[12px]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rolloverCopyRooms}
                onChange={(e) => setRolloverCopyRooms(e.target.checked)}
              />
              <span>{isAr ? 'نسخ الفصول الدراسية للسنة الجديدة' : 'Copy classrooms to new year'}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rolloverPromote}
                onChange={(e) => setRolloverPromote(e.target.checked)}
              />
              <span>
                {isAr
                  ? 'ترقية الطلاب للمرحلة التالية وتخريج طلاب آخر صف'
                  : 'Promote active students & graduate final grade'}
              </span>
            </label>
          </div>

          {rolloverPromote && students.length > 0 && (
            <div className="space-y-2 rounded-[4px] border border-academic-border bg-academic-bg/30 p-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium text-academic-text">
                  {isAr
                    ? 'قرار الترحيل الفردي (ناجح / باقي للإعادة / ملحق / متوقف / منسحب)'
                    : 'Per-student rollover exceptions (Repeating / Supplementary / Hold / Withdrawn)'}
                </p>
                {Object.keys(rolloverDecisions).length > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[3px] bg-amber-50 text-amber-800 border border-amber-200">
                    {Object.keys(rolloverDecisions).length} {isAr ? 'استثناء' : 'exceptions'}
                  </span>
                )}
              </div>

              {Object.keys(rolloverDecisions).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {Object.entries(rolloverDecisions).map(([id, decision]) => {
                    const st = students.find((s) => s.id === id);
                    if (!st) return null;
                    const labelMap: Record<string, string> = isAr
                      ? {
                          REPEATING: 'إعادة',
                          SUPPLEMENTARY: 'ملحق',
                          ON_HOLD: 'متوقف',
                          WITHDRAWN: 'منسحب',
                        }
                      : {
                          REPEATING: 'Repeat',
                          SUPPLEMENTARY: 'Suppl.',
                          ON_HOLD: 'Hold',
                          WITHDRAWN: 'Withdrawn',
                        };
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          setRolloverDecisions((prev) => {
                            const next = { ...prev };
                            delete next[id];
                            return next;
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-academic-surface border border-academic-border text-[11px] hover:border-red-300 hover:text-red-700"
                      >
                        <span>
                          {st.user.fullName} ({labelMap[decision] || decision})
                        </span>
                        <span>✕</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder={isAr ? 'ابحث باسم الطالب...' : 'Search student...'}
                  value={repeatSearch}
                  onChange={(e) => setRepeatSearch(e.target.value)}
                  className="h-8 text-[12px]"
                />
                <Select
                  value={repeatClassFilter}
                  onChange={(e) => setRepeatClassFilter(e.target.value)}
                  className="h-8 text-[12px]"
                >
                  <option value="">{isAr ? 'اختر الفصل للتصفية...' : 'Filter by classroom...'}</option>
                  {(() => {
                    const srcName = academicYears.find((y) => y.id === rolloverSourceYearId)?.name;
                    const inYear = srcName
                      ? classrooms.filter((c) => c.academicYear?.name === srcName)
                      : [];
                    const list = inYear.length > 0 ? inYear : classrooms;
                    return list.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.grade.name} — {c.name}
                      </option>
                    ));
                  })()}
                </Select>
              </div>

              {(repeatSearch.trim().length > 0 || repeatClassFilter !== '') ? (
                <div className="max-h-44 overflow-y-auto divide-y divide-academic-border rounded-[4px] border border-academic-border bg-academic-surface">
                  {students
                    .filter((st) => {
                      if (repeatClassFilter && st.classroom?.id !== repeatClassFilter) {
                        return false;
                      }
                      const q = repeatSearch.trim().toLowerCase();
                      if (q && !st.user.fullName.toLowerCase().includes(q)) {
                        return false;
                      }
                      return true;
                    })
                    .slice(0, 40)
                    .map((st) => {
                      const decision = rolloverDecisions[st.id] || 'PROMOTED';
                      return (
                        <div
                          key={st.id}
                          className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[12px] hover:bg-academic-bg/50"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium block truncate">{st.user.fullName}</span>
                              {studentPolicy.requireBookingPayment && (
                                <span
                                  className={`text-[10px] px-1.5 py-0.2 rounded ${
                                    st.seatBookedPaid
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {st.seatBookedPaid
                                    ? isAr
                                      ? 'مدفوع الحجز'
                                      : 'Paid'
                                    : isAr
                                      ? 'حجز غير مدفوع'
                                      : 'Unpaid'}
                                </span>
                              )}
                            </div>
                            {st.classroom && (
                              <span className="text-[10px] text-academic-muted">
                                {st.classroom.grade.name} — {st.classroom.name}
                              </span>
                            )}
                          </div>
                          <Select
                            value={decision}
                            onChange={(e) => {
                              const val = e.target.value as
                                | 'PROMOTED'
                                | 'REPEATING'
                                | 'SUPPLEMENTARY'
                                | 'ON_HOLD'
                                | 'WITHDRAWN';
                              setRolloverDecisions((prev) => {
                                const next = { ...prev };
                                if (val === 'PROMOTED') {
                                  delete next[st.id];
                                } else {
                                  next[st.id] = val;
                                }
                                return next;
                              });
                            }}
                            className="h-7 text-[11px] w-40"
                          >
                            <option value="PROMOTED">
                              {isAr ? 'ترحيل للصف التالي' : 'Promote'}
                            </option>
                            <option value="REPEATING">
                              {isAr ? 'باقي للإعادة' : 'Repeating'}
                            </option>
                            <option value="SUPPLEMENTARY">
                              {isAr ? 'راسب / ملحق' : 'Supplementary'}
                            </option>
                            <option value="ON_HOLD">
                              {isAr ? 'متوقف / معلق' : 'On Hold'}
                            </option>
                            <option value="WITHDRAWN">
                              {isAr ? 'منسحب / مختفي' : 'Withdrawn'}
                            </option>
                          </Select>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <p className="text-[11px] text-academic-muted">
                  {isAr
                    ? 'اكتب اسم الطالب أو اختر فصلاً لتحديد حالات الاستثناء (إعادة / ملحق / متوقف / منسحب).'
                    : 'Search by name or pick a classroom to set per-student exceptions.'}
                </p>
              )}
            </div>
          )}

          <Button type="submit" size="sm" disabled={busy} className="w-full">
            {busy
              ? isAr
                ? 'جاري تنفيذ الترحيل...'
                : 'Rolling over...'
              : isAr
                ? 'اعتماد والترحيل للسنة الجديدة'
                : 'Confirm & Rollover'}
          </Button>
        </form>
      </Modal>
        </>
      )}
    </div>
  );
}
