'use client';

import { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, Plus, UserCheck, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { exportToCsv } from '@/lib/csv';
import { Locale } from '@/lib/design-tokens';
import {
  Button,
  ConfirmDialog,
  Drawer,
  EmptyState,
  Input,
  Select,
  Surface,
} from '@/components/ui';

export interface ClassroomItem {
  id: string;
  name: string;
  capacity?: number | null;
  homeroomTeacherId?: string | null;
  homeroomTeacherName?: string | null;
  grade: { name: string };
  academicYear: { name: string };
  _count: { students: number };
}

export interface ClassroomStudentSummary {
  id: string;
  academicCode: string;
  parentInviteCode: string;
  guardianPhone?: string | null;
  seatBookedPaid?: boolean;
  user: { id: string; username: string; fullName: string };
  classroom?: { id?: string; name: string; grade: { name: string } } | null;
}

export function ClassroomDetailDrawer({
  room,
  schoolId,
  students,
  teacherOptions,
  activeModules,
  locale,
  onClose,
  onRefresh,
  onSelectStudent,
  onOpenTimetable,
  onError,
}: {
  room: ClassroomItem | null;
  schoolId: string;
  students: ClassroomStudentSummary[];
  teacherOptions: { id: string; user: { id: string; fullName: string } }[];
  activeModules: string[];
  locale: Locale;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onSelectStudent?: (studentId: string) => void;
  onOpenTimetable?: () => void;
  onError: (msg: string) => void;
}) {
  const isAr = locale === 'ar';
  const [homeroomInput, setHomeroomInput] = useState('');
  const [assignStudentId, setAssignStudentId] = useState('');
  const [busy, setBusy] = useState(false);
  const [todayAttendance, setTodayAttendance] = useState<{
    present: number;
    absent: number;
    total: number;
  } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<ClassroomStudentSummary | null>(null);

  const roomStudents = useMemo(() => {
    if (!room) return [];
    return students.filter(
      (s) =>
        s.classroom?.id === room.id ||
        (s.classroom?.name === room.name && s.classroom?.grade.name === room.grade.name),
    );
  }, [students, room]);

  const otherStudents = useMemo(() => {
    const inRoom = new Set(roomStudents.map((s) => s.id));
    return students.filter((s) => !inRoom.has(s.id));
  }, [students, roomStudents]);

  useEffect(() => {
    if (!room) {
      setTodayAttendance(null);
      return;
    }
    setHomeroomInput(room.homeroomTeacherName || '');
    setAssignStudentId('');
    if (activeModules.includes('ATTENDANCE')) {
      const today = new Date().toISOString().slice(0, 10);
      apiFetch<{ status: string }[]>(`/attendance/classroom/${room.id}?date=${today}`, {
        schoolId,
      })
        .then((rows) => {
          setTodayAttendance({
            present: rows.filter((r) => r.status === 'PRESENT').length,
            absent: rows.filter((r) => r.status === 'ABSENT').length,
            total: rows.length,
          });
        })
        .catch(() => setTodayAttendance(null));
    }
  }, [room, activeModules, schoolId]);

  if (!room) return null;

  return (
    <>
      <Drawer
        open={Boolean(room)}
        title={`${room.grade.name} — ${room.name}`}
        subtitle={`${room.academicYear.name} · ${roomStudents.length} ${isAr ? 'طالب' : 'students'}`}
        onClose={onClose}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <Surface className="p-3 bg-academic-bg/40">
            <span className="text-[11px] text-academic-muted block">
              {isAr ? 'عدد طلاب الفصل' : 'Enrolled Students'}
            </span>
            <span className="text-[20px] font-semibold font-mono text-academic-text">
              {roomStudents.length}
            </span>
          </Surface>
          <Surface className="p-3 bg-academic-bg/40">
            <span className="text-[11px] text-academic-muted block">
              {isAr ? 'حضور اليوم' : "Today's Attendance"}
            </span>
            {todayAttendance ? (
              <span className="text-[13px] font-semibold font-mono text-academic-primary">
                {todayAttendance.present} {isAr ? 'حاضر' : 'Present'} ·{' '}
                <span className="text-red-700">
                  {todayAttendance.absent} {isAr ? 'غائب' : 'Absent'}
                </span>
              </span>
            ) : (
              <span className="text-[12px] text-academic-muted">
                {isAr ? 'لم يُسجّل بعد' : 'Not recorded'}
              </span>
            )}
          </Surface>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenTimetable && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                onClose();
                onOpenTimetable();
              }}
            >
              <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isAr ? 'فتح الجدول الدراسي' : 'Open Timetable'}</span>
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={roomStudents.length === 0}
            onClick={() =>
              exportToCsv(
                `classroom-${room.name}.csv`,
                isAr
                  ? ['الاسم الكامل', 'الرقم الأكاديمي', 'اسم المستخدم', 'جوال ولي الأمر', 'كود ولي الأمر']
                  : ['Full Name', 'Academic Code', 'Username', 'Guardian Phone', 'Parent Code'],
                roomStudents.map((s) => [
                  s.user.fullName,
                  s.academicCode,
                  s.user.username,
                  s.guardianPhone ?? '',
                  s.parentInviteCode,
                ]),
              )
            }
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'تصدير كشف الفصل' : 'Export Roster'}</span>
          </Button>
        </div>

        <Surface className="p-3.5 space-y-2.5 bg-academic-bg/40">
          <div className="flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
            <p className="text-[12px] font-semibold text-academic-text">
              {isAr ? 'مربي / مشرف الفصل' : 'Homeroom Teacher / Supervisor'}
            </p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              onError('');
              try {
                const matched = teacherOptions.find(
                  (t) => t.user.fullName === homeroomInput.trim(),
                );
                await apiFetch(`/school-admin/classrooms/${room.id}`, {
                  method: 'PATCH',
                  schoolId,
                  body: JSON.stringify({
                    homeroomTeacherId: matched?.user.id || null,
                    homeroomTeacherName: homeroomInput.trim() || null,
                  }),
                });
                await onRefresh();
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to update homeroom');
              } finally {
                setBusy(false);
              }
            }}
            className="flex items-center gap-2"
          >
            <Select
              value={homeroomInput}
              onChange={(e) => setHomeroomInput(e.target.value)}
              className="flex-1 text-[12px]"
            >
              <option value="">{isAr ? 'بدون مربي فصل' : 'No homeroom teacher'}</option>
              {homeroomInput &&
                !teacherOptions.some((t) => t.user.fullName === homeroomInput) && (
                  <option value={homeroomInput}>{homeroomInput}</option>
                )}
              {teacherOptions.map((t) => (
                <option key={t.id} value={t.user.fullName}>
                  {t.user.fullName}
                </option>
              ))}
            </Select>
            <Button type="submit" size="sm" disabled={busy}>
              {isAr ? 'حفظ' : 'Save'}
            </Button>
          </form>
        </Surface>

        {otherStudents.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-academic-muted uppercase">
              {isAr ? 'إضافة أو نقل طالب إلى هذا الفصل' : 'Assign Student to Classroom'}
            </p>
            <div className="flex items-center gap-2">
              <Select
                value={assignStudentId}
                onChange={(e) => setAssignStudentId(e.target.value)}
                className="flex-1 text-[12px]"
              >
                <option value="">{isAr ? 'اختر طالباً...' : 'Select a student...'}</option>
                {otherStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user.fullName} (
                    {s.classroom ? s.classroom.name : isAr ? 'بدون فصل' : 'Unassigned'})
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                size="sm"
                disabled={!assignStudentId || busy}
                onClick={async () => {
                  if (!assignStudentId) return;
                  setBusy(true);
                  try {
                    await apiFetch(`/school-admin/students/${assignStudentId}`, {
                      method: 'PATCH',
                      schoolId,
                      body: JSON.stringify({ classroomId: room.id }),
                    });
                    setAssignStudentId('');
                    await onRefresh();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'إضافة' : 'Add'}</span>
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-[11px] font-medium text-academic-muted uppercase">
            {isAr ? `طلاب الفصل (${roomStudents.length})` : `Students (${roomStudents.length})`}
          </p>
          {roomStudents.length === 0 ? (
            <EmptyState
              title={isAr ? 'لا يوجد طلاب في هذا الفصل بعد' : 'No students in this classroom'}
            />
          ) : (
            <Surface className="divide-y divide-academic-border">
              {roomStudents.map((st) => (
                <div
                  key={st.id}
                  onClick={() => {
                    onClose();
                    onSelectStudent?.(st.id);
                  }}
                  className="group p-3 flex items-center justify-between gap-2 hover:bg-academic-bg cursor-pointer transition-colors duration-150"
                >
                  <div>
                    <p className="text-[13px] font-medium text-academic-primary">
                      {st.user.fullName}
                    </p>
                    <p className="text-[11px] font-mono text-academic-muted mt-0.5">
                      {st.academicCode}
                      {st.guardianPhone ? ` · ${st.guardianPhone}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmRemove(st);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-[4px] text-academic-muted hover:text-red-700 transition-opacity"
                    title={isAr ? 'إزالة من الفصل' : 'Remove from classroom'}
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </Surface>
          )}
        </div>
      </Drawer>

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title={isAr ? 'إزالة الطالب من الفصل' : 'Remove Student'}
        message={
          confirmRemove
            ? isAr
              ? `هل تريد إزالة الطالب "${confirmRemove.user.fullName}" من فصل ${room.name}؟ (لن يُحذف حساب الطالب، سيصبح بدون فصل فقط)`
              : `Remove "${confirmRemove.user.fullName}" from ${room.name}?`
            : ''
        }
        confirmLabel={isAr ? 'إزالة' : 'Remove'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        loading={busy}
        onCancel={() => setConfirmRemove(null)}
        onConfirm={async () => {
          if (!confirmRemove) return;
          setBusy(true);
          try {
            await apiFetch(`/school-admin/students/${confirmRemove.id}`, {
              method: 'PATCH',
              schoolId,
              body: JSON.stringify({ classroomId: null }),
            });
            setConfirmRemove(null);
            await onRefresh();
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
