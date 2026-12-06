'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  computeSubjectCumulativeSummary,
  DEFAULT_GRADING_CONFIG,
  GradingPeriodConfig,
  MonthlyComponentConfig,
  resolveGradeBand,
  SchoolGradingConfig,
} from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { exportToCsv } from '@/lib/csv';
import { Locale } from '@/lib/design-tokens';
import { openPrintDocument } from '@/lib/print';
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

interface StudentItem {
  id: string;
  academicCode?: string;
  user: { fullName: string };
  classroom?: { id?: string; name: string; grade?: { name: string } } | null;
}

export function GradesCertificatesPanel({
  schoolId,
  schoolName,
  classrooms,
  students = [],
  canCustomizeGrading = false,
  locale,
}: {
  schoolId: string;
  schoolName?: string;
  classrooms: { id: string; name: string; grade: { name: string } }[];
  students?: StudentItem[];
  canCustomizeGrading?: boolean;
  locale: Locale;
}) {
  const isAr = locale === 'ar';
  const [classroomId, setClassroomId] = useState(classrooms[0]?.id || '');
  const [subView, setSubView] = useState<'gradebook' | 'certificates' | 'settings'>(
    'gradebook',
  );

  const [grades, setGrades] = useState<ExamGradeItem[]>([]);
  const [gradingConfig, setGradingConfig] = useState<SchoolGradingConfig>(
    DEFAULT_GRADING_CONFIG,
  );
  const [draftConfig, setDraftConfig] = useState<SchoolGradingConfig>(
    DEFAULT_GRADING_CONFIG,
  );
  const [schoolSubjects, setSchoolSubjects] = useState<string[]>([]);
  const [teacherSubjectsByClassroom, setTeacherSubjectsByClassroom] = useState<
    Record<string, string[] | null>
  >({});

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Gradebook controls
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedPeriodId, setSelectedPeriodId] = useState(
    DEFAULT_GRADING_CONFIG.periods[0].id,
  );
  const [search, setSearch] = useState('');
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [savingMarks, setSavingMarks] = useState(false);

  // Monthly sub-components breakdown modal
  const [breakdownStudent, setBreakdownStudent] = useState<StudentItem | null>(null);
  const [componentScores, setComponentScores] = useState<Record<string, string>>({});

  // Certificate view state
  const [certStudentId, setCertStudentId] = useState('');
  const [certGrades, setCertGrades] = useState<ExamGradeItem[]>([]);
  const [certLoading, setCertLoading] = useState(false);

  // Customize config saving
  const [savingConfig, setSavingConfig] = useState(false);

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

  const loadClassroomData = useCallback(async () => {
    if (!classroomId) return;
    setLoading(true);
    setError('');
    try {
      const [gradeList, cfgRes] = await Promise.all([
        apiFetch<ExamGradeItem[]>(`/homework/grades/classroom/${classroomId}`, {
          schoolId,
        }),
        apiFetch<{
          config: SchoolGradingConfig;
          subjects: string[];
          teacherSubjectsByClassroom: Record<string, string[] | null>;
        }>('/homework/grading-config', { schoolId }),
      ]);
      setGrades(gradeList);
      if (cfgRes?.config) {
        setGradingConfig(cfgRes.config);
        setDraftConfig(JSON.parse(JSON.stringify(cfgRes.config)));
      }
      setSchoolSubjects(cfgRes?.subjects ?? []);
      setTeacherSubjectsByClassroom(cfgRes?.teacherSubjectsByClassroom ?? {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load grades');
    } finally {
      setLoading(false);
    }
  }, [classroomId, schoolId]);

  useEffect(() => {
    loadClassroomData();
  }, [loadClassroomData]);

  const allowedSubjects = useMemo(() => {
    const scoped = teacherSubjectsByClassroom[classroomId];
    if (Array.isArray(scoped)) {
      return scoped;
    }
    const set = new Set<string>(schoolSubjects);
    grades.forEach((g) => set.add(g.subjectName));
    if (set.size === 0) {
      return ['الرياضيات', 'لغتي العربية', 'العلوم'];
    }
    return Array.from(set);
  }, [teacherSubjectsByClassroom, classroomId, schoolSubjects, grades]);

  const enabledPeriods = useMemo(
    () => gradingConfig.periods.filter((p) => p.enabled),
    [gradingConfig],
  );

  const enabledComponents = useMemo(
    () => (gradingConfig.monthlyComponents ?? []).filter((c) => c.enabled),
    [gradingConfig],
  );

  useEffect(() => {
    if (allowedSubjects.length > 0 && !allowedSubjects.includes(selectedSubject)) {
      setSelectedSubject(allowedSubjects[0]);
    }
  }, [allowedSubjects, selectedSubject]);

  useEffect(() => {
    if (
      enabledPeriods.length > 0 &&
      !enabledPeriods.some((p) => p.id === selectedPeriodId)
    ) {
      setSelectedPeriodId(enabledPeriods[0].id);
    }
  }, [enabledPeriods, selectedPeriodId]);

  const activePeriod = useMemo(
    () =>
      enabledPeriods.find((p) => p.id === selectedPeriodId) ?? enabledPeriods[0],
    [enabledPeriods, selectedPeriodId],
  );

  // Pre-fill drafts for the active subject + period
  useEffect(() => {
    if (!activePeriod || !selectedSubject) return;
    const next: Record<string, string> = {};
    for (const st of classStudents) {
      const existing = grades.find(
        (g) =>
          g.studentProfile.id === st.id &&
          g.subjectName === selectedSubject &&
          (g.term === activePeriod.labelAr ||
            g.term === activePeriod.labelEn ||
            g.term === activePeriod.id),
      );
      if (existing) {
        next[st.id] = String(existing.score);
      }
    }
    setScoreDrafts(next);
  }, [classStudents, grades, selectedSubject, activePeriod]);

  const matrixRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classStudents
      .filter((st) => (q ? st.user.fullName.toLowerCase().includes(q) : true))
      .map((st) => {
        const stGrades = grades.filter(
          (g) =>
            g.studentProfile.id === st.id && g.subjectName === selectedSubject,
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
  }, [classStudents, grades, selectedSubject, search, gradingConfig]);

  function clampScoreInput(raw: string, max: number): string {
    if (raw === '') return '';
    const num = Number(raw);
    if (Number.isNaN(num)) return '';
    if (num < 0) return '0';
    if (num > max) return String(max);
    return raw;
  }

  async function savePeriodMarks() {
    if (!activePeriod || !selectedSubject) return;
    const entries = Object.entries(scoreDrafts).filter(
      ([, v]) => v !== '' && !Number.isNaN(Number(v)),
    );
    if (entries.length === 0) {
      toast.error(
        isAr ? 'أدخل درجة واحدة على الأقل للحفظ' : 'Enter at least one score',
      );
      return;
    }

    const periodLabel = isAr ? activePeriod.labelAr : activePeriod.labelEn;
    setSavingMarks(true);
    try {
      await Promise.all(
        entries.map(([studentProfileId, val]) =>
          apiFetch('/homework/grades', {
            method: 'POST',
            schoolId,
            body: JSON.stringify({
              studentProfileId,
              subjectName: selectedSubject,
              term: periodLabel,
              score: Number(val),
              maxScore: activePeriod.maxScore,
            }),
          }),
        ),
      );
      toast.success(
        isAr
          ? `تم حفظ درجات (${periodLabel}) لمادة ${selectedSubject}`
          : `Saved ${periodLabel} marks for ${selectedSubject}`,
      );
      await loadClassroomData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save marks');
    } finally {
      setSavingMarks(false);
    }
  }

  function openBreakdown(student: StudentItem) {
    setBreakdownStudent(student);
    const initial: Record<string, string> = {};
    for (const c of enabledComponents) {
      initial[c.id] = '';
    }
    setComponentScores(initial);
  }

  const breakdownTotal = useMemo(() => {
    const maxSum = enabledComponents.reduce((s, c) => s + c.maxScore, 0);
    const rawSum = enabledComponents.reduce(
      (s, c) => s + (Number(componentScores[c.id]) || 0),
      0,
    );
    const targetMax = activePeriod?.maxScore ?? 100;
    const normalized =
      maxSum > 0 ? Math.round((rawSum / maxSum) * targetMax * 10) / 10 : 0;
    return { rawSum, maxSum, normalized, targetMax };
  }, [enabledComponents, componentScores, activePeriod]);

  // Certificate loading
  useEffect(() => {
    if (classStudents.length > 0 && !classStudents.some((s) => s.id === certStudentId)) {
      setCertStudentId(classStudents[0].id);
    }
  }, [classStudents, certStudentId]);

  const loadStudentCertificate = useCallback(async () => {
    if (subView !== 'certificates' || !certStudentId) return;
    setCertLoading(true);
    try {
      const list = await apiFetch<ExamGradeItem[]>(
        `/homework/grades/student/${certStudentId}`,
        { schoolId },
      );
      setCertGrades(list);
    } catch {
      setCertGrades([]);
    } finally {
      setCertLoading(false);
    }
  }, [subView, certStudentId, schoolId]);

  useEffect(() => {
    loadStudentCertificate();
  }, [loadStudentCertificate]);

  const certStudent = useMemo(
    () => classStudents.find((s) => s.id === certStudentId) ?? null,
    [classStudents, certStudentId],
  );

  const certificateSubjects = useMemo(() => {
    const bySub = new Map<string, ExamGradeItem[]>();
    for (const g of certGrades) {
      const list = bySub.get(g.subjectName) ?? [];
      list.push(g);
      bySub.set(g.subjectName, list);
    }
    return Array.from(bySub.entries()).map(([subjectName, list]) => ({
      subjectName,
      summary: computeSubjectCumulativeSummary(
        list.map((g) => ({
          term: g.term,
          score: Number(g.score),
          maxScore: Number(g.maxScore),
        })),
        gradingConfig,
      ),
    }));
  }, [certGrades, gradingConfig]);

  const certOverall = useMemo(() => {
    const finals = certificateSubjects
      .map((s) => s.summary.finalCumulative)
      .filter((v): v is number => v !== null);
    const avg =
      finals.length > 0
        ? Math.round((finals.reduce((a, b) => a + b, 0) / finals.length) * 10) / 10
        : null;
    const band = resolveGradeBand(avg, gradingConfig.scale);
    const passedAll =
      certificateSubjects.length > 0 &&
      certificateSubjects.every((s) => s.summary.passed !== false);
    return {
      avg,
      band,
      passed: avg !== null && avg >= gradingConfig.passingScore && passedAll,
    };
  }, [certificateSubjects, gradingConfig]);

  function handlePrintCertificate() {
    if (!certStudent) return;
    const headers = enabledPeriods
      .map((p) => `<th>${isAr ? p.labelAr : p.labelEn}<br/><small>/${p.maxScore}</small></th>`)
      .join('');
    const rowsHtml = certificateSubjects
      .map(
        ({ subjectName, summary }) => `
      <tr>
        <td><strong>${subjectName}</strong></td>
        ${summary.periods
          .map((p) => `<td>${p.rawScore !== null ? p.rawScore : '—'}</td>`)
          .join('')}
        <td><strong>${summary.term1Cumulative !== null ? `${summary.term1Cumulative}%` : '—'}</strong></td>
        <td><strong>${summary.term2Cumulative !== null ? `${summary.term2Cumulative}%` : '—'}</strong></td>
        <td><strong>${summary.finalCumulative !== null ? `${summary.finalCumulative}%` : '—'}</strong></td>
        <td>${summary.letter} (${isAr ? summary.labelAr : summary.labelEn})</td>
      </tr>`,
      )
      .join('');

    const html = `
      <div class="sheet">
        <div class="header">
          <div class="brand">
            <h1>${schoolName || (isAr ? 'المدرسة' : 'School')}</h1>
            <p>${isAr ? 'شهادة درجات الطالب الرسمية' : 'Official Student Academic Certificate'}</p>
          </div>
          <div class="doc-meta">
            <strong>${isAr ? 'كشف الدرجات النهائي' : 'Academic Transcript'}</strong>
            <span>${new Date().toISOString().slice(0, 10)}</span>
          </div>
        </div>
        <div class="info-grid">
          <div class="info-item"><span>${isAr ? 'اسم الطالب' : 'Student Name'}</span><strong>${certStudent.user.fullName}</strong></div>
          <div class="info-item"><span>${isAr ? 'الرقم الأكاديمي' : 'Academic Code'}</span><strong>${certStudent.academicCode || '—'}</strong></div>
          <div class="info-item"><span>${isAr ? 'الصف والفصل' : 'Grade & Classroom'}</span><strong>${selectedClassroom ? `${selectedClassroom.grade.name} — ${selectedClassroom.name}` : '—'}</strong></div>
          <div class="info-item"><span>${isAr ? 'المعدل العام والتقدير' : 'Overall Average & Grade'}</span><strong>${certOverall.avg !== null ? `${certOverall.avg}% (${certOverall.band.letter} · ${isAr ? certOverall.band.labelAr : certOverall.band.labelEn})` : '—'}</strong></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>${isAr ? 'المادة' : 'Subject'}</th>
              ${headers}
              <th>${isAr ? 'محصلة ف1' : 'Sem 1'}</th>
              <th>${isAr ? 'محصلة ف2' : 'Sem 2'}</th>
              <th>${isAr ? 'النهائي /100' : 'Final /100'}</th>
              <th>${isAr ? 'التقدير' : 'Grade'}</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:32px;font-size:12px;">
          <div>${isAr ? 'مربي الفصل' : 'Homeroom Teacher'}: ____________</div>
          <div>${isAr ? 'المشرف التربوي' : 'Supervisor'}: ____________</div>
          <div>${isAr ? 'مدير المدرسة' : 'Principal'}: ____________</div>
        </div>
      </div>`;
    openPrintDocument(
      `${certStudent.user.fullName} — ${isAr ? 'شهادة الدرجات' : 'Certificate'}`,
      html,
      isAr ? 'rtl' : 'ltr',
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'الدرجات والشهادات التراكمية' : 'Grades & Certificates'}
        subtitle={
          isAr
            ? 'رصد درجات الشهور والاختبارات الفصلية لكل مادة وإصدار الشهادات النهائية من 100'
            : 'Monthly & semester gradebook per subject teacher with customizable weights and printable certificates'
        }
      />

      {/* Top Navigation & Classroom Bar */}
      <Surface className="p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-52">
            <Select
              value={classroomId}
              onChange={(e) => setClassroomId(e.target.value)}
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade.name} — {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-1 rounded-[4px] border border-academic-border bg-academic-bg/60 p-0.5">
            <button
              type="button"
              onClick={() => setSubView('gradebook')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] text-[12px] font-medium transition-colors ${
                subView === 'gradebook'
                  ? 'bg-academic-surface text-academic-primary shadow-sm'
                  : 'text-academic-muted hover:text-academic-text'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'رصد الدرجات' : 'Gradebook'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('certificates')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] text-[12px] font-medium transition-colors ${
                subView === 'certificates'
                  ? 'bg-academic-surface text-academic-primary shadow-sm'
                  : 'text-academic-muted hover:text-academic-text'
              }`}
            >
              <Award className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'شهادات الطلاب' : 'Certificates'}</span>
            </button>
            {canCustomizeGrading && (
              <button
                type="button"
                onClick={() => {
                  setDraftConfig(JSON.parse(JSON.stringify(gradingConfig)));
                  setSubView('settings');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] text-[12px] font-medium transition-colors ${
                  subView === 'settings'
                    ? 'bg-academic-surface text-academic-primary shadow-sm'
                    : 'text-academic-muted hover:text-academic-text'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'تخصيص النظام' : 'Customize'}</span>
              </button>
            )}
          </div>
        </div>

        {subView === 'gradebook' && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={matrixRows.length === 0}
              onClick={() =>
                exportToCsv(
                  `grades-${selectedClassroom?.name || 'class'}-${selectedSubject}.csv`,
                  [
                    isAr ? 'الطالب' : 'Student',
                    ...enabledPeriods.map((p) => (isAr ? p.labelAr : p.labelEn)),
                    isAr ? 'محصلة ف1' : 'Sem 1',
                    isAr ? 'محصلة ف2' : 'Sem 2',
                    isAr ? 'المحصلة النهائية' : 'Final',
                  ],
                  matrixRows.map(({ student, summary }) => [
                    student.user.fullName,
                    ...summary.periods.map((p) =>
                      p.rawScore !== null ? String(p.rawScore) : '',
                    ),
                    summary.term1Cumulative !== null
                      ? `${summary.term1Cumulative}%`
                      : '',
                    summary.term2Cumulative !== null
                      ? `${summary.term2Cumulative}%`
                      : '',
                    summary.finalCumulative !== null
                      ? `${summary.finalCumulative}%`
                      : '',
                  ]),
                )
              }
            >
              <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'تصدير' : 'Export'}</span>
            </Button>
          </div>
        )}
      </Surface>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingState />
      ) : subView === 'gradebook' ? (
        <div className="space-y-3">
          {/* Subject & Active Month/Exam Selector */}
          <Surface className="p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5 flex-1">
              <div className="w-48">
                <label className="block text-[11px] font-medium text-academic-muted mb-1">
                  {isAr ? 'المادة الدراسية' : 'Subject'}
                </label>
                <Select
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                >
                  {allowedSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-56">
                <label className="block text-[11px] font-medium text-academic-muted mb-1">
                  {isAr ? 'الشهر / الاختبار للرصد' : 'Month / Exam to Enter'}
                </label>
                <Select
                  value={selectedPeriodId}
                  onChange={(e) => setSelectedPeriodId(e.target.value)}
                >
                  {enabledPeriods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {isAr ? p.labelAr : p.labelEn} (/{p.maxScore} · {p.weight}%)
                    </option>
                  ))}
                </Select>
              </div>
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search
                  className="w-3.5 h-3.5 text-academic-muted absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none"
                  strokeWidth={1.75}
                />
                <Input
                  placeholder={isAr ? 'بحث باسم الطالب...' : 'Search student...'}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="ps-8 h-9 text-[12px]"
                />
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={savingMarks || allowedSubjects.length === 0}
              onClick={savePeriodMarks}
            >
              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>
                {savingMarks
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : isAr
                    ? `حفظ درجات ${activePeriod?.labelAr || ''}`
                    : `Save ${activePeriod?.labelEn || ''} Marks`}
              </span>
            </Button>
          </Surface>

          {allowedSubjects.length === 0 ? (
            <EmptyState
              title={
                isAr
                  ? 'لا توجد مواد مسندة لك في هذا الفصل'
                  : 'No subjects assigned in this classroom'
              }
              description={
                isAr
                  ? 'أضف المادة للمعلم في الجدول الدراسي ليتمكن من رصد درجات طلابه.'
                  : 'Assign a subject to this teacher in the timetable to manage grades.'
              }
            />
          ) : matrixRows.length === 0 ? (
            <EmptyState
              title={isAr ? 'لا يوجد طلاب في هذا الفصل' : 'No students in this classroom'}
              description={isAr ? 'أضف طلاباً للفصل أولاً.' : 'Add students first.'}
            />
          ) : (
            <Surface className="overflow-x-auto">
              <table className="w-full text-[12px] text-start border-collapse">
                <thead>
                  <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted">
                    <th className="py-2.5 px-3 text-start sticky start-0 bg-academic-surface">
                      {isAr ? 'الطالب' : 'Student'}
                    </th>
                    <th className="py-2.5 px-2.5 text-center whitespace-nowrap bg-academic-primary/10 text-academic-primary">
                      <div>
                        {isAr ? 'إدخال:' : 'Enter:'}{' '}
                        {activePeriod
                          ? isAr
                            ? activePeriod.labelAr
                            : activePeriod.labelEn
                          : ''}
                      </div>
                      <div className="text-[10px] font-mono">
                        /{activePeriod?.maxScore ?? 100}
                      </div>
                    </th>
                    {enabledPeriods.map((p) => (
                      <th
                        key={p.id}
                        className="py-2.5 px-2 text-center whitespace-nowrap"
                      >
                        <div>{isAr ? p.labelAr : p.labelEn}</div>
                        <div className="text-[10px] font-mono opacity-75">
                          {p.weight}%
                        </div>
                      </th>
                    ))}
                    <th className="py-2.5 px-2.5 text-center whitespace-nowrap bg-academic-selected/40 text-academic-primary">
                      {isAr ? 'محصلة ف1' : 'Sem 1'}
                    </th>
                    <th className="py-2.5 px-2.5 text-center whitespace-nowrap bg-academic-selected/40 text-academic-primary">
                      {isAr ? 'محصلة ف2' : 'Sem 2'}
                    </th>
                    <th className="py-2.5 px-2.5 text-center whitespace-nowrap bg-academic-selected/70 text-academic-primary">
                      {isAr ? 'النهائي' : 'Final'}
                    </th>
                    <th className="py-2.5 px-2.5 text-center whitespace-nowrap">
                      {isAr ? 'التقدير / الشهادة' : 'Grade / Cert'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-academic-border">
                  {matrixRows.map(({ student, summary }) => (
                    <tr key={student.id} className="hover:bg-academic-bg/50">
                      <td className="py-2 px-3 font-medium whitespace-nowrap sticky start-0 bg-academic-surface">
                        {student.user.fullName}
                      </td>
                      <td className="py-1.5 px-2 bg-academic-primary/5">
                        <div className="flex items-center justify-center gap-1">
                          <Input
                            type="number"
                            step="0.5"
                            min="0"
                            max={activePeriod?.maxScore ?? 100}
                            placeholder="—"
                            value={scoreDrafts[student.id] ?? ''}
                            onChange={(e) => {
                              const max = activePeriod?.maxScore ?? 100;
                              setScoreDrafts((prev) => ({
                                ...prev,
                                [student.id]: clampScoreInput(e.target.value, max),
                              }));
                            }}
                            className="w-16 h-7 text-center font-mono text-[12px]"
                          />
                          {enabledComponents.length > 0 && (
                            <button
                              type="button"
                              onClick={() => openBreakdown(student)}
                              className="p-1 rounded-[4px] border border-academic-border bg-academic-surface text-academic-primary hover:bg-academic-selected"
                              title={
                                isAr
                                  ? 'حساب من بنود الشهر (حضور، واجبات، مشاركة، اختبار)'
                                  : 'Calculate from monthly components'
                              }
                            >
                              <Calculator className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          )}
                        </div>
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
                      <td className="py-2 px-2 text-center font-mono font-semibold bg-academic-selected/30 text-academic-primary">
                        {summary.term1Cumulative !== null
                          ? `${summary.term1Cumulative}%`
                          : '—'}
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-semibold bg-academic-selected/30 text-academic-primary">
                        {summary.term2Cumulative !== null
                          ? `${summary.term2Cumulative}%`
                          : '—'}
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-bold bg-academic-selected/60 text-academic-primary">
                        {summary.finalCumulative !== null
                          ? `${summary.finalCumulative}%`
                          : '—'}
                      </td>
                      <td className="py-2 px-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Badge
                            tone={
                              summary.passed === null
                                ? 'neutral'
                                : summary.passed
                                  ? 'primary'
                                  : 'danger'
                            }
                          >
                            {summary.letter}
                          </Badge>
                          <button
                            type="button"
                            onClick={() => {
                              setCertStudentId(student.id);
                              setSubView('certificates');
                            }}
                            className="text-[11px] text-academic-primary hover:underline"
                          >
                            {isAr ? 'الشهادة' : 'Cert'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Surface>
          )}
        </div>
      ) : subView === 'certificates' ? (
        <div className="space-y-3">
          <Surface className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-[12px] font-medium text-academic-muted">
                {isAr ? 'اختر الطالب:' : 'Select Student:'}
              </span>
              <div className="w-64">
                <Select
                  value={certStudentId}
                  onChange={(e) => setCertStudentId(e.target.value)}
                >
                  {classStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.user.fullName}
                      {st.academicCode ? ` (${st.academicCode})` : ''}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={!certStudent || certificateSubjects.length === 0}
              onClick={handlePrintCertificate}
            >
              <Printer className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'طباعة الشهادة' : 'Print Certificate'}</span>
            </Button>
          </Surface>

          {certLoading ? (
            <LoadingState />
          ) : !certStudent ? (
            <EmptyState
              title={isAr ? 'لا يوجد طلاب في هذا الفصل' : 'No students'}
              description=""
            />
          ) : (
            <Surface className="p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-academic-border pb-3">
                <div>
                  <h3 className="text-[16px] font-bold text-academic-text">
                    {certStudent.user.fullName}
                  </h3>
                  <p className="text-[12px] text-academic-muted">
                    {selectedClassroom
                      ? `${selectedClassroom.grade.name} — ${selectedClassroom.name}`
                      : ''}
                    {certStudent.academicCode ? ` · ${certStudent.academicCode}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      certOverall.avg === null
                        ? 'neutral'
                        : certOverall.passed
                          ? 'primary'
                          : 'danger'
                    }
                  >
                    {certOverall.avg !== null
                      ? `${isAr ? 'المعدل العام:' : 'Average:'} ${certOverall.avg}% (${certOverall.band.letter} · ${isAr ? certOverall.band.labelAr : certOverall.band.labelEn})`
                      : isAr
                        ? 'لا توجد درجات بعد'
                        : 'No grades yet'}
                  </Badge>
                </div>
              </div>

              {certificateSubjects.length === 0 ? (
                <EmptyState
                  title={isAr ? 'لم يتم رصد درجات لهذا الطالب بعد' : 'No grades recorded for this student'}
                  description=""
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[12px] text-start border-collapse">
                    <thead>
                      <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted">
                        <th className="py-2.5 px-3 text-start">{isAr ? 'المادة' : 'Subject'}</th>
                        {enabledPeriods.map((p) => (
                          <th key={p.id} className="py-2.5 px-2 text-center whitespace-nowrap">
                            {isAr ? p.labelAr : p.labelEn}
                            <div className="text-[10px] font-mono opacity-75">/{p.maxScore}</div>
                          </th>
                        ))}
                        <th className="py-2.5 px-2 text-center bg-academic-selected/40 text-academic-primary">
                          {isAr ? 'محصلة ف1' : 'Sem 1'}
                        </th>
                        <th className="py-2.5 px-2 text-center bg-academic-selected/40 text-academic-primary">
                          {isAr ? 'محصلة ف2' : 'Sem 2'}
                        </th>
                        <th className="py-2.5 px-2 text-center bg-academic-selected/70 text-academic-primary">
                          {isAr ? 'النهائي' : 'Final'}
                        </th>
                        <th className="py-2.5 px-2 text-center">{isAr ? 'التقدير' : 'Grade'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-academic-border">
                      {certificateSubjects.map(({ subjectName, summary }) => (
                        <tr key={subjectName} className="hover:bg-academic-bg/40">
                          <td className="py-2 px-3 font-semibold">{subjectName}</td>
                          {summary.periods.map((p) => (
                            <td key={p.periodId} className="py-2 px-2 text-center font-mono">
                              {p.rawScore !== null ? p.rawScore : '—'}
                            </td>
                          ))}
                          <td className="py-2 px-2 text-center font-mono font-semibold bg-academic-selected/30 text-academic-primary">
                            {summary.term1Cumulative !== null ? `${summary.term1Cumulative}%` : '—'}
                          </td>
                          <td className="py-2 px-2 text-center font-mono font-semibold bg-academic-selected/30 text-academic-primary">
                            {summary.term2Cumulative !== null ? `${summary.term2Cumulative}%` : '—'}
                          </td>
                          <td className="py-2 px-2 text-center font-mono font-bold bg-academic-selected/60 text-academic-primary">
                            {summary.finalCumulative !== null ? `${summary.finalCumulative}%` : '—'}
                          </td>
                          <td className="py-2 px-2 text-center whitespace-nowrap">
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
                </div>
              )}
            </Surface>
          )}
        </div>
      ) : (
        /* CUSTOMIZE GRADING SYSTEM VIEW */
        <Surface className="p-4 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-academic-border pb-3">
            <div>
              <h3 className="text-[15px] font-semibold text-academic-text">
                {isAr ? 'تخصيص نظام الدرجات والفصول والبنود الشهرية' : 'Customize Grading System'}
              </h3>
              <p className="text-[12px] text-academic-muted">
                {isAr
                  ? 'حدد الشهور والاختبارات والأوزان وبنود التقييم الشهري (الحضور، الواجبات، المشاركة، الاختبارات) كما يناسب مدرستك'
                  : 'Configure months, semester exams, weights, and monthly review sub-components'}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                setDraftConfig(JSON.parse(JSON.stringify(DEFAULT_GRADING_CONFIG)))
              }
            >
              {isAr ? 'استعادة الافتراضي' : 'Reset Default'}
            </Button>
          </div>

          {/* Carry-over & Passing */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 rounded-[4px] border border-academic-border bg-academic-bg/40 text-[12px]">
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
                  ? 'تأثير الشهور السابقة على محصلة الفصل الأول'
                  : 'Previous months affect Sem 1 Total'}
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
                  ? 'تأثير الشهور السابقة على المحصلة النهائية'
                  : 'Previous months affect Final Total'}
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
                className="w-20 h-8 text-center font-mono text-[12px]"
              />
            </div>
          </div>

          {/* Monthly Sub-components */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-[13px] font-semibold text-academic-text">
                {isAr
                  ? 'بنود التقييم الشهري (المواظبة، الواجبات، المشاركة، الاختبار الشهري)'
                  : 'Monthly Assessment Components'}
              </h4>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    monthlyComponents: [
                      ...(prev.monthlyComponents ?? []),
                      {
                        id: `comp_${Date.now()}`,
                        labelAr: 'بند جديد',
                        labelEn: 'New Component',
                        maxScore: 10,
                        enabled: true,
                      } satisfies MonthlyComponentConfig,
                    ],
                  }))
                }
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'إضافة بند' : 'Add Component'}</span>
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {(draftConfig.monthlyComponents ?? []).map((comp, idx) => (
                <div
                  key={comp.id}
                  className="p-2 rounded-[4px] border border-academic-border flex items-center gap-2 text-[12px]"
                >
                  <Input
                    value={isAr ? comp.labelAr : comp.labelEn}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftConfig((prev) => ({
                        ...prev,
                        monthlyComponents: (prev.monthlyComponents ?? []).map((c, i) =>
                          i === idx
                            ? isAr
                              ? { ...c, labelAr: val }
                              : { ...c, labelEn: val }
                            : c,
                        ),
                      }));
                    }}
                    className="flex-1 h-8 text-[12px]"
                  />
                  <Input
                    type="number"
                    min="1"
                    value={comp.maxScore}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        monthlyComponents: (prev.monthlyComponents ?? []).map((c, i) =>
                          i === idx
                            ? { ...c, maxScore: Number(e.target.value) || 10 }
                            : c,
                        ),
                      }))
                    }
                    className="w-20 h-8 text-center font-mono text-[12px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        monthlyComponents: (prev.monthlyComponents ?? []).filter(
                          (_, i) => i !== idx,
                        ),
                      }))
                    }
                    className="p-1 text-academic-muted hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Periods / Months & Semester Exams */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-[13px] font-semibold text-academic-text">
                {isAr ? 'الشهور والاختبارات الفصلية (الوزن % والدرجة العظمى)' : 'Months & Semester Exams'}
              </h4>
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
                        id: `period_${Date.now()}`,
                        labelAr: `فترة ${prev.periods.length + 1}`,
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
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'إضافة شهر / اختبار' : 'Add Period'}</span>
              </Button>
            </div>
            <div className="space-y-1.5">
              {draftConfig.periods.map((p, idx) => (
                <div
                  key={p.id}
                  className="p-2 rounded-[4px] border border-academic-border grid grid-cols-12 gap-2 items-center text-[12px]"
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
                      className="h-8 text-[12px]"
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
                              ? { ...item, termGroup: e.target.value as 'TERM_1' | 'TERM_2' }
                              : item,
                          ),
                        }))
                      }
                      className="h-8 text-[12px]"
                    >
                      <option value="TERM_1">{isAr ? 'الفصل الأول' : 'Semester 1'}</option>
                      <option value="TERM_2">{isAr ? 'الفصل الثاني' : 'Semester 2'}</option>
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="1"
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
                      className="h-8 text-center font-mono text-[12px]"
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="0"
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
                      className="h-8 text-center font-mono text-[12px]"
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
                toast.success(
                  isAr ? 'تم حفظ نظام الدرجات بنجاح' : 'Grading system saved',
                );
              } catch (err) {
                toast.error(
                  err instanceof Error ? err.message : 'Failed to save config',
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
        </Surface>
      )}

      {/* Monthly Sub-Components Calculator Modal */}
      <Modal
        open={Boolean(breakdownStudent)}
        title={
          breakdownStudent
            ? `${isAr ? 'تفصيل درجة الشهر —' : 'Monthly Breakdown —'} ${breakdownStudent.user.fullName}`
            : ''
        }
        onClose={() => setBreakdownStudent(null)}
      >
        {breakdownStudent && (
          <div className="space-y-3">
            <p className="text-[12px] text-academic-muted">
              {isAr
                ? 'أدخل درجات البنود التالية وسيتم تحويل المجموع تلقائياً إلى الدرجة من 100:'
                : 'Enter component scores below to auto-calculate the normalized mark:'}
            </p>
            <div className="space-y-2">
              {enabledComponents.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 p-2 rounded-[4px] border border-academic-border"
                >
                  <span className="text-[13px] font-medium">
                    {isAr ? c.labelAr : c.labelEn}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      max={c.maxScore}
                      placeholder="0"
                      value={componentScores[c.id] ?? ''}
                      onChange={(e) =>
                        setComponentScores((prev) => ({
                          ...prev,
                          [c.id]: clampScoreInput(e.target.value, c.maxScore),
                        }))
                      }
                      className="w-20 h-8 text-center font-mono text-[12px]"
                    />
                    <span className="text-[11px] font-mono text-academic-muted">
                      / {c.maxScore}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-2.5 rounded-[4px] bg-academic-selected flex items-center justify-between text-[13px] font-semibold text-academic-primary">
              <span>{isAr ? 'المجموع المحسوب:' : 'Calculated Total:'}</span>
              <span className="font-mono">
                {breakdownTotal.rawSum} / {breakdownTotal.maxSum} →{' '}
                {breakdownTotal.normalized} / {breakdownTotal.targetMax}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              className="w-full"
              onClick={() => {
                setScoreDrafts((prev) => ({
                  ...prev,
                  [breakdownStudent.id]: String(breakdownTotal.normalized),
                }));
                setBreakdownStudent(null);
              }}
            >
              {isAr ? 'اعتماد الدرجة في الجدول' : 'Apply Score to Gradebook'}
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
