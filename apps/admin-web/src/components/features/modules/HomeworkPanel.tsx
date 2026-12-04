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
  Trash2,
} from 'lucide-react';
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
  'لغتي',
  'العلوم',
  'اللغة الإنجليزية',
  'الدراسات الإسلامية',
  'الاجتماعيات',
  'الحاسب الآلي',
];

const TERM_PRESETS_AR = [
  'الفترة الأولى',
  'الفترة الثانية',
  'اختبار نصفي',
  'اختبار نهائي',
];

export function HomeworkPanel({
  schoolId,
  classrooms,
  students = [],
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

  // Bulk Grades Entry State
  const [bulkOpen, setBulkOpen] = useState(false);
  const [subjectName, setSubjectName] = useState(SUBJECT_PRESETS_AR[0]);
  const [term, setTerm] = useState(TERM_PRESETS_AR[0]);
  const [maxScore, setMaxScore] = useState('20');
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
      const [hwList, gradeList] = await Promise.all([
        apiFetch<HomeworkItem[]>(`/homework/classroom/${classroomId}`, { schoolId }),
        apiFetch<ExamGradeItem[]>(`/homework/grades/classroom/${classroomId}`, { schoolId }),
      ]);
      setItems(hwList);
      setGrades(gradeList);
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
    const set = new Set<string>();
    grades.forEach((g) => set.add(g.subjectName));
    return Array.from(set);
  }, [grades]);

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
                disabled={classStudents.length === 0}
              >
                <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'رصد درجات الفصل' : 'Bulk Grade Entry'}</span>
              </Button>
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
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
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
            {distinctSubjects.length > 0 && (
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
            )}
          </div>

          {filteredGrades.length === 0 ? (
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
                {SUBJECT_PRESETS_AR.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                {!SUBJECT_PRESETS_AR.includes(editGradeSubject) && editGradeSubject && (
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
                {TERM_PRESETS_AR.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                {!TERM_PRESETS_AR.includes(editGradeTerm) && editGradeTerm && (
                  <option value={editGradeTerm}>{editGradeTerm}</option>
                )}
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
                {SUBJECT_PRESETS_AR.map((s) => (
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
              <Select value={term} onChange={(e) => setTerm(e.target.value)}>
                {TERM_PRESETS_AR.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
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
                    onChange={(e) =>
                      setBulkScores((prev) => ({
                        ...prev,
                        [st.id]: e.target.value,
                      }))
                    }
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
    </div>
  );
}
