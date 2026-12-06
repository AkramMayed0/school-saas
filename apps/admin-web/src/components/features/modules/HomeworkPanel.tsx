'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  computeSubjectCumulativeSummary,
  DEFAULT_GRADING_CONFIG,
  GradingPeriodConfig,
  SchoolGradingConfig,
} from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { exportToCsv } from '@/lib/csv';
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

interface SubmissionItem {
  id: string;
  content: string;
  grade?: number | null;
  feedback?: string | null;
  submittedAt: string;
  studentProfile: {
    id: string;
    academicCode?: string;
    user: { fullName: string };
  };
}

interface HomeworkItem {
  id: string;
  title: string;
  description: string;
  dueDate?: string | null;
  createdAt: string;
  _count: { submissions: number };
  submissions: SubmissionItem[];
}

interface ExamGradeItem {
  id: string;
  subjectName: string;
  term: string;
  score: string | number;
  maxScore: string | number;
  recordedByName?: string | null;
  createdAt: string;
  studentProfile: {
    id: string;
    academicCode?: string;
    user: { fullName: string };
  };
}

const SUBJECT_PRESETS_AR = [
  'الرياضيات',
  'لغتي العربية',
  'العلوم',
  'اللغة الإنجليزية',
  'التربية الإسلامية',
  'الاجتماعيات',
  'الحاسب الآلي',
];

export function HomeworkPanel({
  schoolId,
  classrooms,
  students = [],
  canCustomizeGrading = false,
  locale,
}: {
  schoolId: string;
  classrooms: { id: string; name: string; grade: { name: string } }[];
  students?: {
    id: string;
    academicCode?: string;
    user: { fullName: string };
    classroom?: { id?: string; name: string; grade?: { name: string } } | null;
  }[];
  canCustomizeGrading?: boolean;
  locale: Locale;
}) {
  const isAr = locale === 'ar';
  const [classroomId, setClassroomId] = useState(classrooms[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'homework' | 'grades'>('homework');

  const [items, setItems] = useState<HomeworkItem[]>([]);
  const [grades, setGrades] = useState<ExamGradeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Create / Edit Homework Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [editingHw, setEditingHw] = useState<HomeworkItem | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [savingHw, setSavingHw] = useState(false);

  // Edit Grade Modal
  const [editingGrade, setEditingGrade] = useState<ExamGradeItem | null>(null);
  const [editGradeSubject, setEditGradeSubject] = useState('');
  const [editGradeTerm, setEditGradeTerm] = useState('');
  const [editGradeScore, setEditGradeScore] = useState('');
  const [editGradeMax, setEditGradeMax] = useState('');
  const [savingEditGrade, setSavingEditGrade] = useState(false);

  // Submissions & Grading Modal
  const [selectedHwId, setSelectedHwId] = useState<string | null>(null);
  const [subDrafts, setSubDrafts] = useState<
    Record<string, { grade: string; feedback: string }>
  >({});
  const [gradingSubId, setGradingSubId] = useState<string | null>(null);

  // Grading Config & Teacher Scoping
  const [gradingConfig, setGradingConfig] = useState<SchoolGradingConfig>(
    DEFAULT_GRADING_CONFIG,
  );
  const [schoolSubjects, setSchoolSubjects] = useState<string[]>([]);
  const [teacherSubjectsByClassroom, setTeacherSubjectsByClassroom] = useState<
    Record<string, string[] | null>
  >({});
  const [gradeViewMode, setGradeViewMode] = useState<'matrix' | 'records'>('matrix');
  const [matrixSubject, setMatrixSubject] = useState('');
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [draftConfig, setDraftConfig] = useState<SchoolGradingConfig>(
    DEFAULT_GRADING_CONFIG,
  );
  const [savingConfig, setSavingConfig] = useState(false);

  // Bulk Grades Entry State
  const [bulkOpen, setBulkOpen] = useState(false);
  const [subjectName, setSubjectName] = useState(SUBJECT_PRESETS_AR[0]);
  const [term, setTerm] = useState(DEFAULT_GRADING_CONFIG.periods[0].labelAr);
  const [maxScore, setMaxScore] = useState(
    String(DEFAULT_GRADING_CONFIG.periods[0].maxScore),
  );
  const [bulkScores, setBulkScores] = useState<Record<string, string>>({});
  const [savingGrades, setSavingGrades] = useState(false);
  const [gradeSearch, setGradeSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');

  const selectedClassroom = useMemo(
    () => classrooms.find((c) => c.id === classroomId),
    [classrooms, classroomId],
  );

  const classStudents = useMemo(() => {
    if (!selectedClassroom) return [];
    return students.filter(
      (s) =>
        s.classroom?.id === selectedClassroom.id ||
        s.classroom?.name === selectedClassroom.name,
    );
  }, [students, selectedClassroom]);

  const selectedHw = useMemo(
    () => items.find((h) => h.id === selectedHwId) ?? null,
    [items, selectedHwId],
  );

  const load = useCallback(async () => {
    if (!classroomId) return;
    setLoading(true);
    setError('');
    try {
      const [hwList, gradeList, cfgRes] = await Promise.all([
        apiFetch<HomeworkItem[]>(`/homework/classroom/${classroomId}`, { schoolId }),
        apiFetch<ExamGradeItem[]>(`/homework/grades/classroom/${classroomId}`, { schoolId }),
        apiFetch<{
          config: SchoolGradingConfig;
          subjects: string[];
          teacherSubjectsByClassroom: Record<string, string[] | null>;
        }>('/homework/grading-config', { schoolId }),
      ]);
      setItems(hwList);
      setGrades(gradeList);
      if (cfgRes?.config) {
        setGradingConfig(cfgRes.config);
      }
      setSchoolSubjects(cfgRes?.subjects ?? []);
      setTeacherSubjectsByClassroom(cfgRes?.teacherSubjectsByClassroom ?? {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load homework and grades');
    } finally {
      setLoading(false);
    }
  }, [classroomId, schoolId]);

  useEffect(() => {
    load();
  }, [load]);

  // Initialize submission grade drafts when opening a homework modal
  useEffect(() => {
    if (!selectedHw) return;
    const next: Record<string, { grade: string; feedback: string }> = {};
    for (const sub of selectedHw.submissions) {
      next[sub.id] = {
        grade: sub.grade !== null && sub.grade !== undefined ? String(sub.grade) : '',
        feedback: sub.feedback ?? '',
      };
    }
    setSubDrafts(next);
  }, [selectedHw]);

  // Pre-fill bulk scores when opening modal or changing subject/term
  useEffect(() => {
    if (!bulkOpen) return;
    const next: Record<string, string> = {};
    for (const st of classStudents) {
      const existing = grades.find(
        (g) =>
          g.studentProfile.id === st.id &&
          g.subjectName === subjectName &&
          g.term === term,
      );
      if (existing) {
        next[st.id] = String(existing.score);
      }
    }
    setBulkScores(next);
  }, [bulkOpen, subjectName, term, classStudents, grades]);

  const hwStats = useMemo(() => {
    const totalHw = items.length;
    const totalSubmissions = items.reduce((s, h) => s + h._count.submissions, 0);
    const pendingGrading = items.reduce(
      (s, h) =>
        s +
        h.submissions.filter((sub) => sub.grade === null || sub.grade === undefined).length,
      0,
    );
    return { totalHw, totalSubmissions, pendingGrading };
  }, [items]);

  const distinctSubjects = useMemo(() => {
    const allowed = teacherSubjectsByClassroom[classroomId];
    if (Array.isArray(allowed)) {
      return allowed;
    }
    const set = new Set<string>(schoolSubjects);
    grades.forEach((g) => set.add(g.subjectName));
    if (set.size === 0) {
      SUBJECT_PRESETS_AR.forEach((s) => set.add(s));
    }
    return Array.from(set);
  }, [teacherSubjectsByClassroom, classroomId, schoolSubjects, grades]);

  const enabledPeriods = useMemo(
    () => gradingConfig.periods.filter((p) => p.enabled),
    [gradingConfig],
  );

  useEffect(() => {
    if (distinctSubjects.length > 0) {
      if (!distinctSubjects.includes(subjectName)) {
        setSubjectName(distinctSubjects[0]);
      }
      if (!matrixSubject || !distinctSubjects.includes(matrixSubject)) {
        setMatrixSubject(distinctSubjects[0]);
      }
    }
  }, [distinctSubjects, subjectName, matrixSubject]);

  useEffect(() => {
    const matched = enabledPeriods.find(
      (p) => p.labelAr === term || p.labelEn === term,
    );
    if (!matched && enabledPeriods[0]) {
      setTerm(isAr ? enabledPeriods[0].labelAr : enabledPeriods[0].labelEn);
      setMaxScore(String(enabledPeriods[0].maxScore));
    }
  }, [enabledPeriods, term, isAr]);

  const matrixRows = useMemo(() => {
    const targetSubject = matrixSubject || distinctSubjects[0] || '';
    const q = gradeSearch.trim().toLowerCase();
    return classStudents
      .filter((st) =>
        q ? st.user.fullName.toLowerCase().includes(q) : true,
      )
      .map((st) => {
        const stGrades = grades.filter(
          (g) =>
            g.studentProfile.id === st.id &&
            g.subjectName === targetSubject,
        );
        const summary = computeSubjectCumulativeSummary(
          stGrades.map((g) => ({
            term: g.term,
            score: Number(g.score),
            maxScore: Number(g.maxScore),
          })),
          gradingConfig,
        );
        return { student: st, summary };
      });
  }, [classStudents, grades, matrixSubject, distinctSubjects, gradeSearch, gradingConfig]);

  const filteredGrades = useMemo(() => {
    return grades.filter((g) => {
      if (subjectFilter && g.subjectName !== subjectFilter) return false;
      if (
        gradeSearch.trim() &&
        !g.studentProfile.user.fullName
          .toLowerCase()
          .includes(gradeSearch.trim().toLowerCase()) &&
        !g.subjectName.toLowerCase().includes(gradeSearch.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [grades, subjectFilter, gradeSearch]);

  function openCreateHomework() {
    setEditingHw(null);
    setTitle('');
    setDescription('');
    setDueDate('');
    setCreateOpen(true);
  }

  function openEditHomework(hw: HomeworkItem) {
    setEditingHw(hw);
    setTitle(hw.title);
    setDescription(hw.description);
    setDueDate(hw.dueDate ? hw.dueDate.slice(0, 10) : '');
    setCreateOpen(true);
  }

  async function saveHomeworkForm(e: React.FormEvent) {
    e.preventDefault();
    if (!classroomId) return;
    setSavingHw(true);
    try {
      if (editingHw) {
        await apiFetch(`/homework/${editingHw.id}`, {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({
            title,
            description,
            dueDate: dueDate ? new Date(`${dueDate}T23:59:00`).toISOString() : null,
          }),
        });
        toast.success(isAr ? 'تم تعديل الواجب بنجاح' : 'Homework updated');
      } else {
        await apiFetch('/homework', {
          method: 'POST',
          schoolId,
          body: JSON.stringify({
            classroomId,
            title,
            description,
            dueDate: dueDate ? new Date(`${dueDate}T23:59:00`).toISOString() : undefined,
          }),
        });
        toast.success(isAr ? 'تم إسناد الواجب للفصل بنجاح' : 'Homework assigned');
      }
      setTitle('');
      setDescription('');
      setDueDate('');
      setEditingHw(null);
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save homework');
    } finally {
      setSavingHw(false);
    }
  }

  async function removeHomework(id: string) {
    try {
      await apiFetch(`/homework/${id}`, { method: 'DELETE', schoolId });
      toast.success(isAr ? 'تم حذف الواجب' : 'Homework deleted');
      if (selectedHwId === id) setSelectedHwId(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete homework');
    }
  }

  async function saveSubmissionGrade(submissionId: string) {
    const draft = subDrafts[submissionId];
    if (!draft || draft.grade === '') {
      toast.error(isAr ? 'أدخل الدرجة أولاً' : 'Enter a grade first');
      return;
    }
    setGradingSubId(submissionId);
    try {
      await apiFetch(`/homework/submissions/${submissionId}/grade`, {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({
          grade: Number(draft.grade),
          feedback: draft.feedback.trim() || undefined,
        }),
      });
      toast.success(isAr ? 'تم حفظ تقييم التسليم' : 'Submission graded');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to grade submission');
    } finally {
      setGradingSubId(null);
    }
  }

  async function saveBulkGrades(e: React.FormEvent) {
    e.preventDefault();
    const entries = classStudents
      .map((st) => ({
        studentProfileId: st.id,
        raw: bulkScores[st.id]?.trim() ?? '',
      }))
      .filter((x) => x.raw !== '');

    if (entries.length === 0) {
      toast.error(isAr ? 'أدخل درجة طالب واحد على الأقل' : 'Enter at least one score');
      return;
    }

    const max = Number(maxScore) || 100;
    setSavingGrades(true);
    try {
      await Promise.all(
        entries.map((entry) =>
          apiFetch('/homework/grades', {
            method: 'POST',
            schoolId,
            body: JSON.stringify({
              studentProfileId: entry.studentProfileId,
              subjectName,
              term,
              score: Number(entry.raw),
              maxScore: max,
            }),
          }),
        ),
      );
      toast.success(
        isAr
          ? `تم رصد درجات ${entries.length} طالب في ${subjectName}`
          : `Recorded ${entries.length} grades for ${subjectName}`,
      );
      setBulkScores({});
      setBulkOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save grades');
    } finally {
      setSavingGrades(false);
    }
  }

  function openEditGrade(g: ExamGradeItem) {
    setEditingGrade(g);
    setEditGradeSubject(g.subjectName);
    setEditGradeTerm(g.term);
    setEditGradeScore(String(g.score));
    setEditGradeMax(String(g.maxScore));
  }

  async function saveEditedGrade(e: React.FormEvent) {
    e.preventDefault();
    if (!editingGrade) return;
    setSavingEditGrade(true);
    try {
      await apiFetch(`/homework/grades/${editingGrade.id}`, {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({
          subjectName: editGradeSubject,
          term: editGradeTerm,
          score: Number(editGradeScore),
          maxScore: Number(editGradeMax),
        }),
      });
      toast.success(isAr ? 'تم تعديل الدرجة بنجاح' : 'Grade updated');
      setEditingGrade(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update grade');
    } finally {
      setSavingEditGrade(false);
    }
  }

  async function removeGrade(id: string) {
    try {
      await apiFetch(`/homework/grades/${id}`, { method: 'DELETE', schoolId });
      toast.success(isAr ? 'تم حذف الدرجة' : 'Grade deleted');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete grade');
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'الواجبات والدرجات' : 'Homework & Grades'}
        subtitle={
          isAr
            ? 'إسناد الواجبات ومتابعة تسليمات الطلاب ورصد درجات الاختبارات للفصل'
            : 'Assign homework, grade student submissions, and manage classroom exam scores'
        }
      />

      {/* Unified Top Control Bar */}
      <Surface className="p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-48 shrink-0">
            <Select value={classroomId} onChange={(e) => setClassroomId(e.target.value)}>
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade.name} — {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center rounded-[4px] border border-academic-border bg-academic-bg p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('homework')}
              className={`px-3 py-1 rounded-[3px] text-[12px] font-medium transition-colors ${
                activeTab === 'homework'
                  ? 'bg-academic-surface text-academic-primary shadow-2xs border border-academic-border/60'
                  : 'text-academic-muted hover:text-academic-text'
              }`}
            >
              {isAr ? 'الواجبات والتسليمات' : 'Homework'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('grades')}
              className={`px-3 py-1 rounded-[3px] text-[12px] font-medium transition-colors ${
                activeTab === 'grades'
                  ? 'bg-academic-surface text-academic-primary shadow-2xs border border-academic-border/60'
                  : 'text-academic-muted hover:text-academic-text'
              }`}
            >
              {isAr ? 'سجل الدرجات' : 'Gradebook'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'homework' ? (
            <>
              <Button type="button" size="sm" onClick={openCreateHomework}>
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'واجب جديد' : 'New Homework'}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={items.length === 0}
                onClick={() =>
                  exportToCsv(
                    `homework-${selectedClassroom?.name || 'class'}.csv`,
                    isAr
                      ? ['العنوان', 'التفاصيل', 'موعد التسليم', 'التسليمات']
                      : ['Title', 'Description', 'Due Date', 'Submissions'],
                    items.map((h) => [
                      h.title,
                      h.description,
                      h.dueDate ? h.dueDate.slice(0, 10) : '',
                      String(h._count.submissions),
                    ]),
                  )
                }
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'تصدير' : 'Export'}</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                onClick={() => setBulkOpen(true)}
                disabled={classStudents.length === 0 || distinctSubjects.length === 0}
              >
                <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'رصد درجات الفصل' : 'Bulk Grade Entry'}</span>
              </Button>
              {canCustomizeGrading && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setDraftConfig(JSON.parse(JSON.stringify(gradingConfig)));
                    setConfigModalOpen(true);
                  }}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isAr ? 'تخصيص نظام الدرجات' : 'Customize Grading'}</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={filteredGrades.length === 0}
                onClick={() =>
                  exportToCsv(
                    `grades-${selectedClassroom?.name || 'class'}.csv`,
                    isAr
                      ? ['الطالب', 'المادة', 'الفترة', 'الدرجة', 'العظمى', 'النسبة', 'المعلم']
                      : ['Student', 'Subject', 'Term', 'Score', 'Max', 'Percent', 'Teacher'],
                    filteredGrades.map((g) => {
                      const pct = Math.round((Number(g.score) / Number(g.maxScore || 1)) * 100);
                      return [
                        g.studentProfile.user.fullName,
                        g.subjectName,
                        g.term,
                        String(g.score),
                        String(g.maxScore),
                        `${pct}%`,
                        g.recordedByName ?? '',
                      ];
                    }),
                  )
                }
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'تصدير' : 'Export'}</span>
              </Button>
            </>
          )}
        </div>
      </Surface>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingState />
      ) : activeTab === 'homework' ? (
        <div className="space-y-3">
          {/* Homework KPI Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <Surface className="p-3 flex items-center justify-between">
              <div>
                <span className="block text-[11px] text-academic-muted">
                  {isAr ? 'الواجبات المسندة' : 'Assigned'}
                </span>
                <span className="text-[18px] font-bold font-mono text-academic-text">
                  {hwStats.totalHw}
                </span>
              </div>
              <BookOpen className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
            </Surface>
            <Surface className="p-3 flex items-center justify-between">
              <div>
                <span className="block text-[11px] text-academic-muted">
                  {isAr ? 'إجمالي التسليمات' : 'Submissions'}
                </span>
                <span className="text-[18px] font-bold font-mono text-emerald-800">
                  {hwStats.totalSubmissions}
                </span>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-700" strokeWidth={1.75} />
            </Surface>
            <Surface className="p-3 flex items-center justify-between">
              <div>
                <span className="block text-[11px] text-academic-muted">
                  {isAr ? 'بانتظار التصحيح' : 'Pending Review'}
                </span>
                <span className="text-[18px] font-bold font-mono text-amber-800">
                  {hwStats.pendingGrading}
                </span>
              </div>
              <Award className="w-4 h-4 text-amber-700" strokeWidth={1.75} />
            </Surface>
          </div>

          {items.length === 0 ? (
            <EmptyState
              title={isAr ? 'لا توجد واجبات لهذا الفصل' : 'No homework assigned'}
              description={
                isAr
                  ? 'اضغط على "واجب جديد" لإسناد أول واجب لطلاب هذا الفصل.'
                  : 'Click "New Homework" to assign homework to this classroom.'
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {items.map((h) => {
                const gradedCount = h.submissions.filter(
                  (s) => s.grade !== null && s.grade !== undefined,
                ).length;
                const totalSt = classStudents.length;
                const dueLabel = h.dueDate ? h.dueDate.slice(0, 10) : null;
                const isOverdue =
                  dueLabel !== null && dueLabel < new Date().toISOString().slice(0, 10);

                return (
                  <Surface key={h.id} className="p-3.5 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[14px] font-semibold text-academic-text leading-snug">
                          {h.title}
                        </h3>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditHomework(h)}
                            className="p-1 rounded-[4px] text-academic-muted hover:text-academic-primary hover:bg-academic-selected transition-colors"
                            title={isAr ? 'تعديل الواجب' : 'Edit homework'}
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeHomework(h.id)}
                            className="p-1 rounded-[4px] text-academic-muted hover:text-red-600 hover:bg-red-50 transition-colors"
                            title={isAr ? 'حذف الواجب' : 'Delete homework'}
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                      <p className="text-[12px] text-academic-muted line-clamp-2">
                        {h.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-academic-border">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {dueLabel && (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-[4px] border ${
                              isOverdue
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-academic-bg text-academic-muted border-academic-border'
                            }`}
                          >
                            <Calendar className="w-3 h-3" strokeWidth={1.75} />
                            <span>{dueLabel}</span>
                          </span>
                        )}
                        <Badge tone={h._count.submissions > 0 ? 'primary' : 'neutral'}>
                          {isAr
                            ? `${h._count.submissions}${totalSt > 0 ? ` / ${totalSt}` : ''} تسليم`
                            : `${h._count.submissions} submitted`}
                        </Badge>
                        {h._count.submissions > 0 && (
                          <span className="text-[11px] text-academic-muted">
                            ({gradedCount} {isAr ? 'مُصحح' : 'graded'})
                          </span>
                        )}
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setSelectedHwId(h.id)}
                      >
                        {isAr ? 'التسليمات والتصحيح' : 'Review & Grade'}
                      </Button>
                    </div>
                  </Surface>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: Gradebook */
        <div className="space-y-3">
          {/* Filter & View Switch Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search
                  className="w-3.5 h-3.5 text-academic-muted absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none"
                  strokeWidth={1.75}
                />
                <Input
                  placeholder={isAr ? 'بحث باسم الطالب أو المادة...' : 'Search student or subject...'}
                  value={gradeSearch}
                  onChange={(e) => setGradeSearch(e.target.value)}
                  className="ps-8 h-8 text-[12px]"
                />
              </div>
              {gradeViewMode === 'matrix' ? (
                <div className="w-48">
                  <Select
                    value={matrixSubject}
                    onChange={(e) => setMatrixSubject(e.target.value)}
                  >
                    {distinctSubjects.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : (
                distinctSubjects.length > 0 && (
                  <div className="w-44">
                    <Select
                      value={subjectFilter}
                      onChange={(e) => setSubjectFilter(e.target.value)}
                    >
                      <option value="">{isAr ? 'كل المواد' : 'All Subjects'}</option>
                      {distinctSubjects.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </Select>
                  </div>
                )
              )}
            </div>

            <div className="flex items-center gap-1 rounded-[4px] border border-academic-border bg-academic-surface p-0.5">
              <button
                type="button"
                onClick={() => setGradeViewMode('matrix')}
                className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors ${
                  gradeViewMode === 'matrix'
                    ? 'bg-academic-selected text-academic-primary'
                    : 'text-academic-muted hover:text-academic-text'
                }`}
              >
                {isAr ? 'الجدول التراكمي' : 'Cumulative Matrix'}
              </button>
              <button
                type="button"
                onClick={() => setGradeViewMode('records')}
                className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors ${
                  gradeViewMode === 'records'
                    ? 'bg-academic-selected text-academic-primary'
                    : 'text-academic-muted hover:text-academic-text'
                }`}
              >
                {isAr ? 'السجل التفصيلي' : 'All Records'}
              </button>
            </div>
          </div>

          {gradeViewMode === 'matrix' ? (
            distinctSubjects.length === 0 ? (
              <EmptyState
                title={isAr ? 'لا توجد مواد مسندة لك في هذا الفصل' : 'No subjects assigned in this classroom'}
                description={
                  isAr
                    ? 'تأكد من إسناد المادة لك في الجدول الدراسي لهذا الفصل.'
                    : 'Assign a subject to this teacher in the timetable to manage grades.'
                }
              />
            ) : matrixRows.length === 0 ? (
              <EmptyState
                title={isAr ? 'لا يوجد طلاب في هذا الفصل' : 'No students in this classroom'}
                description={isAr ? 'أضف طلاباً للفصل أولاً.' : 'Add students to this classroom first.'}
              />
            ) : (
              <Surface className="overflow-x-auto">
                <table className="w-full text-[12px] text-start border-collapse">
                  <thead>
                    <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted">
                      <th className="py-2.5 px-3 text-start sticky start-0 bg-academic-surface">
                        {isAr ? 'الطالب' : 'Student'}
                      </th>
                      {enabledPeriods.map((p) => (
                        <th key={p.id} className="py-2.5 px-2 text-center whitespace-nowrap">
                          <div>{isAr ? p.labelAr : p.labelEn}</div>
                          <div className="text-[10px] font-mono opacity-75">
                            /{p.maxScore} ({p.weight}%)
                          </div>
                        </th>
                      ))}
                      <th className="py-2.5 px-2.5 text-center whitespace-nowrap bg-academic-selected/40 text-academic-primary">
                        {isAr ? 'محصلة النصفي' : 'Midterm Total'}
                      </th>
                      <th className="py-2.5 px-2.5 text-center whitespace-nowrap bg-academic-selected/70 text-academic-primary">
                        {isAr ? 'المحصلة النهائية' : 'Final Total'}
                      </th>
                      <th className="py-2.5 px-2.5 text-center whitespace-nowrap">
                        {isAr ? 'التقدير' : 'Grade'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-academic-border">
                    {matrixRows.map(({ student, summary }) => (
                      <tr key={student.id} className="hover:bg-academic-bg/50">
                        <td className="py-2 px-3 font-medium whitespace-nowrap sticky start-0 bg-academic-surface">
                          {student.user.fullName}
                        </td>
                        {summary.periods.map((pr) => (
                          <td key={pr.periodId} className="py-2 px-2 text-center font-mono">
                            {pr.rawScore !== null ? (
                              <span className="font-semibold text-academic-text">
                                {pr.rawScore}
                              </span>
                            ) : (
                              <span className="text-academic-muted/60">—</span>
                            )}
                          </td>
                        ))}
                        <td className="py-2 px-2.5 text-center font-mono font-semibold bg-academic-selected/30 text-academic-primary">
                          {summary.term1Cumulative !== null ? `${summary.term1Cumulative}%` : '—'}
                        </td>
                        <td className="py-2 px-2.5 text-center font-mono font-bold bg-academic-selected/50 text-academic-primary">
                          {summary.finalCumulative !== null ? `${summary.finalCumulative}%` : '—'}
                        </td>
                        <td className="py-2 px-2.5 text-center whitespace-nowrap">
                          <Badge
                            tone={
                              summary.passed === null
                                ? 'neutral'
                                : summary.passed
                                  ? 'primary'
                                  : 'danger'
                            }
                          >
                            {summary.letter} · {isAr ? summary.labelAr : summary.labelEn}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Surface>
            )
          ) : filteredGrades.length === 0 ? (
            <EmptyState
              title={isAr ? 'لا توجد درجات مسجلة لهذا الفصل' : 'No grades recorded'}
              description={
                isAr
                  ? 'اضغط على "رصد درجات الفصل" لإدخال درجات الطلاب بسهولة.'
                  : 'Click "Bulk Grade Entry" to record exam scores.'
              }
            />
          ) : (
            <Surface className="overflow-x-auto">
              <table className="w-full text-[13px] text-start border-collapse">
                <thead>
                  <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الطالب' : 'Student'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المادة' : 'Subject'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الفترة' : 'Term'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المعلم' : 'Teacher'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الدرجة' : 'Score'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'التقدير' : 'Result'}</th>
                    <th className="py-2.5 px-3 text-end">{isAr ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-academic-border">
                  {filteredGrades.map((g) => {
                    const pct = Math.round(
                      (Number(g.score) / Number(g.maxScore || 1)) * 100,
                    );
                    const pctCls =
                      pct >= 85
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : pct >= 60
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-red-50 text-red-700 border-red-200';
                    return (
                      <tr key={g.id} className="hover:bg-academic-bg/50">
                        <td className="py-2.5 px-3 font-medium">
                          {g.studentProfile.user.fullName}
                        </td>
                        <td className="py-2.5 px-3">{g.subjectName}</td>
                        <td className="py-2.5 px-3 text-academic-muted text-[12px]">{g.term}</td>
                        <td className="py-2.5 px-3 text-academic-muted text-[12px]">
                          {g.recordedByName || '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-academic-primary">
                          {g.score} / {g.maxScore}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-[4px] border font-mono text-[11px] font-semibold ${pctCls}`}
                          >
                            {pct}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-end">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditGrade(g)}
                              className="p-1 rounded-[4px] text-academic-muted hover:text-academic-primary hover:bg-academic-selected transition-colors"
                              title={isAr ? 'تعديل' : 'Edit'}
                            >
                              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeGrade(g.id)}
                              className="p-1 rounded-[4px] text-academic-muted hover:text-red-600 hover:bg-red-50 transition-colors"
                              title={isAr ? 'حذف' : 'Delete'}
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Surface>
          )}
        </div>
      )}

      {/* Create / Edit Homework Modal */}
      <Modal
        open={createOpen}
        title={
          editingHw
            ? isAr
              ? 'تعديل الواجب'
              : 'Edit Homework'
            : isAr
              ? 'إسناد واجب جديد'
              : 'Assign New Homework'
        }
        onClose={() => {
          setCreateOpen(false);
          setEditingHw(null);
        }}
      >
        <form onSubmit={saveHomeworkForm} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'عنوان الواجب' : 'Title'}
            </label>
            <Input
              required
              placeholder={isAr ? 'مثال: حل تمارين الوحدة الثالثة' : 'Homework title'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'آخر موعد للتسليم (اختياري)' : 'Due Date (optional)'}
            </label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'التعليمات والتفاصيل' : 'Instructions'}
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={isAr ? 'اكتب تفاصيل الواجب والصفحات المطلوبة...' : 'Instructions...'}
              className="w-full rounded-[4px] border border-academic-border bg-academic-surface p-2.5 text-[12px] text-academic-text focus:border-academic-primary focus:outline-none"
            />
          </div>
          <Button type="submit" size="sm" disabled={savingHw} className="w-full">
            {savingHw
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : editingHw
                ? isAr
                  ? 'حفظ التعديلات'
                  : 'Save Changes'
                : isAr
                  ? 'نشر الواجب للفصل'
                  : 'Assign Homework'}
          </Button>
        </form>
      </Modal>

      {/* Edit Grade Modal */}
      <Modal
        open={Boolean(editingGrade)}
        title={
          editingGrade
            ? isAr
              ? `تعديل درجة — ${editingGrade.studentProfile.user.fullName}`
              : `Edit Grade — ${editingGrade.studentProfile.user.fullName}`
            : ''
        }
        onClose={() => setEditingGrade(null)}
      >
        <form onSubmit={saveEditedGrade} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'المادة' : 'Subject'}
              </label>
              <Select
                value={editGradeSubject}
                onChange={(e) => setEditGradeSubject(e.target.value)}
              >
                {distinctSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                {!distinctSubjects.includes(editGradeSubject) && editGradeSubject && (
                  <option value={editGradeSubject}>{editGradeSubject}</option>
                )}
              </Select>
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الفترة' : 'Term'}
              </label>
              <Select
                value={editGradeTerm}
                onChange={(e) => setEditGradeTerm(e.target.value)}
              >
                {enabledPeriods.map((p) => {
                  const label = isAr ? p.labelAr : p.labelEn;
                  return (
                    <option key={p.id} value={label}>
                      {label}
                    </option>
                  );
                })}
                {!enabledPeriods.some(
                  (p) => p.labelAr === editGradeTerm || p.labelEn === editGradeTerm,
                ) &&
                  editGradeTerm && <option value={editGradeTerm}>{editGradeTerm}</option>}
              </Select>
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الدرجة' : 'Score'}
              </label>
              <Input
                type="number"
                step="0.5"
                min="0"
                required
                value={editGradeScore}
                onChange={(e) => setEditGradeScore(e.target.value)}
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
                value={editGradeMax}
                onChange={(e) => setEditGradeMax(e.target.value)}
              />
            </div>
          </div>
          <Button type="submit" size="sm" disabled={savingEditGrade} className="w-full">
            {savingEditGrade
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : isAr
                ? 'حفظ التعديلات'
                : 'Save Changes'}
          </Button>
        </form>
      </Modal>

      {/* Submissions & Grading Modal */}
      <Modal
        open={Boolean(selectedHw)}
        title={
          selectedHw
            ? isAr
              ? `تسليمات: ${selectedHw.title}`
              : `Submissions: ${selectedHw.title}`
            : ''
        }
        onClose={() => setSelectedHwId(null)}
      >
        {selectedHw && (
          <div className="space-y-3">
            {selectedHw.submissions.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-academic-muted">
                {isAr
                  ? 'لم يقم أي طالب بتسليم هذا الواجب بعد.'
                  : 'No student submissions yet.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pe-1">
                {selectedHw.submissions.map((sub) => {
                  const draft = subDrafts[sub.id] ?? { grade: '', feedback: '' };
                  return (
                    <Surface key={sub.id} className="p-3 space-y-2 bg-academic-bg/40">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[13px] font-semibold">
                            {sub.studentProfile.user.fullName}
                          </span>
                          {sub.studentProfile.academicCode && (
                            <span className="text-[11px] font-mono text-academic-muted ms-2">
                              {sub.studentProfile.academicCode}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-academic-muted">
                          {sub.submittedAt.slice(0, 10)}
                        </span>
                      </div>

                      <p className="text-[12px] bg-academic-surface p-2 rounded-[4px] border border-academic-border">
                        {sub.content}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Input
                          type="number"
                          step="0.5"
                          placeholder={isAr ? 'الدرجة' : 'Grade'}
                          value={draft.grade}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, grade: e.target.value },
                            }))
                          }
                          className="w-24 h-8 text-[12px] font-mono"
                        />
                        <Input
                          placeholder={isAr ? 'ملاحظة للطالب...' : 'Feedback...'}
                          value={draft.feedback}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, feedback: e.target.value },
                            }))
                          }
                          className="flex-1 min-w-[140px] h-8 text-[12px]"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={gradingSubId === sub.id}
                          onClick={() => saveSubmissionGrade(sub.id)}
                        >
                          {gradingSubId === sub.id
                            ? '...'
                            : isAr
                              ? 'حفظ'
                              : 'Save'}
                        </Button>
                      </div>
                    </Surface>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Bulk Grade Entry Modal */}
      <Modal
        open={bulkOpen}
        title={isAr ? 'رصد درجات جماعي للفصل' : 'Bulk Classroom Grade Entry'}
        onClose={() => setBulkOpen(false)}
      >
        <form onSubmit={saveBulkGrades} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-academic-muted mb-1">
                {isAr ? 'المادة' : 'Subject'}
              </label>
              <Select value={subjectName} onChange={(e) => setSubjectName(e.target.value)}>
                {distinctSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-academic-muted mb-1">
                {isAr ? 'الفترة / الاختبار' : 'Term / Exam'}
              </label>
              <Select
                value={term}
                onChange={(e) => {
                  const nextTerm = e.target.value;
                  setTerm(nextTerm);
                  const found = enabledPeriods.find(
                    (p) => (isAr ? p.labelAr : p.labelEn) === nextTerm,
                  );
                  if (found) setMaxScore(String(found.maxScore));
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
            <div>
              <label className="block text-[11px] font-medium text-academic-muted mb-1">
                {isAr ? 'الدرجة العظمى' : 'Max Score'}
              </label>
              <Input
                type="number"
                min="1"
                required
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
              />
            </div>
          </div>

          <div className="divide-y divide-academic-border border border-academic-border rounded-[4px] bg-academic-bg/30 max-h-64 overflow-y-auto">
            {classStudents.map((st, idx) => (
              <div
                key={st.id}
                className="px-3 py-2 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-[3px] bg-academic-surface border border-academic-border text-[10px] font-mono text-academic-muted flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-[12px] font-medium truncate">
                    {st.user.fullName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Input
                    type="number"
                    step="0.5"
                    min="0"
                    max={maxScore}
                    placeholder="—"
                    value={bulkScores[st.id] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setBulkScores((prev) => ({ ...prev, [st.id]: '' }));
                        return;
                      }
                      const num = Number(val);
                      const max = Number(maxScore) || 100;
                      const clamped =
                        Number.isNaN(num) ? '' : num < 0 ? '0' : num > max ? String(max) : val;
                      setBulkScores((prev) => ({
                        ...prev,
                        [st.id]: clamped,
                      }));
                    }}
                    className="w-20 h-8 text-center font-mono text-[12px]"
                  />
                  <span className="text-[11px] font-mono text-academic-muted">
                    / {maxScore}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <Button type="submit" size="sm" disabled={savingGrades} className="w-full">
            {savingGrades
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : isAr
                ? 'حفظ الدرجات للجميع'
                : 'Save All Grades'}
          </Button>
        </form>
      </Modal>

      {/* Customize School Grading System Modal */}
      <Modal
        open={configModalOpen}
        title={isAr ? 'تخصيص نظام الدرجات والأوزان' : 'Customize Grading System & Weights'}
        onClose={() => setConfigModalOpen(false)}
      >
        <div className="space-y-4 max-h-[75vh] overflow-y-auto pe-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-2.5 rounded-[4px] border border-academic-border bg-academic-bg/40 text-[12px]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draftConfig.carryPreviousMonthsToMidterm}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    carryPreviousMonthsToMidterm: e.target.checked,
                  }))
                }
              />
              <span>
                {isAr
                  ? 'تأثير درجات الشهور السابقة على محصلة النصفي'
                  : 'Previous months affect Midterm Total'}
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draftConfig.carryPreviousMonthsToFinal}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    carryPreviousMonthsToFinal: e.target.checked,
                  }))
                }
              />
              <span>
                {isAr
                  ? 'تأثير درجات الشهور والنصفي على المحصلة النهائية'
                  : 'Previous months & Midterm affect Final Total'}
              </span>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-academic-muted">
                {isAr ? 'درجة النجاح (%):' : 'Passing Score (%):'}
              </span>
              <Input
                type="number"
                min="0"
                max="100"
                value={draftConfig.passingScore}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    passingScore: Number(e.target.value) || 0,
                  }))
                }
                className="w-20 h-7 text-center font-mono text-[12px]"
              />
            </div>
            <div className="flex items-center justify-end">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  setDraftConfig(JSON.parse(JSON.stringify(DEFAULT_GRADING_CONFIG)))
                }
              >
                {isAr ? 'استعادة الافتراضي (3 شهور + نصفي + 3 شهور + نهائي)' : 'Reset Default'}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-semibold text-academic-text">
                {isAr ? 'الفترات والاختبارات' : 'Grading Periods & Exams'}
              </p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    periods: [
                      ...prev.periods,
                      {
                        id: `custom_${Date.now()}`,
                        labelAr: `فترة جديدة ${prev.periods.length + 1}`,
                        labelEn: `Period ${prev.periods.length + 1}`,
                        termGroup: 'TERM_2',
                        maxScore: 100,
                        weight: 10,
                        isExam: false,
                        enabled: true,
                      } satisfies GradingPeriodConfig,
                    ],
                  }))
                }
              >
                <Plus className="w-3 h-3" strokeWidth={1.75} />
                <span>{isAr ? 'إضافة فترة' : 'Add Period'}</span>
              </Button>
            </div>

            <div className="space-y-1.5">
              {draftConfig.periods.map((p, idx) => (
                <div
                  key={p.id}
                  className="p-2 rounded-[4px] border border-academic-border bg-academic-surface grid grid-cols-12 gap-1.5 items-center text-[11px]"
                >
                  <div className="col-span-4">
                    <Input
                      value={isAr ? p.labelAr : p.labelEn}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftConfig((prev) => ({
                          ...prev,
                          periods: prev.periods.map((item, i) =>
                            i === idx
                              ? isAr
                                ? { ...item, labelAr: val }
                                : { ...item, labelEn: val }
                              : item,
                          ),
                        }));
                      }}
                      className="h-7 text-[11px]"
                    />
                  </div>
                  <div className="col-span-3">
                    <Select
                      value={p.termGroup}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          periods: prev.periods.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  termGroup: e.target.value as 'TERM_1' | 'TERM_2',
                                }
                              : item,
                          ),
                        }))
                      }
                      className="h-7 text-[11px]"
                    >
                      <option value="TERM_1">{isAr ? 'النصف 1' : 'Term 1'}</option>
                      <option value="TERM_2">{isAr ? 'النصف 2' : 'Term 2'}</option>
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="1"
                      title={isAr ? 'الدرجة العظمى' : 'Max'}
                      value={p.maxScore}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          periods: prev.periods.map((item, i) =>
                            i === idx
                              ? { ...item, maxScore: Number(e.target.value) || 100 }
                              : item,
                          ),
                        }))
                      }
                      className="h-7 text-center font-mono text-[11px]"
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="0"
                      title={isAr ? 'الوزن %' : 'Weight %'}
                      value={p.weight}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          periods: prev.periods.map((item, i) =>
                            i === idx
                              ? { ...item, weight: Number(e.target.value) || 0 }
                              : item,
                          ),
                        }))
                      }
                      className="h-7 text-center font-mono text-[11px]"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          periods: prev.periods.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1 text-academic-muted hover:text-red-600"
                      title={isAr ? 'حذف' : 'Remove'}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            className="w-full"
            disabled={savingConfig}
            onClick={async () => {
              setSavingConfig(true);
              try {
                const res = await apiFetch<{ config: SchoolGradingConfig }>(
                  '/homework/grading-config',
                  {
                    method: 'PUT',
                    schoolId,
                    body: JSON.stringify(draftConfig),
                  },
                );
                setGradingConfig(res.config);
                setConfigModalOpen(false);
                toast.success(
                  isAr
                    ? 'تم حفظ نظام الدرجات وتحديث المحصلات'
                    : 'Grading configuration saved',
                );
              } catch (err) {
                toast.error(
                  err instanceof Error ? err.message : 'Failed to save grading config',
                );
              } finally {
                setSavingConfig(false);
              }
            }}
          >
            {savingConfig
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : isAr
                ? 'حفظ نظام الدرجات'
                : 'Save Grading System'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
