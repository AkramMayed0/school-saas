'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { exportToCsv } from '@/lib/csv';
import { Locale } from '@/lib/design-tokens';
import { toast } from '@/components/ui/Toast';
import {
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

type AttStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

const STATUS_META: Record<
  AttStatus,
  { letterAr: string; labelAr: string; labelEn: string; cls: string; activeCls: string }
> = {
  PRESENT: {
    letterAr: 'ح',
    labelAr: 'حاضر',
    labelEn: 'Present',
    cls: 'bg-emerald-50 border-emerald-300 text-emerald-800',
    activeCls: 'bg-[#204D3B] border-[#204D3B] text-white',
  },
  ABSENT: {
    letterAr: 'غ',
    labelAr: 'غائب',
    labelEn: 'Absent',
    cls: 'bg-red-50 border-red-300 text-red-700',
    activeCls: 'bg-red-600 border-red-600 text-white',
  },
  LATE: {
    letterAr: 'ت',
    labelAr: 'متأخر',
    labelEn: 'Late',
    cls: 'bg-amber-50 border-amber-300 text-amber-800',
    activeCls: 'bg-amber-600 border-amber-600 text-white',
  },
  EXCUSED: {
    letterAr: 'ع',
    labelAr: 'بعذر',
    labelEn: 'Excused',
    cls: 'bg-academic-bg border-academic-border text-academic-muted',
    activeCls: 'bg-stone-600 border-stone-600 text-white',
  },
};

const DAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء'];
const DAYS_EN = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed'];

function getSaturdayOfWeek(offsetWeeks: number): Date {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const diffToSat = (day + 1) % 7;
  const sat = new Date(now);
  sat.setDate(now.getDate() - diffToSat + offsetWeeks * 7);
  sat.setHours(0, 0, 0, 0);
  return sat;
}

function addDaysIso(base: Date, days: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function AttendancePanel({
  schoolId,
  classrooms,
  students,
  locale,
}: {
  schoolId: string;
  classrooms: { id: string; name: string; grade: { name: string } }[];
  students: {
    id: string;
    academicCode?: string;
    user: { fullName: string };
    classroom?: { id?: string; name: string; grade?: { name: string } } | null;
  }[];
  locale: Locale;
}) {
  const isAr = locale === 'ar';
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [classroomId, setClassroomId] = useState(classrooms[0]?.id || '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [weekOffset, setWeekOffset] = useState(0);

  const [records, setRecords] = useState<
    {
      id: string;
      studentProfileId: string;
      status: AttStatus;
      date: string;
      note?: string | null;
      studentProfile: { user: { fullName: string } };
    }[]
  >([]);

  // Draft map for bulk daily roll call: studentId -> { status, note }
  const [draftMap, setDraftMap] = useState<
    Record<string, { status: AttStatus; note: string }>
  >({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Behavior Modal
  const [behaviorTarget, setBehaviorTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [behaviorCategory, setBehaviorCategory] = useState('مشاركة وتميز');
  const [behaviorPoints, setBehaviorPoints] = useState('2');
  const [behaviorNote, setBehaviorNote] = useState('');

  const selectedClassroom = useMemo(
    () => classrooms.find((c) => c.id === classroomId),
    [classrooms, classroomId],
  );

  const classStudents = useMemo(() => {
    if (!selectedClassroom) return [];
    return students.filter(
      (s) =>
        s.classroom?.id === selectedClassroom.id ||
        (s.classroom?.name === selectedClassroom.name &&
          (!s.classroom?.grade?.name ||
            s.classroom.grade.name === selectedClassroom.grade.name)),
    );
  }, [students, selectedClassroom]);

  const load = useCallback(async () => {
    if (!classroomId) return;
    setLoading(true);
    setError('');
    try {
      const list = await apiFetch<typeof records>(`/attendance/classroom/${classroomId}`, {
        schoolId,
      });
      setRecords(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load attendance');
    } finally {
      setLoading(false);
    }
  }, [classroomId, schoolId]);

  useEffect(() => {
    load();
  }, [load]);

  // Populate draftMap whenever date, classStudents, or records change
  useEffect(() => {
    const next: Record<string, { status: AttStatus; note: string }> = {};
    for (const st of classStudents) {
      const existing = records.find(
        (r) => r.studentProfileId === st.id && r.date.slice(0, 10) === date,
      );
      next[st.id] = {
        status: existing ? existing.status : 'PRESENT',
        note: existing?.note || '',
      };
    }
    setDraftMap(next);
  }, [classStudents, records, date]);

  const counts = useMemo(() => {
    const c = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };
    Object.values(draftMap).forEach((v) => {
      c[v.status]++;
    });
    return c;
  }, [draftMap]);

  const weekDates = useMemo(() => {
    const sat = getSaturdayOfWeek(weekOffset);
    return Array.from({ length: 5 }, (_, i) => addDaysIso(sat, i));
  }, [weekOffset]);

  async function saveAllAttendance() {
    if (!classroomId || classStudents.length === 0) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch('/attendance/record', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          classroomId,
          date,
          records: classStudents.map((st) => ({
            studentProfileId: st.id,
            status: draftMap[st.id]?.status || 'PRESENT',
            note: draftMap[st.id]?.note?.trim() || undefined,
          })),
        }),
      });
      const summary = isAr
        ? `تم حفظ التحضير (${classStudents.length} طالب) — الحاضرين: ${counts.PRESENT} | الغائبين: ${counts.ABSENT}${counts.LATE > 0 ? ` | المتأخرين: ${counts.LATE}` : ''}${counts.EXCUSED > 0 ? ` | بعذر: ${counts.EXCUSED}` : ''}`
        : `Attendance saved (${classStudents.length} students) — Present: ${counts.PRESENT} | Absent: ${counts.ABSENT}${counts.LATE > 0 ? ` | Late: ${counts.LATE}` : ''}${counts.EXCUSED > 0 ? ` | Excused: ${counts.EXCUSED}` : ''}`;
      await load();
      toast.success(summary);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save attendance';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function submitBehavior(e: React.FormEvent) {
    e.preventDefault();
    if (!behaviorTarget) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch('/attendance/behavior', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          studentProfileId: behaviorTarget.id,
          category: behaviorCategory,
          points: Number(behaviorPoints) || 0,
          note: behaviorNote,
        }),
      });
      toast.success(
        isAr
          ? `تم تسجيل ملاحظة سلوك للطالب ${behaviorTarget.name}`
          : 'Behavior note recorded',
      );
      setBehaviorTarget(null);
      setBehaviorNote('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to record behavior';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  const days = isAr ? DAYS_AR : DAYS_EN;

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'الحضور والسلوك' : 'Attendance & Behavior'}
        subtitle={
          isAr
            ? 'تحضير جماعي سريع للفصل بنقرة واحدة مع جدول الحضور الأسبوعي وملاحظات السلوك'
            : 'One-click classroom roll call, weekly attendance matrix, and behavior tracking'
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
              onClick={() => setViewMode('daily')}
              className={`px-2.5 py-1 rounded-[3px] text-[12px] font-medium transition-colors ${
                viewMode === 'daily'
                  ? 'bg-academic-surface text-academic-primary shadow-2xs border border-academic-border/60'
                  : 'text-academic-muted hover:text-academic-text'
              }`}
            >
              {isAr ? 'التحضير اليومي' : 'Daily Roll Call'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('weekly')}
              className={`px-2.5 py-1 rounded-[3px] text-[12px] font-medium transition-colors ${
                viewMode === 'weekly'
                  ? 'bg-academic-surface text-academic-primary shadow-2xs border border-academic-border/60'
                  : 'text-academic-muted hover:text-academic-text'
              }`}
            >
              {isAr ? 'جدول الأسبوع' : 'Weekly Matrix'}
            </button>
          </div>

          {viewMode === 'daily' && (
            <div className="w-36 shrink-0">
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-8 text-[12px]"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'daily' && classStudents.length > 0 && (
            <Button type="button" size="sm" onClick={saveAllAttendance} disabled={saving}>
              {saving
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                  ? 'حفظ التحضير'
                  : 'Save Roll Call'}
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={classStudents.length === 0}
            onClick={() => {
              if (viewMode === 'weekly') {
                exportToCsv(
                  `attendance-weekly-${selectedClassroom?.name || 'class'}-${weekDates[0]}.csv`,
                  [
                    isAr ? 'الطالب' : 'Student',
                    isAr ? 'الرقم الأكاديمي' : 'Academic Code',
                    ...days.map((d, i) => `${d} (${weekDates[i].slice(5)})`),
                  ],
                  classStudents.map((st) => [
                    st.user.fullName,
                    st.academicCode ?? '',
                    ...weekDates.map((d) => {
                      const rec = records.find(
                        (r) => r.studentProfileId === st.id && r.date.slice(0, 10) === d,
                      );
                      if (!rec) return isAr ? 'غير مسجل' : 'Not Recorded';
                      return isAr
                        ? STATUS_META[rec.status].labelAr
                        : STATUS_META[rec.status].labelEn;
                    }),
                  ]),
                );
                return;
              }

              exportToCsv(
                `attendance-${selectedClassroom?.name || 'class'}-${date}.csv`,
                isAr
                  ? ['الطالب', 'الرقم الأكاديمي', 'التاريخ', 'الحالة', 'ملاحظة']
                  : ['Student', 'Academic Code', 'Date', 'Status', 'Note'],
                classStudents.map((st) => {
                  const saved = records.find(
                    (r) => r.studentProfileId === st.id && r.date.slice(0, 10) === date,
                  );
                  return [
                    st.user.fullName,
                    st.academicCode ?? '',
                    date,
                    saved
                      ? isAr
                        ? STATUS_META[saved.status].labelAr
                        : STATUS_META[saved.status].labelEn
                      : isAr
                        ? 'غير مسجل'
                        : 'Not Recorded',
                    saved?.note ?? '',
                  ];
                }),
              );
            }}
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'تصدير' : 'Export'}</span>
          </Button>
        </div>
      </Surface>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingState />
      ) : classStudents.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا يوجد طلاب في هذا الفصل' : 'No students in this classroom'}
          description={
            isAr
              ? 'قم بتوزيع الطلاب على هذا الفصل أولاً من صفحة الفصول أو الطلاب.'
              : 'Assign students to this classroom first.'
          }
        />
      ) : viewMode === 'daily' ? (
        <Surface className="divide-y divide-academic-border overflow-hidden">
          {/* Integrated Roster Header + Live Counters */}
          <div className="px-3 py-2 bg-academic-bg/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-academic-muted">
              {isAr
                ? `كشف الفصل (${classStudents.length} طالب)`
                : `Class Roster (${classStudents.length} students)`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-[4px] bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono">
                {isAr ? 'حاضر:' : 'P:'} <strong>{counts.PRESENT}</strong>
              </span>
              <span className="px-2 py-0.5 rounded-[4px] bg-red-50 text-red-700 border border-red-200 font-mono">
                {isAr ? 'غائب:' : 'A:'} <strong>{counts.ABSENT}</strong>
              </span>
              <span className="px-2 py-0.5 rounded-[4px] bg-amber-50 text-amber-800 border border-amber-200 font-mono">
                {isAr ? 'متأخر:' : 'L:'} <strong>{counts.LATE}</strong>
              </span>
              <span className="px-2 py-0.5 rounded-[4px] bg-stone-100 text-stone-700 border border-stone-200 font-mono">
                {isAr ? 'بعذر:' : 'E:'} <strong>{counts.EXCUSED}</strong>
              </span>
            </div>
          </div>

          {classStudents.map((st, idx) => {
              const current = draftMap[st.id]?.status || 'PRESENT';
              return (
                <div
                  key={st.id}
                  className="p-3 flex flex-wrap items-center justify-between gap-3 hover:bg-academic-bg/30"
                >
                  <div className="flex items-center gap-2.5 min-w-[180px]">
                    <span className="w-6 h-6 rounded-[4px] bg-academic-bg border border-academic-border text-[11px] font-mono text-academic-muted flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-[13px] font-medium text-academic-text">
                        {st.user.fullName}
                      </p>
                      {st.academicCode && (
                        <p className="text-[11px] font-mono text-academic-muted">
                          {st.academicCode}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as AttStatus[]).map((code) => {
                      const meta = STATUS_META[code];
                      const active = current === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() =>
                            setDraftMap((prev) => ({
                              ...prev,
                              [st.id]: {
                                status: code,
                                note: prev[st.id]?.note || '',
                              },
                            }))
                          }
                          className={`px-2.5 py-1 rounded-[4px] border text-[12px] font-medium transition-colors duration-150 ${
                            active ? meta.activeCls : 'bg-academic-surface border-academic-border text-academic-muted hover:text-academic-text'
                          }`}
                        >
                          {isAr ? meta.labelAr : meta.labelEn}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-xs">
                    <Input
                      placeholder={isAr ? 'ملاحظة...' : 'Note...'}
                      value={draftMap[st.id]?.note || ''}
                      onChange={(e) =>
                        setDraftMap((prev) => ({
                          ...prev,
                          [st.id]: {
                            status: prev[st.id]?.status || 'PRESENT',
                            note: e.target.value,
                          },
                        }))
                      }
                      className="h-8 text-[12px]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setBehaviorTarget({ id: st.id, name: st.user.fullName })
                      }
                      title={isAr ? 'تسجيل سلوك' : 'Behavior note'}
                    >
                      <Award className="w-3.5 h-3.5 text-academic-accent" strokeWidth={1.75} />
                      <span>{isAr ? 'سلوك' : 'Behavior'}</span>
                    </Button>
                  </div>
                </div>
              );
            })}
        </Surface>
      ) : (
        /* Weekly Attendance Matrix (Sat - Wed) */
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setWeekOffset((w) => w - 1)}
              >
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'الأسبوع السابق' : 'Prev'}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setWeekOffset(0)}
              >
                <span>{isAr ? 'الأسبوع الحالي' : 'This Week'}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setWeekOffset((w) => w + 1)}
              >
                <span>{isAr ? 'التالي' : 'Next'}</span>
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
              </Button>
            </div>

            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <span className="w-5 h-5 rounded-[4px] bg-emerald-50 border border-emerald-300 text-emerald-800 font-bold flex items-center justify-center">
                  ح
                </span>
                {isAr ? 'حاضر' : 'Present'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-5 h-5 rounded-[4px] bg-red-50 border border-red-300 text-red-700 font-bold flex items-center justify-center">
                  غ
                </span>
                {isAr ? 'غائب' : 'Absent'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-5 h-5 rounded-[4px] bg-amber-50 border border-amber-300 text-amber-800 font-bold flex items-center justify-center">
                  ت
                </span>
                {isAr ? 'متأخر' : 'Late'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-5 h-5 rounded-[4px] bg-academic-bg border border-academic-border text-academic-muted font-bold flex items-center justify-center">
                  ع
                </span>
                {isAr ? 'بعذر' : 'Excused'}
              </span>
            </div>
          </div>

          <Surface className="overflow-x-auto">
            <table className="w-full text-[13px] text-start border-collapse">
              <thead>
                <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted">
                  <th className="py-2.5 px-3 text-start">{isAr ? 'الطالب' : 'Student'}</th>
                  {weekDates.map((d, i) => (
                    <th key={d} className="py-2.5 px-3 text-center">
                      <div className="font-semibold text-academic-text">{days[i]}</div>
                      <div className="font-mono text-[10px]">{d.slice(5)}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-academic-border">
                {classStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-academic-bg/40">
                    <td className="py-2.5 px-3 font-medium text-academic-text">
                      {st.user.fullName}
                    </td>
                    {weekDates.map((d) => {
                      const rec = records.find(
                        (r) => r.studentProfileId === st.id && r.date.slice(0, 10) === d,
                      );
                      const meta = rec ? STATUS_META[rec.status] : null;
                      return (
                        <td key={d} className="py-2 px-3 text-center">
                          {meta ? (
                            <span
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-[4px] border font-bold text-[12px] ${meta.cls}`}
                              title={isAr ? meta.labelAr : meta.labelEn}
                            >
                              {meta.letterAr}
                            </span>
                          ) : (
                            <span className="text-academic-muted text-[12px]">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        </div>
      )}

      {/* Behavior Note Modal */}
      <Modal
        open={Boolean(behaviorTarget)}
        title={
          behaviorTarget
            ? isAr
              ? `تسجيل سلوك — ${behaviorTarget.name}`
              : `Behavior Note — ${behaviorTarget.name}`
            : ''
        }
        onClose={() => setBehaviorTarget(null)}
      >
        <form onSubmit={submitBehavior} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'التصنيف' : 'Category'}
              </label>
              <Select
                value={behaviorCategory}
                onChange={(e) => setBehaviorCategory(e.target.value)}
              >
                <option value="مشاركة وتميز">{isAr ? 'مشاركة وتميز' : 'Participation'}</option>
                <option value="انضباط والتزام">{isAr ? 'انضباط والتزام' : 'Discipline'}</option>
                <option value="تأخر صباحي">{isAr ? 'تأخر صباحي' : 'Tardiness'}</option>
                <option value="مخالفة سلوكية">{isAr ? 'مخالفة سلوكية' : 'Misconduct'}</option>
              </Select>
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'النقاط' : 'Points'}
              </label>
              <Select value={behaviorPoints} onChange={(e) => setBehaviorPoints(e.target.value)}>
                <option value="3">+3 ({isAr ? 'ممتاز' : 'Excellent'})</option>
                <option value="2">+2 ({isAr ? 'جيد جداً' : 'Great'})</option>
                <option value="1">+1 ({isAr ? 'إيجابي' : 'Positive'})</option>
                <option value="-1">-1 ({isAr ? 'تنبيه' : 'Warning'})</option>
                <option value="-2">-2 ({isAr ? 'مخالفة' : 'Violation'})</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'التفاصيل' : 'Details'}
            </label>
            <textarea
              required
              rows={3}
              value={behaviorNote}
              onChange={(e) => setBehaviorNote(e.target.value)}
              placeholder={isAr ? 'اكتب تفاصيل الملاحظة السلوكية...' : 'Describe behavior...'}
              className="w-full rounded-[4px] border border-academic-border bg-academic-surface p-2.5 text-[12px] text-academic-text focus:border-academic-primary focus:outline-none"
            />
          </div>
          <Button type="submit" size="sm" disabled={saving} className="w-full">
            {saving ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ الملاحظة' : 'Save Note'}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
