'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  GripVertical,
  GraduationCap,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_STUDENT_POLICY_CONFIG,
  SchoolStudentPolicyConfig,
} from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { toast } from '@/components/ui/Toast';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Select,
  Surface,
} from '@/components/ui';
import type { ClassroomItem, ClassroomStudentSummary } from './ClassroomDetailDrawer';
import type { StaffMemberItem } from '../staff/StaffDetailDrawer';

interface SubjectItem {
  id: string;
  name: string;
  code?: string | null;
}

interface TeacherAssignmentItem {
  id: string;
  teacherUserId: string;
  classroomId: string;
  subjectId: string;
  teacher: { id: string; fullName: string };
  classroom: { id: string; name: string; grade: { id: string; name: string } };
  subject: { id: string; name: string };
}

export type AssignmentBoardMode = 'students' | 'staff';
type StaffAssignAction = 'SUBJECT' | 'HOMEROOM' | 'SUPERVISOR_SCOPE';

export function ClassroomAssignmentBoard({
  schoolId,
  academicYears,
  grades,
  classrooms,
  students,
  staff,
  studentPolicy = DEFAULT_STUDENT_POLICY_CONFIG,
  initialMode = 'students',
  locale,
  onRefresh,
}: {
  schoolId: string;
  academicYears: { id: string; name: string; isCurrent: boolean }[];
  grades: { id: string; name: string; order: number }[];
  classrooms: ClassroomItem[];
  students: ClassroomStudentSummary[];
  staff: StaffMemberItem[];
  studentPolicy?: SchoolStudentPolicyConfig;
  initialMode?: AssignmentBoardMode;
  locale: Locale;
  onRefresh: () => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [mode, setMode] = useState<AssignmentBoardMode>(initialMode);
  const [yearFilter, setYearFilter] = useState<string>(
    () => academicYears.find((y) => y.isCurrent)?.name || 'ALL',
  );
  const [gradeFilter, setGradeFilter] = useState<string>(
    () => (classrooms.length > 18 && grades[0]?.name ? grades[0].name : 'ALL'),
  );
  const [autoAssigning, setAutoAssigning] = useState(false);

  // Palette search & filters
  const [studentQuery, setStudentQuery] = useState('');
  const [studentScopeFilter, setStudentScopeFilter] = useState<'UNASSIGNED' | 'ALL'>('UNASSIGNED');
  const [staffQuery, setStaffQuery] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState<'ALL' | 'TEACHER' | 'SUPERVISOR'>('ALL');
  const [staffAssignAction, setStaffAssignAction] = useState<StaffAssignAction>('SUBJECT');

  // Subjects & Teacher Assignments
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [assignments, setAssignments] = useState<TeacherAssignmentItem[]>([]);

  // Drag & Click Selection State
  const [draggingStudentId, setDraggingStudentId] = useState<string | null>(null);
  const [draggingStaffId, setDraggingStaffId] = useState<string | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [dragOverClassroomId, setDragOverClassroomId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const loadSubjectsAndAssignments = useCallback(async () => {
    if (!schoolId) return;
    try {
      const [subList, assignList] = await Promise.all([
        apiFetch<SubjectItem[]>('/school-admin/subjects', { schoolId }),
        apiFetch<TeacherAssignmentItem[]>('/school-admin/teacher-assignments', { schoolId }),
      ]);
      setSubjects(subList);
      setAssignments(assignList);
      if (subList.length > 0) {
        setSelectedSubjectId((prev) => (prev && subList.some((s) => s.id === prev) ? prev : subList[0].id));
      }
    } catch {
      // Non-blocking if subjects not yet configured
    }
  }, [schoolId]);

  useEffect(() => {
    loadSubjectsAndAssignments();
  }, [loadSubjectsAndAssignments]);

  const visibleClassrooms = useMemo(() => {
    return classrooms.filter((c) => {
      if (yearFilter !== 'ALL' && c.academicYear.name !== yearFilter) return false;
      if (gradeFilter !== 'ALL' && c.grade.name !== gradeFilter) return false;
      return true;
    });
  }, [classrooms, yearFilter, gradeFilter]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students.filter((st) => {
      if (studentScopeFilter === 'UNASSIGNED' && st.classroom?.id) return false;
      if (!q) return true;
      return (
        st.user.fullName.toLowerCase().includes(q) ||
        st.academicCode.toLowerCase().includes(q)
      );
    });
  }, [students, studentQuery, studentScopeFilter]);

  const filteredStaff = useMemo(() => {
    const q = staffQuery.trim().toLowerCase();
    return staff.filter((m) => {
      if (staffRoleFilter === 'TEACHER' && !m.roles.some((r) => r.role === 'TEACHER')) {
        return false;
      }
      if (staffRoleFilter === 'SUPERVISOR' && !m.roles.some((r) => r.role === 'SUPERVISOR')) {
        return false;
      }
      if (!q) return true;
      return (
        m.user.fullName.toLowerCase().includes(q) ||
        m.user.username.toLowerCase().includes(q)
      );
    });
  }, [staff, staffQuery, staffRoleFilter]);

  async function assignStudentToClassroom(studentId: string, classroomId: string | null) {
    setBusyId(classroomId || studentId);
    try {
      const res = await apiFetch<{ overflowedToClassroomName?: string | null }>(
        `/school-admin/students/${studentId}`,
        {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({ classroomId }),
        },
      );
      if (classroomId && res?.overflowedToClassroomName) {
        toast.success(
          isAr
            ? `الشعبة ممتلئة — تم توزيع الطالب تلقائياً إلى شعبة "${res.overflowedToClassroomName}"`
            : `Section full — auto-assigned to "${res.overflowedToClassroomName}"`,
        );
      } else {
        toast.success(
          classroomId
            ? isAr
              ? 'تم تسكين الطالب في الفصل بنجاح'
              : 'Student assigned to classroom'
            : isAr
              ? 'تم فك ارتباط الطالب من الفصل'
              : 'Student unassigned from classroom',
        );
      }
      setSelectedStudentId(null);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update student classroom');
    } finally {
      setBusyId(null);
    }
  }

  async function handleAutoAssignUnassigned() {
    setAutoAssigning(true);
    try {
      const targetGrade = grades.find((g) => g.name === gradeFilter);
      const targetYear = academicYears.find((y) => y.name === yearFilter);
      const res = await apiFetch<{ assignedCount: number }>(
        '/school-admin/classrooms/auto-assign',
        {
          method: 'POST',
          schoolId,
          body: JSON.stringify({
            ...(targetGrade ? { gradeId: targetGrade.id } : {}),
            ...(targetYear ? { academicYearId: targetYear.id } : {}),
          }),
        },
      );
      toast.success(
        isAr
          ? `تم التوزيع التلقائي لـ ${res.assignedCount} طالب حسب سعة الشعب`
          : `Auto-assigned ${res.assignedCount} students across sections`,
      );
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Auto-assign failed');
    } finally {
      setAutoAssigning(false);
    }
  }

  async function assignStaffToClassroom(memberId: string, classroom: ClassroomItem) {
    const member = staff.find((m) => m.id === memberId);
    if (!member) return;

    setBusyId(classroom.id);
    try {
      if (staffAssignAction === 'HOMEROOM') {
        await apiFetch(`/school-admin/classrooms/${classroom.id}`, {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({
            homeroomTeacherId: member.user.id,
            homeroomTeacherName: member.user.fullName,
          }),
        });
        toast.success(
          isAr
            ? `تم تعيين "${member.user.fullName}" مربي فصل ${classroom.name}`
            : `Assigned "${member.user.fullName}" as homeroom teacher`,
        );
        await onRefresh();
      } else if (staffAssignAction === 'SUBJECT') {
        if (!selectedSubjectId) {
          toast.error(
            isAr
              ? 'أضف مادة دراسية أولاً من قسم المواد أو اختر مادة'
              : 'Select a subject first',
          );
          return;
        }
        await apiFetch('/school-admin/teacher-assignments', {
          method: 'POST',
          schoolId,
          body: JSON.stringify({
            teacherUserId: member.user.id,
            classroomId: classroom.id,
            subjectId: selectedSubjectId,
          }),
        });
        toast.success(
          isAr
            ? `تم إسناد المادة للمعلم "${member.user.fullName}" في ${classroom.name}`
            : `Subject assigned to "${member.user.fullName}"`,
        );
        await loadSubjectsAndAssignments();
      } else if (staffAssignAction === 'SUPERVISOR_SCOPE') {
        const existingRoomIds = (member.supervisorScopes || [])
          .map((sc) => {
            if (!sc.classroom?.name) return null;
            return classrooms.find(
              (c) =>
                c.name === sc.classroom?.name &&
                (!sc.grade?.name || c.grade.name === sc.grade.name),
            )?.id;
          })
          .filter((id): id is string => Boolean(id));

        const nextRoomIds = Array.from(new Set([...existingRoomIds, classroom.id]));
        await apiFetch(`/school-admin/staff/${member.id}`, {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({
            allClassrooms: false,
            classroomIds: nextRoomIds,
          }),
        });
        toast.success(
          isAr
            ? `تم إسناد الإشراف على فصل ${classroom.name} إلى "${member.user.fullName}"`
            : `Assigned supervisor scope for ${classroom.name}`,
        );
        await onRefresh();
      }
      setSelectedStaffId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign staff to classroom');
    } finally {
      setBusyId(null);
    }
  }

  async function clearHomeroom(classroomId: string) {
    setBusyId(classroomId);
    try {
      await apiFetch(`/school-admin/classrooms/${classroomId}`, {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({ homeroomTeacherId: null, homeroomTeacherName: null }),
      });
      toast.success(isAr ? 'تم إزالة مربي الفصل' : 'Homeroom teacher removed');
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to clear homeroom teacher');
    } finally {
      setBusyId(null);
    }
  }

  async function removeTeacherAssignment(assignmentId: string) {
    try {
      await apiFetch(`/school-admin/teacher-assignments/${assignmentId}`, {
        method: 'DELETE',
        schoolId,
      });
      toast.success(isAr ? 'تم إلغاء إسناد المادة' : 'Assignment removed');
      await loadSubjectsAndAssignments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove assignment');
    }
  }

  return (
    <div className="space-y-3">
      {/* Mode & Scope Bar */}
      <Surface className="p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('students');
              setSelectedStaffId(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-[12px] font-medium border transition-colors ${
              mode === 'students'
                ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                : 'bg-academic-surface border-academic-border text-academic-muted hover:text-academic-text'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>{isAr ? 'سحب وإفلات الطلاب إلى الفصول' : 'Students → Classrooms'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('staff');
              setSelectedStudentId(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-[12px] font-medium border transition-colors ${
              mode === 'staff'
                ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                : 'bg-academic-surface border-academic-border text-academic-muted hover:text-academic-text'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{isAr ? 'سحب وإفلات المعلمين والمشرفين والمواد' : 'Teachers & Supervisors → Classrooms'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'students' && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={
                autoAssigning ||
                students.filter((s) => !s.classroom?.id).length === 0
              }
              onClick={handleAutoAssignUnassigned}
            >
              <span>
                {autoAssigning
                  ? isAr
                    ? 'جاري التوزيع...'
                    : 'Distributing...'
                  : isAr
                    ? 'توزيع تلقائي للشعب'
                    : 'Auto-Distribute'}
              </span>
            </Button>
          )}
          <Select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-8 text-[12px]"
          >
            <option value="ALL">{isAr ? 'كل السنوات' : 'All Years'}</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.name}>
                {y.name}
              </option>
            ))}
          </Select>
        </div>
      </Surface>

      {/* Grade Selector Tabs (scales cleanly for 1000+ classrooms) */}
      {grades.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setGradeFilter('ALL')}
            className={`px-3 py-1.5 rounded-[4px] text-[12px] font-medium border transition-colors ${
              gradeFilter === 'ALL'
                ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                : 'bg-academic-surface border-academic-border text-academic-muted hover:text-academic-text'
            }`}
          >
            {isAr ? 'كل الصفوف' : 'All Grades'} ({classrooms.filter((c) => yearFilter === 'ALL' || c.academicYear.name === yearFilter).length})
          </button>
          {grades.map((g) => {
            const count = classrooms.filter(
              (c) =>
                c.grade.name === g.name &&
                (yearFilter === 'ALL' || c.academicYear.name === yearFilter),
            ).length;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setGradeFilter(g.name)}
                className={`px-3 py-1.5 rounded-[4px] text-[12px] font-medium border transition-colors ${
                  gradeFilter === g.name
                    ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                    : 'bg-academic-surface border-academic-border text-academic-muted hover:text-academic-text'
                }`}
              >
                {g.name} <span className="font-mono text-[11px]">({count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Split Workspace: Right Palette + Left Classroom Drop-Zone Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-4 items-start">
        {/* Right Palette (first in DOM => right side in RTL) */}
        <Surface className="p-3 space-y-3 lg:sticky lg:top-4">
          {mode === 'students' ? (
            <>
              <div>
                <h3 className="text-[13px] font-semibold text-academic-text flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-academic-primary" />
                  <span>{isAr ? 'قائمة الطلاب' : 'Students Palette'}</span>
                </h3>
                <p className="text-[11px] text-academic-muted mt-0.5">
                  {isAr
                    ? 'اسحب الطالب وأفلته داخل الفصل، أو اضغط عليه ثم اضغط الفصل.'
                    : 'Drag a student onto any classroom, or click to select then click a classroom.'}
                </p>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-academic-muted absolute top-2.5 start-2.5 pointer-events-none" />
                <Input
                  className="ps-8 h-8 text-[12px]"
                  placeholder={isAr ? 'بحث باسم الطالب أو الكود...' : 'Search student...'}
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStudentScopeFilter('UNASSIGNED')}
                  className={`py-1 rounded-[4px] text-[11px] font-medium border ${
                    studentScopeFilter === 'UNASSIGNED'
                      ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                      : 'bg-academic-bg border-academic-border text-academic-muted'
                  }`}
                >
                  {isAr ? 'غير مسكّنين' : 'Unassigned'} (
                  {students.filter((s) => !s.classroom?.id).length})
                </button>
                <button
                  type="button"
                  onClick={() => setStudentScopeFilter('ALL')}
                  className={`py-1 rounded-[4px] text-[11px] font-medium border ${
                    studentScopeFilter === 'ALL'
                      ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                      : 'bg-academic-bg border-academic-border text-academic-muted'
                  }`}
                >
                  {isAr ? 'الكل' : 'All'} ({students.length})
                </button>
              </div>

              <div className="max-h-[460px] overflow-y-auto space-y-1.5 pe-0.5">
                {filteredStudents.length === 0 ? (
                  <p className="py-6 text-center text-[11px] text-academic-muted">
                    {isAr ? 'لا يوجد طلاب مطابقون.' : 'No matching students.'}
                  </p>
                ) : (
                  filteredStudents.map((st) => {
                    const isSelected = selectedStudentId === st.id;
                    return (
                      <div
                        key={st.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingStudentId(st.id);
                          e.dataTransfer.setData('application/x-student-id', st.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingStudentId(null);
                          setDragOverClassroomId(null);
                        }}
                        onClick={() =>
                          setSelectedStudentId((prev) => (prev === st.id ? null : st.id))
                        }
                        className={`p-2 rounded-[5px] border cursor-grab active:cursor-grabbing transition-colors flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-academic-selected border-academic-primary ring-1 ring-academic-primary/40'
                            : 'bg-academic-bg/60 border-academic-border hover:border-academic-primary/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GripVertical className="w-3.5 h-3.5 text-academic-muted shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[12px] font-medium truncate">{st.user.fullName}</p>
                            <p className="text-[10px] font-mono text-academic-muted truncate">
                              {st.academicCode}
                              {st.classroom
                                ? ` · ${st.classroom.grade.name} - ${st.classroom.name}`
                                : ''}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <>
              <div>
                <h3 className="text-[13px] font-semibold text-academic-text flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-academic-primary" />
                  <span>{isAr ? 'المعلمون والمشرفون' : 'Teachers & Supervisors'}</span>
                </h3>
                <p className="text-[11px] text-academic-muted mt-0.5">
                  {isAr
                    ? 'اختر نوع الإسناد ثم اسحب المعلم أو المشرف وأفلته على الفصل.'
                    : 'Choose assignment type, then drag staff onto any classroom.'}
                </p>
              </div>

              <div className="space-y-2 rounded-[5px] border border-academic-border bg-academic-bg/50 p-2.5">
                <label className="block text-[11px] font-medium text-academic-muted">
                  {isAr ? 'نوع الإسناد عند الإفلات:' : 'Assignment type on drop:'}
                </label>
                <Select
                  value={staffAssignAction}
                  onChange={(e) => setStaffAssignAction(e.target.value as StaffAssignAction)}
                  className="h-8 text-[12px]"
                >
                  <option value="SUBJECT">
                    {isAr ? 'معلم مادة للفصل' : 'Subject Teacher'}
                  </option>
                  <option value="HOMEROOM">
                    {isAr ? 'مربي / رائد الفصل' : 'Homeroom Teacher'}
                  </option>
                  <option value="SUPERVISOR_SCOPE">
                    {isAr ? 'مشرف على الفصل' : 'Supervisor Scope'}
                  </option>
                </Select>

                {staffAssignAction === 'SUBJECT' && (
                  <div>
                    <label className="block text-[11px] font-medium text-academic-muted mb-1">
                      {isAr ? 'المادة الدراسية:' : 'Subject:'}
                    </label>
                    <Select
                      value={selectedSubjectId}
                      onChange={(e) => setSelectedSubjectId(e.target.value)}
                      className="h-8 text-[12px]"
                    >
                      {subjects.length === 0 ? (
                        <option value="">
                          {isAr ? 'لا توجد مواد مسجلة' : 'No subjects'}
                        </option>
                      ) : (
                        subjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.name}
                          </option>
                        ))
                      )}
                    </Select>
                  </div>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-academic-muted absolute top-2.5 start-2.5 pointer-events-none" />
                <Input
                  className="ps-8 h-8 text-[12px]"
                  placeholder={isAr ? 'بحث باسم المعلم أو المشرف...' : 'Search staff...'}
                  value={staffQuery}
                  onChange={(e) => setStaffQuery(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['ALL', isAr ? 'الكل' : 'All'],
                    ['TEACHER', isAr ? 'معلمون' : 'Teachers'],
                    ['SUPERVISOR', isAr ? 'مشرفون' : 'Supervisors'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStaffRoleFilter(key)}
                    className={`py-1 rounded-[4px] text-[11px] font-medium border ${
                      staffRoleFilter === key
                        ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                        : 'bg-academic-bg border-academic-border text-academic-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="max-h-[380px] overflow-y-auto space-y-1.5 pe-0.5">
                {filteredStaff.length === 0 ? (
                  <p className="py-6 text-center text-[11px] text-academic-muted">
                    {isAr ? 'لا يوجد موظفون مطابقون.' : 'No matching staff.'}
                  </p>
                ) : (
                  filteredStaff.map((m) => {
                    const isSelected = selectedStaffId === m.id;
                    return (
                      <div
                        key={m.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingStaffId(m.id);
                          e.dataTransfer.setData('application/x-staff-id', m.id);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onDragEnd={() => {
                          setDraggingStaffId(null);
                          setDragOverClassroomId(null);
                        }}
                        onClick={() =>
                          setSelectedStaffId((prev) => (prev === m.id ? null : m.id))
                        }
                        className={`p-2 rounded-[5px] border cursor-grab active:cursor-grabbing transition-colors flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-academic-selected border-academic-primary ring-1 ring-academic-primary/40'
                            : 'bg-academic-bg/60 border-academic-border hover:border-academic-primary/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GripVertical className="w-3.5 h-3.5 text-academic-muted shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[12px] font-medium truncate">{m.user.fullName}</p>
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {m.roles.map((r) => (
                                <span
                                  key={r.role}
                                  className="text-[10px] px-1 rounded bg-academic-surface border border-academic-border text-academic-muted"
                                >
                                  {r.role === 'TEACHER'
                                    ? isAr
                                      ? 'معلم'
                                      : 'Teacher'
                                    : r.role === 'SUPERVISOR'
                                      ? isAr
                                        ? 'مشرف'
                                        : 'Supervisor'
                                      : r.role}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </Surface>

        {/* Left Canvas: Classroom Drop Zones */}
        <div>
          {visibleClassrooms.length === 0 ? (
            <EmptyState
              title={isAr ? 'لا توجد فصول دراسية مطابقة' : 'No classrooms found'}
              description={
                isAr
                  ? 'أنشئ سنة دراسية وصفوفاً وفصولاً أولاً لتتمكن من السحب والإفلات.'
                  : 'Create an academic year, grades, and classrooms first.'
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {visibleClassrooms.map((room) => {
                const roomStudents = students.filter(
                  (s) =>
                    s.classroom?.id === room.id ||
                    (s.classroom?.name === room.name &&
                      s.classroom?.grade.name === room.grade.name),
                );
                const roomAssignments = assignments.filter(
                  (a) => a.classroomId === room.id,
                );
                const roomSupervisors = staff.filter((m) =>
                  (m.supervisorScopes || []).some(
                    (sc) =>
                      !sc.allClassrooms &&
                      sc.classroom?.name === room.name &&
                      (!sc.grade?.name || sc.grade.name === room.grade.name),
                  ),
                );
                const isOver = dragOverClassroomId === room.id;
                const canClickAssign =
                  (mode === 'students' && Boolean(selectedStudentId)) ||
                  (mode === 'staff' && Boolean(selectedStaffId));
                const cap = room.capacity ?? studentPolicy.defaultClassroomCapacity;
                const pct = cap > 0 ? Math.min(100, Math.round((roomStudents.length / cap) * 100)) : 0;
                const isFull = roomStudents.length >= cap;

                return (
                  <Surface
                    key={room.id}
                    onDragOver={(e) => {
                      if (!draggingStudentId && !draggingStaffId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = draggingStudentId ? 'move' : 'copy';
                      if (dragOverClassroomId !== room.id) {
                        setDragOverClassroomId(room.id);
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDragOverClassroomId((prev) => (prev === room.id ? null : prev));
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverClassroomId(null);
                      const studentId =
                        e.dataTransfer.getData('application/x-student-id') || draggingStudentId;
                      const staffId =
                        e.dataTransfer.getData('application/x-staff-id') || draggingStaffId;
                      setDraggingStudentId(null);
                      setDraggingStaffId(null);
                      if (mode === 'students' && studentId) {
                        assignStudentToClassroom(studentId, room.id);
                      } else if (mode === 'staff' && staffId) {
                        assignStaffToClassroom(staffId, room);
                      }
                    }}
                    onClick={() => {
                      if (mode === 'students' && selectedStudentId) {
                        assignStudentToClassroom(selectedStudentId, room.id);
                      } else if (mode === 'staff' && selectedStaffId) {
                        assignStaffToClassroom(selectedStaffId, room);
                      }
                    }}
                    className={`p-3.5 space-y-2.5 transition-all ${
                      isOver
                        ? 'border-academic-primary ring-2 ring-academic-primary/40 bg-academic-selected/40'
                        : canClickAssign
                          ? 'cursor-pointer hover:border-academic-primary/60'
                          : ''
                    }`}
                  >
                    <div className="space-y-1.5 border-b border-academic-border pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[13px] font-semibold text-academic-text">
                            {room.grade.name} — {room.name}
                          </p>
                          <p className="text-[10px] font-mono text-academic-muted">
                            {room.academicYear.name}
                          </p>
                        </div>
                        <Badge tone={isFull && mode === 'students' ? 'accent' : 'neutral'}>
                          {mode === 'students'
                            ? `${roomStudents.length} / ${cap}`
                            : `${roomAssignments.length} ${isAr ? 'مادة' : 'subjects'}`}
                        </Badge>
                      </div>
                      {mode === 'students' && (
                        <div className="w-full h-1.5 rounded-full bg-academic-bg overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              isFull
                                ? 'bg-red-500'
                                : pct >= 80
                                  ? 'bg-amber-500'
                                  : 'bg-academic-primary'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>

                    {busyId === room.id && (
                      <p className="text-[11px] text-academic-primary">
                        {isAr ? 'جاري التحديث...' : 'Updating...'}
                      </p>
                    )}

                    {mode === 'students' ? (
                      <div className="min-h-[84px] max-h-[180px] overflow-y-auto flex flex-wrap gap-1.5 content-start">
                        {roomStudents.length === 0 ? (
                          <p className="text-[11px] text-academic-muted py-4 w-full text-center border border-dashed border-academic-border rounded-[4px]">
                            {isAr ? 'أسقط الطالب هنا' : 'Drop student here'}
                          </p>
                        ) : (
                          roomStudents.map((st) => (
                            <span
                              key={st.id}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                setDraggingStudentId(st.id);
                                e.dataTransfer.setData('application/x-student-id', st.id);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => {
                                setDraggingStudentId(null);
                                setDragOverClassroomId(null);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-academic-bg border border-academic-border text-[11px] cursor-grab"
                            >
                              <span>{st.user.fullName}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  assignStudentToClassroom(st.id, null);
                                }}
                                className="text-academic-muted hover:text-red-500"
                                title={isAr ? 'إزالة من الفصل' : 'Unassign'}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2 min-h-[84px]">
                        {/* Homeroom Teacher */}
                        <div className="flex items-center justify-between text-[11px] bg-academic-bg/50 px-2 py-1 rounded-[4px] border border-academic-border">
                          <span className="text-academic-muted">
                            {isAr ? 'مربي الفصل:' : 'Homeroom:'}
                          </span>
                          {room.homeroomTeacherName ? (
                            <span className="inline-flex items-center gap-1 font-medium text-academic-primary">
                              <span>{room.homeroomTeacherName}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  clearHomeroom(room.id);
                                }}
                                className="text-academic-muted hover:text-red-500"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ) : (
                            <span className="text-academic-muted">—</span>
                          )}
                        </div>

                        {/* Subject Teacher Assignments */}
                        <div className="flex flex-wrap gap-1.5">
                          {roomAssignments.length === 0 ? (
                            <p className="text-[11px] text-academic-muted py-2 w-full text-center border border-dashed border-academic-border rounded-[4px]">
                              {isAr
                                ? 'أسقط معلماً أو مشرفاً هنا'
                                : 'Drop teacher or supervisor here'}
                            </p>
                          ) : (
                            roomAssignments.map((a) => (
                              <span
                                key={a.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-academic-selected/50 border border-academic-primary/30 text-[11px]"
                              >
                                <BookOpen className="w-3 h-3 text-academic-primary" />
                                <span className="font-medium">{a.subject.name}:</span>
                                <span>{a.teacher.fullName}</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeTeacherAssignment(a.id);
                                  }}
                                  className="text-academic-muted hover:text-red-500"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))
                          )}
                        </div>

                        {/* Assigned Supervisors */}
                        {roomSupervisors.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {roomSupervisors.map((sup) => (
                              <Badge key={sup.id} tone="primary">
                                {isAr ? 'مشرف:' : 'Sup:'} {sup.user.fullName}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </Surface>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
