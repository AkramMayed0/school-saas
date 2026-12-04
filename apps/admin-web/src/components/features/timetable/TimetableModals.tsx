'use client';

import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { Locale } from '@/lib/design-tokens';
import { Button, Input, Modal, Select } from '@/components/ui';

export interface PeriodConfig {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
  isBreak?: boolean;
}

export interface SubjectItem {
  id: string;
  name: string;
  code?: string | null;
}

export interface TimetableSlotItem {
  id: string;
  classroomId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  teacherName?: string | null;
  room?: string | null;
  subject: SubjectItem;
  classroom: { name: string; grade: { name: string } };
}

export function AddSubjectModal({
  open,
  subjectName,
  subjectCode,
  locale,
  onChangeName,
  onChangeCode,
  onSubmit,
  onClose,
}: {
  open: boolean;
  subjectName: string;
  subjectCode: string;
  locale: Locale;
  onChangeName: (v: string) => void;
  onChangeCode: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  const isAr = locale === 'ar';
  return (
    <Modal
      open={open}
      title={isAr ? 'إضافة مادة دراسية' : 'Add Subject'}
      subtitle={isAr ? 'أضف المادة لتظهر في شريط الجدول' : 'Add a subject to use in the timetable'}
      onClose={onClose}
    >
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'اسم المادة' : 'Subject Name'}
          </label>
          <Input
            required
            placeholder={isAr ? 'مثال: الرياضيات' : 'e.g. Mathematics'}
            value={subjectName}
            onChange={(e) => onChangeName(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'الرمز (اختياري)' : 'Code (optional)'}
          </label>
          <Input
            placeholder={isAr ? 'مثال: MATH-101' : 'e.g. MATH-101'}
            value={subjectCode}
            onChange={(e) => onChangeCode(e.target.value)}
          />
        </div>
        <Button type="submit" size="sm" className="w-full">
          {isAr ? 'حفظ المادة' : 'Save Subject'}
        </Button>
      </form>
    </Modal>
  );
}

export function SlotModal({
  cellModal,
  days,
  subjects,
  teacherSuggestions,
  subjectId,
  teacherName,
  conflictSlot,
  busy,
  locale,
  onChangeSubjectId,
  onChangeTeacherName,
  onSubmit,
  onRequestDelete,
  onClose,
}: {
  cellModal: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    existingSlot?: TimetableSlotItem;
  } | null;
  days: string[];
  subjects: SubjectItem[];
  teacherSuggestions: string[];
  subjectId: string;
  teacherName: string;
  conflictSlot?: TimetableSlotItem | null;
  busy: boolean;
  locale: Locale;
  onChangeSubjectId: (v: string) => void;
  onChangeTeacherName: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onRequestDelete: (slot: TimetableSlotItem) => void;
  onClose: () => void;
}) {
  const isAr = locale === 'ar';
  return (
    <Modal
      open={Boolean(cellModal)}
      title={
        cellModal?.existingSlot
          ? isAr
            ? 'تعديل الحصة'
            : 'Edit Class Slot'
          : isAr
            ? 'إضافة حصة'
            : 'Schedule Class'
      }
      subtitle={
        cellModal
          ? `${days[cellModal.dayOfWeek]} · ${cellModal.startTime} – ${cellModal.endTime}`
          : undefined
      }
      onClose={onClose}
    >
      {cellModal && (
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'المادة الدراسية' : 'Subject'}
            </label>
            <Select value={subjectId} onChange={(e) => onChangeSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'اسم المدرس' : 'Teacher Name'}
            </label>
            <Select value={teacherName} onChange={(e) => onChangeTeacherName(e.target.value)}>
              <option value="">{isAr ? 'بدون مدرس' : 'No teacher'}</option>
              {teacherName && !teacherSuggestions.includes(teacherName) && (
                <option value={teacherName}>{teacherName}</option>
              )}
              {teacherSuggestions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </div>
          {conflictSlot && (
            <div className="flex items-start gap-2 rounded-[4px] border border-red-300 bg-red-50 px-3 py-2 text-[12px] text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
              <span>
                {isAr
                  ? `تنبيه: المدرس "${teacherName.trim()}" لديه حصة "${conflictSlot.subject.name}" مسجلة مسبقاً في نفس الوقت لدى (${conflictSlot.classroom.grade.name} — ${conflictSlot.classroom.name}).`
                  : `Conflict: "${teacherName.trim()}" already teaches "${conflictSlot.subject.name}" at this time in ${conflictSlot.classroom.grade.name} — ${conflictSlot.classroom.name}.`}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 pt-1">
            <Button
              type="submit"
              size="sm"
              disabled={busy}
              className="flex-1"
            >
              {busy ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ الحصة' : 'Save Slot'}
            </Button>
            {cellModal.existingSlot && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => onRequestDelete(cellModal.existingSlot!)}
              >
                <Trash2 className="w-3.5 h-3.5 text-red-700" strokeWidth={1.75} />
              </Button>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}

export function PeriodSettingsModal({
  open,
  classroomLabel,
  periodDraft,
  busy,
  locale,
  onChangeDraft,
  onSubmit,
  onClose,
}: {
  open: boolean;
  classroomLabel: string;
  periodDraft: PeriodConfig[];
  busy: boolean;
  locale: Locale;
  onChangeDraft: React.Dispatch<React.SetStateAction<PeriodConfig[]>>;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  const isAr = locale === 'ar';
  return (
    <Modal
      open={open}
      maxWidthClass="max-w-xl"
      title={
        isAr
          ? `إعدادات الحصص والراحة — ${classroomLabel}`
          : `Period & Break Settings — ${classroomLabel}`
      }
      subtitle={
        isAr
          ? 'حدد أوقات كل حصة وفترة الراحة الخاصة بهذا الفصل'
          : 'Customize period times and break intervals for this classroom'
      }
      onClose={onClose}
    >
      <form onSubmit={onSubmit} className="space-y-2.5 pe-1">
        {periodDraft.map((p, idx) => (
          <div
            key={p.id}
            className={`grid grid-cols-12 items-center gap-2 p-2 rounded-[4px] border ${
              p.isBreak
                ? 'border-academic-accent/40 bg-[#F7F3EA]/60'
                : 'border-academic-border bg-academic-bg/40'
            }`}
          >
            <Input
              required
              value={p.label}
              onChange={(e) => {
                const next = [...periodDraft];
                next[idx] = { ...p, label: e.target.value };
                onChangeDraft(next);
              }}
              placeholder={isAr ? 'الاسم' : 'Label'}
              className="col-span-5 h-8 text-[12px]"
            />
            <Input
              required
              type="time"
              value={p.startTime}
              onChange={(e) => {
                const next = [...periodDraft];
                next[idx] = { ...p, startTime: e.target.value };
                onChangeDraft(next);
              }}
              onBlur={() =>
                onChangeDraft((prev) =>
                  [...prev].sort((a, b) => a.startTime.localeCompare(b.startTime)),
                )
              }
              className="col-span-3 h-8 text-[12px]"
            />
            <Input
              required
              type="time"
              value={p.endTime}
              onChange={(e) => {
                const next = [...periodDraft];
                next[idx] = { ...p, endTime: e.target.value };
                onChangeDraft(next);
              }}
              className="col-span-3 h-8 text-[12px]"
            />
            <div className="col-span-1 flex items-center justify-end">
              <button
                type="button"
                onClick={() => onChangeDraft(periodDraft.filter((_, i) => i !== idx))}
                className="p-1.5 rounded-[4px] border border-academic-border text-academic-muted hover:text-red-700"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        ))}

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              onChangeDraft((prev) =>
                [
                  ...prev,
                  {
                    id: `p-${Date.now()}`,
                    label: isAr
                      ? `الحصة ${prev.filter((x) => !x.isBreak).length + 1}`
                      : `Period ${prev.filter((x) => !x.isBreak).length + 1}`,
                    startTime: '13:20',
                    endTime: '14:05',
                    isBreak: false,
                  },
                ].sort((a, b) => a.startTime.localeCompare(b.startTime)),
              )
            }
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'إضافة حصة' : 'Add Period'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              onChangeDraft((prev) =>
                [
                  ...prev,
                  {
                    id: `brk-${Date.now()}`,
                    label: isAr ? 'راحة' : 'Break',
                    startTime: '10:25',
                    endTime: '10:50',
                    isBreak: true,
                  },
                ].sort((a, b) => a.startTime.localeCompare(b.startTime)),
              )
            }
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'إضافة راحة' : 'Add Break'}</span>
          </Button>
          <div className="flex-1" />
          <Button type="submit" size="sm" disabled={busy}>
            {busy
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : isAr
                ? 'حفظ الأوقات للفصل'
                : 'Save Schedule'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
