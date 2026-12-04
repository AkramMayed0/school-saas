'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, GripVertical, Plus, Settings, Trash2, User, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import {
  Button,
  ConfirmDialog,
  ErrorBanner,
  PageHeader,
  Select,
  Surface,
} from '@/components/ui';
import {
  AddSubjectModal,
  PeriodConfig,
  PeriodSettingsModal,
  SlotModal,
  SubjectItem,
  TimetableSlotItem,
} from './TimetableModals';

interface Classroom {
  id: string;
  name: string;
  periodsJson?: string | null;
  grade: { name: string };
}

const DAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء'];
const DAYS_EN = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday'];

const DEFAULT_PERIODS_AR: PeriodConfig[] = [
  { id: 'p1', label: 'الحصة 1', startTime: '08:00', endTime: '08:45' },
  { id: 'p2', label: 'الحصة 2', startTime: '08:50', endTime: '09:35' },
  { id: 'p3', label: 'الحصة 3', startTime: '09:40', endTime: '10:25' },
  { id: 'brk', label: 'راحة', startTime: '10:25', endTime: '10:50', isBreak: true },
  { id: 'p4', label: 'الحصة 4', startTime: '10:50', endTime: '11:35' },
  { id: 'p5', label: 'الحصة 5', startTime: '11:40', endTime: '12:25' },
  { id: 'p6', label: 'الحصة 6', startTime: '12:30', endTime: '13:15' },
  { id: 'p7', label: 'الحصة 7', startTime: '13:20', endTime: '14:05' },
];

const DEFAULT_PERIODS_EN: PeriodConfig[] = [
  { id: 'p1', label: 'Period 1', startTime: '08:00', endTime: '08:45' },
  { id: 'p2', label: 'Period 2', startTime: '08:50', endTime: '09:35' },
  { id: 'p3', label: 'Period 3', startTime: '09:40', endTime: '10:25' },
  { id: 'brk', label: 'Break', startTime: '10:25', endTime: '10:50', isBreak: true },
  { id: 'p4', label: 'Period 4', startTime: '10:50', endTime: '11:35' },
  { id: 'p5', label: 'Period 5', startTime: '11:40', endTime: '12:25' },
  { id: 'p6', label: 'Period 6', startTime: '12:30', endTime: '13:15' },
  { id: 'p7', label: 'Period 7', startTime: '13:20', endTime: '14:05' },
];

type DragPayload =
  | { kind: 'slot'; slotId: string }
  | { kind: 'subject'; subjectId: string };

export function TimetablePanel({
  schoolId,
  classrooms,
  staff = [],
  locale,
  onClassroomUpdated,
}: {
  schoolId: string;
  classrooms: Classroom[];
  staff?: { id: string; user: { fullName: string }; roles: { role: string }[] }[];
  locale: Locale;
  onClassroomUpdated?: () => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [classroomId, setClassroomId] = useState(classrooms[0]?.id || '');
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [allSlots, setAllSlots] = useState<TimetableSlotItem[]>([]);
  const [error, setError] = useState('');

  const [showAddSubject, setShowAddSubject] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');

  const [cellModal, setCellModal] = useState<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    existingSlot?: TimetableSlotItem;
  } | null>(null);
  const [modalSubjectId, setModalSubjectId] = useState('');
  const [modalTeacherName, setModalTeacherName] = useState('');

  const [showPeriodSettings, setShowPeriodSettings] = useState(false);
  const [periodDraft, setPeriodDraft] = useState<PeriodConfig[]>([]);

  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const selectedClassroom = useMemo(
    () => classrooms.find((c) => c.id === classroomId),
    [classrooms, classroomId],
  );

  const teacherSuggestions = useMemo(() => {
    const names = new Set<string>();
    staff
      .filter((s) => s.roles.some((r) => r.role === 'TEACHER' || r.role === 'SUPERVISOR'))
      .forEach((s) => names.add(s.user.fullName));
    allSlots.forEach((s) => {
      if (s.teacherName?.trim()) names.add(s.teacherName.trim());
    });
    return Array.from(names);
  }, [staff, allSlots]);

  const periods = useMemo<PeriodConfig[]>(() => {
    const fallback = isAr ? DEFAULT_PERIODS_AR : DEFAULT_PERIODS_EN;
    let base: PeriodConfig[] = fallback;
    if (selectedClassroom?.periodsJson) {
      try {
        const parsed = JSON.parse(selectedClassroom.periodsJson);
        if (Array.isArray(parsed) && parsed.length > 0) base = parsed;
      } catch {
        // ignore invalid json
      }
    }
    return [...base].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [selectedClassroom, isAr]);

  const slots = useMemo(
    () => allSlots.filter((s) => s.classroomId === classroomId),
    [allSlots, classroomId],
  );

  const findTeacherConflict = useCallback(
    (
      teacherName: string | null | undefined,
      dayOfWeek: number,
      startTime: string,
      endTime: string,
      excludeSlotId?: string,
    ) => {
      const trimmed = teacherName?.trim();
      if (!trimmed) return null;
      return (
        allSlots.find(
          (s) =>
            s.id !== excludeSlotId &&
            s.dayOfWeek === dayOfWeek &&
            s.teacherName?.trim() === trimmed &&
            s.startTime < endTime &&
            s.endTime > startTime,
        ) || null
      );
    },
    [allSlots],
  );

  const modalConflict = useMemo(() => {
    if (!cellModal) return null;
    return findTeacherConflict(
      modalTeacherName,
      cellModal.dayOfWeek,
      cellModal.startTime,
      cellModal.endTime,
      cellModal.existingSlot?.id,
    );
  }, [cellModal, modalTeacherName, findTeacherConflict]);

  const load = useCallback(async () => {
    setError('');
    try {
      const [subs, timetable] = await Promise.all([
        apiFetch<SubjectItem[]>('/school-admin/subjects', { schoolId }),
        apiFetch<TimetableSlotItem[]>('/school-admin/timetable', { schoolId }),
      ]);
      setSubjects(subs);
      setAllSlots(timetable);
      if (subs[0]) setModalSubjectId((prev) => prev || subs[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load timetable');
    }
  }, [schoolId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreateSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectName.trim()) return;
    setError('');
    try {
      await apiFetch('/school-admin/subjects', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ name: subjectName, code: subjectCode || undefined }),
      });
      setSubjectName('');
      setSubjectCode('');
      setShowAddSubject(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create subject');
    }
  }

  async function handleDeleteSubject(id: string) {
    setError('');
    try {
      await apiFetch(`/school-admin/subjects/${id}`, { method: 'DELETE', schoolId });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete subject');
    }
  }

  async function handleSaveCellModal(e: React.FormEvent) {
    e.preventDefault();
    if (!cellModal || !classroomId || !modalSubjectId) return;
    setError('');
    setBusy(true);
    try {
      if (cellModal.existingSlot) {
        await apiFetch(`/school-admin/timetable/${cellModal.existingSlot.id}`, {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({
            subjectId: modalSubjectId,
            teacherName: modalTeacherName.trim(),
          }),
        });
      } else {
        await apiFetch('/school-admin/timetable', {
          method: 'POST',
          schoolId,
          body: JSON.stringify({
            classroomId,
            subjectId: modalSubjectId,
            teacherName: modalTeacherName.trim() || undefined,
            dayOfWeek: cellModal.dayOfWeek,
            startTime: cellModal.startTime,
            endTime: cellModal.endTime,
          }),
        });
      }
      setCellModal(null);
      setModalTeacherName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save slot');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSlot(id: string) {
    setError('');
    try {
      await apiFetch(`/school-admin/timetable/${id}`, { method: 'DELETE', schoolId });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete slot');
    }
  }

  async function handleSavePeriods(e: React.FormEvent) {
    e.preventDefault();
    if (!classroomId) return;
    setError('');
    setBusy(true);
    try {
      const sorted = [...periodDraft].sort((a, b) => a.startTime.localeCompare(b.startTime));
      await apiFetch(`/school-admin/classrooms/${classroomId}/periods`, {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({ periodsJson: JSON.stringify(sorted) }),
      });
      setShowPeriodSettings(false);
      await onClassroomUpdated?.();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save periods');
    } finally {
      setBusy(false);
    }
  }

  async function handleDropOnCell(
    dayOfWeek: number,
    startTime: string,
    endTime: string,
    existingSlot?: TimetableSlotItem,
  ) {
    setDragOverKey(null);
    if (!dragPayload || !classroomId) return;
    setError('');
    setBusy(true);
    try {
      if (dragPayload.kind === 'slot') {
        if (existingSlot) {
          if (existingSlot.id === dragPayload.slotId) return;
          await apiFetch('/school-admin/timetable/swap', {
            method: 'POST',
            schoolId,
            body: JSON.stringify({ slotAId: dragPayload.slotId, slotBId: existingSlot.id }),
          });
        } else {
          await apiFetch(`/school-admin/timetable/${dragPayload.slotId}`, {
            method: 'PATCH',
            schoolId,
            body: JSON.stringify({ dayOfWeek, startTime, endTime }),
          });
        }
      } else if (dragPayload.kind === 'subject') {
        if (existingSlot) {
          await apiFetch(`/school-admin/timetable/${existingSlot.id}`, {
            method: 'PATCH',
            schoolId,
            body: JSON.stringify({ subjectId: dragPayload.subjectId }),
          });
        } else {
          await apiFetch('/school-admin/timetable', {
            method: 'POST',
            schoolId,
            body: JSON.stringify({
              classroomId,
              subjectId: dragPayload.subjectId,
              dayOfWeek,
              startTime,
              endTime,
            }),
          });
        }
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update timetable');
    } finally {
      setBusy(false);
      setDragPayload(null);
    }
  }

  const days = isAr ? DAYS_AR : DAYS_EN;

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'الجدول الدراسي الأسبوعي' : 'Weekly Timetable Planner'}
        subtitle={
          isAr
            ? 'اسحب الحصص أو المواد وأفلتها في مربعات الأسبوع (السبت – الأربعاء) للتوزيع أو التبديل'
            : 'Drag and drop subjects or classes across the weekly grid (Sat – Wed)'
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-56">
            <Select value={classroomId} onChange={(e) => setClassroomId(e.target.value)}>
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade.name} — {c.name}
                </option>
              ))}
            </Select>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setShowAddSubject((v) => !v)}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'إضافة مادة' : 'Add Subject'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setPeriodDraft(periods.map((p) => ({ ...p })));
              setShowPeriodSettings(true);
            }}
          >
            <Settings className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'إعدادات الحصص والأوقات' : 'Period & Break Times'}</span>
          </Button>
        </div>
      </div>

      <ErrorBanner message={error} />

      {subjects.length > 0 && (
        <Surface className="p-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-academic-muted">
            {isAr ? 'المواد (اسحبها إلى الجدول):' : 'Subjects (drag to grid):'}
          </span>
          {subjects.map((sub) => (
            <div
              key={sub.id}
              draggable
              onDragStart={() => setDragPayload({ kind: 'subject', subjectId: sub.id })}
              onDragEnd={() => {
                setDragPayload(null);
                setDragOverKey(null);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-academic-border bg-academic-surface hover:border-academic-primary hover:bg-academic-selected/50 cursor-grab active:cursor-grabbing text-[12px] font-medium text-academic-text transition-colors duration-150 select-none"
            >
              <GripVertical className="w-3 h-3 text-academic-muted" strokeWidth={1.75} />
              <span>{sub.name}</span>
              {sub.code && (
                <span className="text-[10px] font-mono text-academic-muted">{sub.code}</span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmState({
                    title: isAr ? 'حذف المادة الدراسية' : 'Delete Subject',
                    message: isAr
                      ? `هل أنت متأكد من حذف مادة "${sub.name}"؟ سيتم حذف الحصص المرتبطة بها من الجدول.`
                      : `Delete subject "${sub.name}"?`,
                    onConfirm: () => handleDeleteSubject(sub.id),
                  });
                }}
                className="ms-0.5 p-0.5 rounded text-academic-muted hover:text-red-700 hover:bg-red-50 transition-colors"
                title={isAr ? 'حذف المادة' : 'Delete subject'}
              >
                <X className="w-3 h-3" strokeWidth={1.75} />
              </button>
            </div>
          ))}
        </Surface>
      )}

      <Surface className="overflow-x-auto">
        <div
          className="w-full min-w-[740px]"
          style={{
            display: 'grid',
            gridTemplateColumns: `92px ${periods
              .map((p) => (p.isBreak ? '52px' : 'minmax(0, 1fr)'))
              .join(' ')}`,
          }}
        >
          <div className="p-2.5 text-[11px] font-semibold text-academic-muted border-b border-e border-academic-border bg-academic-bg/70 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span className="truncate">{isAr ? 'اليوم' : 'Day'}</span>
          </div>
          {periods.map((period) => (
            <div
              key={`hdr-${period.id}`}
              className={`p-2 border-b border-e last:border-e-0 border-academic-border flex flex-col justify-center ${
                period.isBreak ? 'bg-[#F7F3EA]/70 items-center text-center' : 'bg-academic-bg/70'
              }`}
            >
              <span
                className={`text-[11px] font-semibold truncate w-full ${
                  period.isBreak ? 'text-academic-accent' : 'text-academic-text'
                }`}
              >
                {period.label}
              </span>
              {period.isBreak ? (
                <span className="text-[9px] font-mono text-academic-muted leading-tight mt-0.5">
                  {period.startTime}
                  <br />
                  {period.endTime}
                </span>
              ) : (
                <span className="text-[10px] font-mono text-academic-muted mt-0.5 truncate">
                  {period.startTime} – {period.endTime}
                </span>
              )}
            </div>
          ))}

          {days.map((dayName, dayIdx) => (
            <div key={`row-${dayIdx}`} className="contents">
              <div className="px-2.5 py-2 h-[84px] border-b border-e border-academic-border bg-academic-bg/30 flex items-center">
                <span className="text-[12px] font-semibold text-academic-text truncate">
                  {dayName}
                </span>
              </div>

              {periods.map((period) => {
                if (period.isBreak) {
                  return (
                    <div
                      key={`brk-${dayIdx}-${period.id}`}
                      className="h-[84px] border-b border-e last:border-e-0 border-academic-border bg-[#F7F3EA]/40 flex items-center justify-center px-0.5"
                    >
                      <span className="text-[10px] font-medium text-academic-muted text-center truncate">
                        {period.label}
                      </span>
                    </div>
                  );
                }

                const cellKey = `${dayIdx}-${period.startTime}-${period.endTime}`;
                const slot = slots.find(
                  (s) =>
                    s.dayOfWeek === dayIdx &&
                    s.startTime === period.startTime &&
                    s.endTime === period.endTime,
                );
                const isOver = dragOverKey === cellKey;

                return (
                  <div
                    key={cellKey}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverKey !== cellKey) setDragOverKey(cellKey);
                    }}
                    onDragLeave={() => {
                      if (dragOverKey === cellKey) setDragOverKey(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropOnCell(dayIdx, period.startTime, period.endTime, slot);
                    }}
                    className={`p-1 h-[84px] border-b border-e last:border-e-0 border-academic-border transition-colors duration-150 ${
                      isOver
                        ? 'bg-academic-selected/70 ring-2 ring-inset ring-academic-primary/50'
                        : 'bg-academic-surface hover:bg-academic-bg/30'
                    }`}
                  >
                    {slot ? (
                      <div
                        draggable
                        onDragStart={() => setDragPayload({ kind: 'slot', slotId: slot.id })}
                        onDragEnd={() => {
                          setDragPayload(null);
                          setDragOverKey(null);
                        }}
                        onClick={() => {
                          setModalSubjectId(slot.subject.id);
                          setModalTeacherName(slot.teacherName || '');
                          setCellModal({
                            dayOfWeek: dayIdx,
                            startTime: period.startTime,
                            endTime: period.endTime,
                            existingSlot: slot,
                          });
                        }}
                        className={`group h-full p-2 rounded-[4px] border border-s-[3px] cursor-grab active:cursor-grabbing flex flex-col justify-between transition-colors duration-150 ${
                          findTeacherConflict(
                            slot.teacherName,
                            dayIdx,
                            period.startTime,
                            period.endTime,
                            slot.id,
                          )
                            ? 'border-red-300 border-s-red-600 bg-red-50/70 hover:bg-red-50'
                            : 'border-academic-primary/25 border-s-academic-primary bg-academic-selected/50 hover:bg-academic-selected'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1 min-w-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <GripVertical
                              className="w-3.5 h-3.5 text-academic-primary/60 shrink-0"
                              strokeWidth={1.75}
                            />
                            <span className="text-[12px] font-semibold text-academic-primary truncate">
                              {slot.subject.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmState({
                                title: isAr ? 'حذف الحصة' : 'Delete Class Slot',
                                message: isAr
                                  ? `هل تريد حذف حصة "${slot.subject.name}" من الجدول؟`
                                  : `Remove "${slot.subject.name}" from timetable?`,
                                onConfirm: () => handleDeleteSlot(slot.id),
                              });
                            }}
                            className="opacity-0 group-hover:opacity-100 text-academic-muted hover:text-red-700 transition-opacity duration-150 shrink-0"
                            title={isAr ? 'حذف الحصة' : 'Delete'}
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-academic-muted min-w-0">
                          <User className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                          <span className="truncate">
                            {slot.teacherName || (isAr ? 'بدون مدرس' : 'No teacher')}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={subjects.length === 0}
                        onClick={() => {
                          if (!modalSubjectId && subjects[0]) setModalSubjectId(subjects[0].id);
                          setModalTeacherName('');
                          setCellModal({
                            dayOfWeek: dayIdx,
                            startTime: period.startTime,
                            endTime: period.endTime,
                          });
                        }}
                        className="group w-full h-full rounded-[4px] border border-dashed border-academic-border/70 hover:border-academic-primary/50 hover:bg-academic-selected/25 flex flex-col items-center justify-center gap-1 text-academic-muted hover:text-academic-primary transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Plus
                          className="w-4 h-4 opacity-50 group-hover:opacity-100"
                          strokeWidth={1.75}
                        />
                        <span className="text-[10px] opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                          {subjects.length === 0
                            ? isAr
                              ? 'أضف مادة أولاً'
                              : 'Add subject'
                            : isAr
                              ? 'إضافة حصة'
                              : 'Add class'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </Surface>

      <AddSubjectModal
        open={showAddSubject}
        subjectName={subjectName}
        subjectCode={subjectCode}
        locale={locale}
        onChangeName={setSubjectName}
        onChangeCode={setSubjectCode}
        onSubmit={handleCreateSubject}
        onClose={() => setShowAddSubject(false)}
      />

      <SlotModal
        cellModal={cellModal}
        days={days}
        subjects={subjects}
        teacherSuggestions={teacherSuggestions}
        subjectId={modalSubjectId}
        teacherName={modalTeacherName}
        conflictSlot={modalConflict}
        busy={busy}
        locale={locale}
        onChangeSubjectId={setModalSubjectId}
        onChangeTeacherName={setModalTeacherName}
        onSubmit={handleSaveCellModal}
        onRequestDelete={(target) =>
          setConfirmState({
            title: isAr ? 'حذف الحصة' : 'Delete Class Slot',
            message: isAr
              ? `هل تريد حذف حصة "${target.subject.name}" من الجدول؟`
              : `Remove "${target.subject.name}" from timetable?`,
            onConfirm: async () => {
              await handleDeleteSlot(target.id);
              setCellModal(null);
            },
          })
        }
        onClose={() => setCellModal(null)}
      />

      <PeriodSettingsModal
        open={showPeriodSettings}
        classroomLabel={`${selectedClassroom?.grade.name ?? ''} ${selectedClassroom?.name ?? ''}`}
        periodDraft={periodDraft}
        busy={busy}
        locale={locale}
        onChangeDraft={setPeriodDraft}
        onSubmit={handleSavePeriods}
        onClose={() => setShowPeriodSettings(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={isAr ? 'حذف' : 'Delete'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        loading={busy}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setBusy(true);
          try {
            await confirmState.onConfirm();
            setConfirmState(null);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
