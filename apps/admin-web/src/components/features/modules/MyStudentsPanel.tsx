'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  MessageSquarePlus,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  DEFAULT_GRADING_CONFIG,
  SchoolGradingConfig,
} from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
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
import { toast } from '@/components/ui/Toast';

interface GradeOption {
  id: string;
  name: string;
}

interface ClassroomOption {
  id: string;
  name: string;
  grade: { id?: string; name: string };
}

interface SubjectOption {
  id: string;
  name: string;
}

interface StaffOption {
  id: string;
  user: { id: string; username: string; fullName: string };
  roles: { role: string }[];
}

interface StudentOption {
  id: string;
  academicCode?: string;
  user: { fullName: string };
  classroom?: { id?: string; name: string; grade?: { name: string } } | null;
}

interface AssignmentItem {
  id: string;
  teacherUserId: string;
  teacher: { id: string; fullName: string; username: string } | null;
  classroomId: string;
  classroom: { id: string; name: string; grade: { id: string; name: string } };
  subjectId: string;
  subject: { id: string; name: string };
}

export function MyStudentsPanel({
  schoolId,
  currentUserId,
  canAssignTeachers,
  activeModules,
  grades = [],
  classrooms = [],
  staff = [],
  students = [],
  locale,
}: {
  schoolId: string;
  currentUserId: string;
  canAssignTeachers: boolean;
  activeModules: string[];
  grades?: GradeOption[];
  classrooms?: ClassroomOption[];
  staff?: StaffOption[];
  students?: StudentOption[];
  locale: Locale;
}) {
  const isAr = locale === 'ar';
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [gradingConfig, setGradingConfig] = useState<SchoolGradingConfig>(
    DEFAULT_GRADING_CONFIG,
  );
  const [teacherSubjectsByClassroom, setTeacherSubjectsByClassroom] = useState<
    Record<string, string[] | null>
  >({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Assign Teacher Form (Admin / Supervisor)
  const teachers = useMemo(
    () =>
      staff.filter((s) =>
        s.roles.some((r) => r.role === 'TEACHER'),
      ),
    [staff],
  );
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assignGradeId, setAssignGradeId] = useState('');
  const [assignClassroomId, setAssignClassroomId] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [savingAssign, setSavingAssign] = useState(false);

  // Filter Students View
  const [filterTeacherId, setFilterTeacherId] = useState(
    canAssignTeachers ? '' : currentUserId,
  );
  const [filterGradeId, setFilterGradeId] = useState('');
  const [filterClassroomId, setFilterClassroomId] = useState('');
  const [filterSubjectName, setFilterSubjectName] = useState('');
  const [search, setSearch] = useState('');

  // Quick Mark Modal
  const [markStudent, setMarkStudent] = useState<StudentOption | null>(null);
  const [markSubject, setMarkSubject] = useState('');
  const [markTerm, setMarkTerm] = useState(
    DEFAULT_GRADING_CONFIG.periods[0].labelAr,
  );
  const [markScore, setMarkScore] = useState('');
  const [markMax, setMarkMax] = useState('100');
  const [savingMark, setSavingMark] = useState(false);

  // Quick Behavior Modal
  const [behaviorStudent, setBehaviorStudent] = useState<StudentOption | null>(null);
  const [behaviorPoints, setBehaviorPoints] = useState('5');
  const [behaviorCategory, setBehaviorCategory] = useState('تميز ومشاركة');
  const [behaviorNote, setBehaviorNote] = useState('');
  const [savingBehavior, setSavingBehavior] = useState(false);

  // Quick Attendance state
  const [recordingAttId, setRecordingAttId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [assignList, subList, cfgRes] = await Promise.all([
        apiFetch<AssignmentItem[]>('/school-admin/teacher-assignments', {
          schoolId,
        }),
        apiFetch<SubjectOption[]>('/school-admin/subjects', { schoolId }),
        activeModules.includes('HOMEWORK')
          ? apiFetch<{
              config: SchoolGradingConfig;
              teacherSubjectsByClassroom: Record<string, string[] | null>;
            }>('/homework/grading-config', { schoolId }).catch(() => null)
          : Promise.resolve(null),
      ]);
      setAssignments(assignList);
      setSubjects(subList);
      if (cfgRes?.config) setGradingConfig(cfgRes.config);
      if (cfgRes?.teacherSubjectsByClassroom) {
        setTeacherSubjectsByClassroom(cfgRes.teacherSubjectsByClassroom);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load assignments');
    } finally {
      setLoading(false);
    }
  }, [schoolId, activeModules]);

  useEffect(() => {
    load();
  }, [load]);

  // Initialize assignment form selectors
  useEffect(() => {
    if (teachers[0] && !teachers.some((t) => t.user.id === assignTeacherId)) {
      setAssignTeacherId(teachers[0].user.id);
    }
  }, [teachers, assignTeacherId]);

  useEffect(() => {
    if (grades[0] && !grades.some((g) => g.id === assignGradeId)) {
      setAssignGradeId(grades[0].id);
    }
  }, [grades, assignGradeId]);

  function getClassroomGradeId(c: ClassroomOption): string {
    return c.grade.id ?? grades.find((g) => g.name === c.grade.name)?.id ?? '';
  }

  const assignClassroomsForGrade = useMemo(
    () =>
      assignGradeId
        ? classrooms.filter((c) => getClassroomGradeId(c) === assignGradeId)
        : classrooms,
    [classrooms, assignGradeId, grades],
  );

  useEffect(() => {
    if (
      assignClassroomsForGrade[0] &&
      !assignClassroomsForGrade.some((c) => c.id === assignClassroomId)
    ) {
      setAssignClassroomId(assignClassroomsForGrade[0].id);
    }
  }, [assignClassroomsForGrade, assignClassroomId]);

  useEffect(() => {
    if (subjects[0] && !subjects.some((s) => s.id === assignSubjectId)) {
      setAssignSubjectId(subjects[0].id);
    }
  }, [subjects, assignSubjectId]);

  async function handleAssignTeacher(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTeacherId || !assignClassroomId || !assignSubjectId) return;
    setSavingAssign(true);
    try {
      await apiFetch('/school-admin/teacher-assignments', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          teacherUserId: assignTeacherId,
          classroomId: assignClassroomId,
          subjectId: assignSubjectId,
        }),
      });
      toast.success(
        isAr
          ? 'تم إسناد المعلم للفصل والمادة بنجاح'
          : 'Teacher assigned to classroom and subject',
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign teacher');
    } finally {
      setSavingAssign(false);
    }
  }

  async function handleDeleteAssignment(id: string) {
    try {
      await apiFetch(`/school-admin/teacher-assignments/${id}`, {
        method: 'DELETE',
        schoolId,
      });
      toast.success(isAr ? 'تم إلغاء الإسناد' : 'Assignment removed');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove assignment');
    }
  }

  // Visible assignments for current filter
  const visibleAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (filterTeacherId && a.teacherUserId !== filterTeacherId) return false;
      if (filterGradeId && a.classroom.grade.id !== filterGradeId) return false;
      if (filterClassroomId && a.classroomId !== filterClassroomId) return false;
      if (filterSubjectName && a.subject.name !== filterSubjectName) return false;
      return true;
    });
  }, [
    assignments,
    filterTeacherId,
    filterGradeId,
    filterClassroomId,
    filterSubjectName,
  ]);

  const accessibleClassroomIds = useMemo(() => {
    if (filterTeacherId) {
      const set = new Set(visibleAssignments.map((a) => a.classroomId));
      // When viewing own teacher scope without explicit assignments, fallback to classroom scope
      if (set.size === 0 && !canAssignTeachers) {
        classrooms.forEach((c) => set.add(c.id));
      }
      return set;
    }
    return new Set(
      classrooms
        .filter((c) => {
          if (filterGradeId && c.grade.id !== filterGradeId) return false;
          if (filterClassroomId && c.id !== filterClassroomId) return false;
          return true;
        })
        .map((c) => c.id),
    );
  }, [
    filterTeacherId,
    visibleAssignments,
    canAssignTeachers,
    classrooms,
    filterGradeId,
    filterClassroomId,
  ]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((st) => {
      const cid = st.classroom?.id;
      if (cid && !accessibleClassroomIds.has(cid)) return false;
      if (!cid && accessibleClassroomIds.size > 0) return false;
      if (
        q &&
        !st.user.fullName.toLowerCase().includes(q) &&
        !(st.academicCode ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [students, accessibleClassroomIds, search]);

  const enabledPeriods = useMemo(
    () => gradingConfig.periods.filter((p) => p.enabled),
    [gradingConfig],
  );

  function openQuickMark(st: StudentOption) {
    setMarkStudent(st);
    const cid = st.classroom?.id ?? '';
    const allowedForClass = teacherSubjectsByClassroom[cid];
    const assignedForStudent = assignments
      .filter(
        (a) =>
          a.classroomId === cid &&
          (!filterTeacherId || a.teacherUserId === filterTeacherId),
      )
      .map((a) => a.subject.name);

    const subjectChoices =
      filterSubjectName
        ? [filterSubjectName]
        : Array.isArray(allowedForClass) && allowedForClass.length > 0
          ? allowedForClass
          : assignedForStudent.length > 0
            ? assignedForStudent
            : subjects.map((s) => s.name);

    setMarkSubject(subjectChoices[0] || '');
    const firstPeriod = enabledPeriods[0];
    if (firstPeriod) {
      setMarkTerm(isAr ? firstPeriod.labelAr : firstPeriod.labelEn);
      setMarkMax(String(firstPeriod.maxScore));
    }
    setMarkScore('');
  }

  async function submitQuickMark(e: React.FormEvent) {
    e.preventDefault();
    if (!markStudent || !markSubject || !markTerm || markScore === '') return;
    setSavingMark(true);
    try {
      await apiFetch('/homework/grades', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          studentProfileId: markStudent.id,
          subjectName: markSubject,
          term: markTerm,
          score: Number(markScore),
          maxScore: Number(markMax) || 100,
        }),
      });
      toast.success(
        isAr
          ? `تم رصد درجة ${markStudent.user.fullName} بنجاح`
          : `Saved mark for ${markStudent.user.fullName}`,
      );
      setMarkStudent(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save mark');
    } finally {
      setSavingMark(false);
    }
  }

  async function recordQuickAttendance(
    st: StudentOption,
    status: 'PRESENT' | 'LATE' | 'ABSENT',
  ) {
    const cid = st.classroom?.id;
    if (!cid) return;
    setRecordingAttId(`${st.id}-${status}`);
    try {
      const today = new Date().toISOString().slice(0, 10);
      await apiFetch('/attendance/record', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          classroomId: cid,
          date: today,
          records: [{ studentProfileId: st.id, status }],
        }),
      });
      toast.success(
        isAr
          ? `تم تسجيل حضور ${st.user.fullName}`
          : `Recorded attendance for ${st.user.fullName}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record attendance');
    } finally {
      setRecordingAttId(null);
    }
  }

  async function submitQuickBehavior(e: React.FormEvent) {
    e.preventDefault();
    if (!behaviorStudent || !behaviorNote.trim()) return;
    setSavingBehavior(true);
    try {
      await apiFetch('/attendance/behavior', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          studentProfileId: behaviorStudent.id,
          points: Number(behaviorPoints) || 0,
          category: behaviorCategory.trim() || 'عام',
          note: behaviorNote.trim(),
        }),
      });
      toast.success(
        isAr
          ? `تمت إضافة ملاحظة سلوكية للطالب ${behaviorStudent.user.fullName}`
          : `Added behavior note for ${behaviorStudent.user.fullName}`,
      );
      setBehaviorStudent(null);
      setBehaviorNote('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add note');
    } finally {
      setSavingBehavior(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={
          canAssignTeachers
            ? isAr
              ? 'إسناد المعلمين وطلابي'
              : 'Teacher Assignments & Students'
            : isAr
              ? 'طلابي وموادي'
              : 'My Students & Subjects'
        }
        subtitle={
          canAssignTeachers
            ? isAr
              ? 'ربط كل معلم بالصف والفصل والمادة الدراسية ومتابعة طلابه ورصد الدرجات'
              : 'Assign teachers to grades, classrooms, and subjects and supervise student marks'
            : isAr
              ? 'الطلاب المسندون إليك حسب الصف والفصل والمادة مع رصد الدرجات والحضور والسلوك'
              : 'Students assigned to your classrooms and subjects with quick grading & attendance'
        }
      />

      <ErrorBanner message={error} />

      {/* Admin / Supervisor: Assign Teacher -> Grade -> Classroom -> Subject */}
      {canAssignTeachers && (
        <Surface className="p-3.5 space-y-3">
          <div className="flex items-center gap-2 border-b border-academic-border pb-2">
            <UserCheck className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
            <h3 className="text-[13px] font-semibold text-academic-text">
              {isAr
                ? 'إسناد معلم إلى صف وفصل ومادة'
                : 'Assign Teacher to Grade, Classroom & Subject'}
            </h3>
          </div>

          <form
            onSubmit={handleAssignTeacher}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[11px] font-medium text-academic-muted mb-1">
                {isAr ? 'المعلم' : 'Teacher'}
              </label>
              <Select
                value={assignTeacherId}
                onChange={(e) => setAssignTeacherId(e.target.value)}
              >
                {teachers.map((t) => (
                  <option key={t.user.id} value={t.user.id}>
                    {t.user.fullName}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-academic-muted mb-1">
                {isAr ? 'الصف الدراسي' : 'Grade'}
              </label>
              <Select
                value={assignGradeId}
                onChange={(e) => setAssignGradeId(e.target.value)}
              >
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-academic-muted mb-1">
                {isAr ? 'الفصل' : 'Classroom'}
              </label>
              <Select
                value={assignClassroomId}
                onChange={(e) => setAssignClassroomId(e.target.value)}
              >
                {assignClassroomsForGrade.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-academic-muted mb-1">
                {isAr ? 'المادة' : 'Subject'}
              </label>
              <Select
                value={assignSubjectId}
                onChange={(e) => setAssignSubjectId(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              type="submit"
              size="sm"
              disabled={
                savingAssign ||
                !assignTeacherId ||
                !assignClassroomId ||
                !assignSubjectId
              }
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{savingAssign ? '...' : isAr ? 'إسناد المعلم' : 'Assign'}</span>
            </Button>
          </form>

          {/* Current Assignments Tags */}
          {assignments.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {assignments.map((a) => (
                <div
                  key={a.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-academic-border bg-academic-bg/60 text-[11px]"
                >
                  <span className="font-semibold text-academic-text">
                    {a.teacher?.fullName || a.teacherUserId}
                  </span>
                  <span className="text-academic-muted">·</span>
                  <span className="text-academic-primary font-medium">
                    {a.subject.name}
                  </span>
                  <span className="text-academic-muted">
                    ({a.classroom.grade.name} — {a.classroom.name})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteAssignment(a.id)}
                    className="text-academic-muted hover:text-red-600 ms-1"
                    title={isAr ? 'حذف الإسناد' : 'Remove'}
                  >
                    <Trash2 className="w-3 h-3" strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Surface>
      )}

      {/* Filters Bar */}
      <Surface className="p-2.5 flex flex-wrap items-center gap-2.5">
        {canAssignTeachers && (
          <div className="w-48">
            <Select
              value={filterTeacherId}
              onChange={(e) => setFilterTeacherId(e.target.value)}
            >
              <option value="">{isAr ? 'كل المعلمين' : 'All Teachers'}</option>
              {teachers.map((t) => (
                <option key={t.user.id} value={t.user.id}>
                  {t.user.fullName}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="w-44">
          <Select
            value={filterGradeId}
            onChange={(e) => {
              setFilterGradeId(e.target.value);
              setFilterClassroomId('');
            }}
          >
            <option value="">{isAr ? 'كل الصفوف' : 'All Grades'}</option>
            {grades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-40">
          <Select
            value={filterClassroomId}
            onChange={(e) => setFilterClassroomId(e.target.value)}
          >
            <option value="">{isAr ? 'كل الفصول' : 'All Classrooms'}</option>
            {classrooms
              .filter((c) => !filterGradeId || getClassroomGradeId(c) === filterGradeId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade.name} — {c.name}
                </option>
              ))}
          </Select>
        </div>
        <div className="w-40">
          <Select
            value={filterSubjectName}
            onChange={(e) => setFilterSubjectName(e.target.value)}
          >
            <option value="">{isAr ? 'كل المواد' : 'All Subjects'}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="relative flex-1 min-w-[180px]">
          <Search
            className="w-3.5 h-3.5 text-academic-muted absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none"
            strokeWidth={1.75}
          />
          <Input
            placeholder={isAr ? 'بحث باسم الطالب أو رقمه...' : 'Search student...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="ps-8 h-9 text-[12px]"
          />
        </div>
      </Surface>

      {/* Assigned Students List */}
      {loading ? (
        <LoadingState />
      ) : filteredStudents.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا يوجد طلاب ضمن هذا النطاق' : 'No students in this scope'}
          description={
            isAr
              ? 'قم بإسناد المعلم إلى فصل ومادة أو اختر فلتر مختلف.'
              : 'Assign a teacher to a classroom and subject or adjust your filters.'
          }
        />
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[12px] text-academic-muted px-1">
            <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>
              {isAr
                ? `عدد الطلاب: ${filteredStudents.length}`
                : `${filteredStudents.length} students`}
            </span>
          </div>

          {filteredStudents.map((st) => {
            const cid = st.classroom?.id ?? '';
            const studentSubjects = assignments
              .filter(
                (a) =>
                  a.classroomId === cid &&
                  (!filterTeacherId || a.teacherUserId === filterTeacherId),
              )
              .map((a) => a.subject.name);

            return (
              <Surface
                key={st.id}
                className="p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-semibold text-academic-text">
                      {st.user.fullName}
                    </span>
                    {st.academicCode && (
                      <Badge tone="neutral">{st.academicCode}</Badge>
                    )}
                    {st.classroom && (
                      <Badge tone="primary">
                        {st.classroom.grade?.name} — {st.classroom.name}
                      </Badge>
                    )}
                  </div>
                  {studentSubjects.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-academic-muted">
                      <BookOpen className="w-3 h-3" strokeWidth={1.75} />
                      <span>{Array.from(new Set(studentSubjects)).join(' · ')}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {activeModules.includes('HOMEWORK') && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openQuickMark(st)}
                    >
                      <Award className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>{isAr ? 'رصد درجة' : 'Enter Mark'}</span>
                    </Button>
                  )}

                  {activeModules.includes('ATTENDANCE') && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={recordingAttId === `${st.id}-PRESENT`}
                        onClick={() => recordQuickAttendance(st, 'PRESENT')}
                      >
                        <CalendarCheck className="w-3.5 h-3.5 text-emerald-600" strokeWidth={1.75} />
                        <span>{isAr ? 'حاضر' : 'Present'}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={recordingAttId === `${st.id}-ABSENT`}
                        onClick={() => recordQuickAttendance(st, 'ABSENT')}
                      >
                        <span className="text-red-600">{isAr ? 'غائب' : 'Absent'}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setBehaviorStudent(st)}
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{isAr ? 'سلوك' : 'Behavior'}</span>
                      </Button>
                    </>
                  )}
                </div>
              </Surface>
            );
          })}
        </div>
      )}

      {/* Quick Mark Modal */}
      <Modal
        open={Boolean(markStudent)}
        title={
          markStudent
            ? `${isAr ? 'رصد درجة —' : 'Enter Mark —'} ${markStudent.user.fullName}`
            : ''
        }
        onClose={() => setMarkStudent(null)}
      >
        <form onSubmit={submitQuickMark} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'المادة' : 'Subject'}
            </label>
            <Select
              value={markSubject}
              onChange={(e) => setMarkSubject(e.target.value)}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'الشهر / الاختبار' : 'Period / Exam'}
            </label>
            <Select
              value={markTerm}
              onChange={(e) => {
                const val = e.target.value;
                setMarkTerm(val);
                const found = enabledPeriods.find(
                  (p) => (isAr ? p.labelAr : p.labelEn) === val,
                );
                if (found) setMarkMax(String(found.maxScore));
              }}
            >
              {enabledPeriods.map((p) => {
                const label = isAr ? p.labelAr : p.labelEn;
                return (
                  <option key={p.id} value={label}>
                    {label} (/{p.maxScore})
                  </option>
                );
              })}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الدرجة' : 'Score'}
              </label>
              <Input
                type="number"
                step="0.5"
                min="0"
                max={markMax}
                required
                value={markScore}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '') {
                    setMarkScore('');
                    return;
                  }
                  const num = Number(val);
                  const max = Number(markMax) || 100;
                  setMarkScore(
                    Number.isNaN(num) ? '' : num < 0 ? '0' : num > max ? String(max) : val,
                  );
                }}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الدرجة العظمى' : 'Max Score'}
              </label>
              <Input
                type="number"
                min="1"
                required
                value={markMax}
                onChange={(e) => setMarkMax(e.target.value)}
              />
            </div>
          </div>
          <Button type="submit" size="sm" className="w-full" disabled={savingMark}>
            {savingMark ? '...' : isAr ? 'حفظ الدرجة' : 'Save Mark'}
          </Button>
        </form>
      </Modal>

      {/* Quick Behavior Note Modal */}
      <Modal
        open={Boolean(behaviorStudent)}
        title={
          behaviorStudent
            ? `${isAr ? 'ملاحظة سلوكية —' : 'Behavior Note —'} ${behaviorStudent.user.fullName}`
            : ''
        }
        onClose={() => setBehaviorStudent(null)}
      >
        <form onSubmit={submitQuickBehavior} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'النقاط (+/-)' : 'Points (+/-)'}
              </label>
              <Input
                type="number"
                required
                value={behaviorPoints}
                onChange={(e) => setBehaviorPoints(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'التصنيف' : 'Category'}
              </label>
              <Input
                required
                value={behaviorCategory}
                onChange={(e) => setBehaviorCategory(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'الملاحظة' : 'Note'}
            </label>
            <Input
              required
              placeholder={isAr ? 'اكتب الملاحظة هنا...' : 'Enter note...'}
              value={behaviorNote}
              onChange={(e) => setBehaviorNote(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" className="w-full" disabled={savingBehavior}>
            {savingBehavior ? '...' : isAr ? 'حفظ الملاحظة' : 'Save Note'}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
