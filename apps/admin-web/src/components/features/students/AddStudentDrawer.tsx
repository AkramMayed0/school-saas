'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { Button, Drawer, ErrorBanner, Input, Select, Surface } from '@/components/ui';

export function AddStudentDrawer({
  open,
  schoolId,
  classrooms,
  locale,
  onClose,
  onCreated,
}: {
  open: boolean;
  schoolId: string;
  classrooms: { id: string; name: string; grade: { name: string } }[];
  locale: Locale;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [fullName, setFullName] = useState('');
  const [academicCode, setAcademicCode] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [classroomId, setClassroomId] = useState('');
  const [inviteMaxUses, setInviteMaxUses] = useState('2');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdResult, setCreatedResult] = useState<{
    fullName: string;
    academicCode: string;
    credentials: { username: string; temporaryPassword: string };
    parentInviteCode: string;
  } | null>(null);
  const [copied, setCopied] = useState('');

  function copyVal(key: string, val: string) {
    navigator.clipboard?.writeText(val);
    setCopied(key);
    setTimeout(() => setCopied(''), 1500);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<NonNullable<typeof createdResult>>('/school-admin/students', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          fullName,
          academicCode: academicCode.trim() || undefined,
          birthDate: birthDate.trim() || undefined,
          district: district.trim() || undefined,
          address: address.trim() || undefined,
          guardianPhone: guardianPhone.trim() || undefined,
          studentPhone: studentPhone.trim() || undefined,
          classroomId: classroomId || undefined,
          inviteMaxUses: Number(inviteMaxUses) || 2,
        }),
      });
      setCreatedResult(res);
      setFullName('');
      setAcademicCode('');
      setBirthDate('');
      setDistrict('');
      setAddress('');
      setGuardianPhone('');
      setStudentPhone('');
      await onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create student');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Drawer
      open={open}
      maxWidthClass="max-w-md"
      title={isAr ? 'تسجيل طالب جديد' : 'Enroll New Student'}
      subtitle={
        isAr
          ? 'يولّد النظام تلقائياً حساب الطالب وكود ربط ولي الأمر'
          : 'Automatically generates student login and parent invite code'
      }
      onClose={() => {
        setCreatedResult(null);
        onClose();
      }}
    >
      <ErrorBanner message={error} />

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'اسم الطالب الكامل *' : 'Full Name *'}
          </label>
          <Input
            required
            placeholder={isAr ? 'مثال: عبدالرحمن خالد السعيد' : 'Full name'}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>

        <div>
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'الرقم الأكاديمي (اختياري)' : 'Academic Code (Optional)'}
          </label>
          <Input
            placeholder={
              isAr ? 'مثال: STU-405 (يولّد تلقائياً إن تُرك فارغاً)' : 'Auto-generated if empty'
            }
            value={academicCode}
            onChange={(e) => setAcademicCode(e.target.value)}
          />
        </div>

        <div className="p-3 rounded-[4px] border border-academic-border bg-academic-bg/40 space-y-2.5">
          <div>
            <p className="text-[12px] font-semibold text-academic-text">
              {isAr ? 'بيانات الطالب والسكن والتواصل' : 'Student Personal & Contact Info'}
            </p>
            <p className="text-[11px] text-academic-muted">
              {isAr
                ? 'بيانات سجل المدرسة فقط (لا تُستخدم للدخول أو المراسلة)'
                : 'School record fields only (not used for login or messaging)'}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'تاريخ الميلاد' : 'Date of Birth'}
              </label>
              <Input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'المنطقة / الحي' : 'District / Area'}
              </label>
              <Input
                placeholder={isAr ? 'مثال: حي النرجس' : 'District'}
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'عنوان السكن' : 'Residence Address'}
            </label>
            <Input
              placeholder={isAr ? 'الشارع، المعلم القريب، رقم المنزل...' : 'Street / Address'}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'رقم جوال ولي الأمر / الطوارئ' : 'Guardian / Emergency Phone'}
              </label>
              <Input
                type="tel"
                placeholder="05xxxxxxxx"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'رقم جوال الطالب (إن وجد)' : 'Student Phone (Optional)'}
              </label>
              <Input
                type="tel"
                placeholder="05xxxxxxxx"
                value={studentPhone}
                onChange={(e) => setStudentPhone(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'الصف والفصل الدراسي' : 'Classroom'}
          </label>
          <Select value={classroomId} onChange={(e) => setClassroomId(e.target.value)}>
            <option value="">{isAr ? 'بدون فصل حالياً' : 'Unassigned'}</option>
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.grade.name} — {c.name}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'الحد الأقصى لاستخدام كود ولي الأمر (الأب / الأم)' : 'Max Parent Invite Uses'}
          </label>
          <Select value={inviteMaxUses} onChange={(e) => setInviteMaxUses(e.target.value)}>
            <option value="1">{isAr ? '1 (ولي أمر واحد)' : '1 parent'}</option>
            <option value="2">{isAr ? '2 (الأب والأم)' : '2 parents'}</option>
            <option value="3">3</option>
          </Select>
        </div>

        <Button type="submit" disabled={loading} className="w-full">
          {loading
            ? isAr
              ? 'جاري التسجيل...'
              : 'Enrolling...'
            : isAr
              ? 'تسجيل الطالب وتوليد الأكواد'
              : 'Enroll Student'}
        </Button>
      </form>

      {createdResult && (
        <Surface className="p-3.5 bg-academic-selected/50 border-academic-primary/30 space-y-2.5">
          <p className="text-[13px] font-semibold text-academic-primary">
            {isAr ? `تم تسجيل: ${createdResult.fullName}` : `Enrolled: ${createdResult.fullName}`}
          </p>
          <div className="space-y-1.5 text-[12px]">
            <div className="bg-academic-surface p-2 rounded-[4px] border border-academic-border flex items-center justify-between">
              <span>
                {isAr ? 'اسم المستخدم:' : 'Username:'}{' '}
                <strong className="font-mono">{createdResult.credentials.username}</strong>
              </span>
              <button
                type="button"
                onClick={() => copyVal('u', createdResult.credentials.username)}
              >
                {copied === 'u' ? (
                  <Check className="w-3.5 h-3.5 text-academic-primary" strokeWidth={2} />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                )}
              </button>
            </div>
            <div className="bg-academic-surface p-2 rounded-[4px] border border-academic-border flex items-center justify-between">
              <span>
                {isAr ? 'كلمة المرور المؤقتة:' : 'Temp Password:'}{' '}
                <strong className="font-mono">{createdResult.credentials.temporaryPassword}</strong>
              </span>
              <button
                type="button"
                onClick={() => copyVal('p', createdResult.credentials.temporaryPassword)}
              >
                {copied === 'p' ? (
                  <Check className="w-3.5 h-3.5 text-academic-primary" strokeWidth={2} />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                )}
              </button>
            </div>
            <div className="bg-academic-surface p-2 rounded-[4px] border border-academic-border flex items-center justify-between">
              <span>
                {isAr ? 'كود ولي الأمر:' : 'Parent Code:'}{' '}
                <strong className="font-mono text-academic-primary">
                  {createdResult.parentInviteCode}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => copyVal('c', createdResult.parentInviteCode)}
              >
                {copied === 'c' ? (
                  <Check className="w-3.5 h-3.5 text-academic-primary" strokeWidth={2} />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>
        </Surface>
      )}
    </Drawer>
  );
}
