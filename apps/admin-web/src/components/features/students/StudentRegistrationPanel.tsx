'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, UserPlus } from 'lucide-react';
import {
  DEFAULT_STUDENT_POLICY_CONFIG,
  SchoolEnrollmentConfig,
  SchoolStudentPolicyConfig,
  StudentLifecycleStatus,
  StudentScholarshipInfo,
} from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import {
  Button,
  ErrorBanner,
  Input,
  PageHeader,
  Select,
  Surface,
} from '@/components/ui';
import {
  CustomFieldDefinition,
  DynamicFieldsForm,
  getCoreFieldConfig,
  SchoolFieldOverride,
} from '@/components/features/settings/DynamicFieldsForm';

export function StudentRegistrationPanel({
  schoolId,
  grades,
  classrooms,
  customFieldDefs = [],
  fieldOverrides = [],
  studentPolicy = DEFAULT_STUDENT_POLICY_CONFIG,
  locale,
  onCreated,
}: {
  schoolId: string;
  grades: { id: string; name: string }[];
  classrooms: { id: string; name: string; grade: { name: string } }[];
  customFieldDefs?: CustomFieldDefinition[];
  fieldOverrides?: SchoolFieldOverride[];
  studentPolicy?: SchoolStudentPolicyConfig;
  locale: Locale;
  onCreated?: () => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [fullName, setFullName] = useState('');
  const [academicCode, setAcademicCode] = useState('');
  const [enrollmentNumber, setEnrollmentNumber] = useState('');
  const [genderTrack, setGenderTrack] = useState<'BOYS' | 'GIRLS'>('BOYS');
  const [studyMode, setStudyMode] = useState<'REGULAR' | 'HOMESCHOOL'>('REGULAR');
  const [enrollmentType, setEnrollmentType] = useState<'NEW' | 'TRANSFERRED' | 'REPEATING'>('NEW');
  const [seatBookedPaid, setSeatBookedPaid] = useState(false);
  const [registrationFeeAmount, setRegistrationFeeAmount] = useState(
    String(studentPolicy.defaultRegistrationFee ?? 0),
  );
  const [hasScholarship, setHasScholarship] = useState(false);
  const [schName, setSchName] = useState('');
  const [schType, setSchType] = useState('تفوق دراسي');
  const [schDiscount, setSchDiscount] = useState('50');
  const [schMinGrade, setSchMinGrade] = useState('90');
  const [schRequestedTrack, setSchRequestedTrack] = useState('');
  const [schNotes, setSchNotes] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [assignMode, setAssignMode] = useState<'GRADE_AUTO' | 'CLASSROOM'>('GRADE_AUTO');
  const [gradeId, setGradeId] = useState('');
  const [classroomId, setClassroomId] = useState('');
  const [status, setStatus] = useState<StudentLifecycleStatus>('PROVISIONAL');
  const [reservationEnabled, setReservationEnabled] = useState(false);
  const [withReservationFee, setWithReservationFee] = useState(false);
  const [reservationFeeAmount, setReservationFeeAmount] = useState('0');
  const [inviteMaxUses, setInviteMaxUses] = useState('2');
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdResult, setCreatedResult] = useState<{
    fullName: string;
    academicCode: string;
    credentials: { username: string; temporaryPassword: string };
    parentInviteCode: string;
  } | null>(null);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    if (!schoolId) return;
    apiFetch<SchoolEnrollmentConfig>('/school-admin/enrollment-config', { schoolId })
      .then((cfg) => {
        setStatus(cfg.defaultNewStudentStatus);
        setReservationEnabled(cfg.enableReservationFee);
        setWithReservationFee(false);
        setReservationFeeAmount(String(cfg.reservationFeeAmount || 0));
      })
      .catch(() => {});
  }, [schoolId]);

  const birthCfg = getCoreFieldConfig(fieldOverrides, 'birthDate', 'تاريخ الميلاد', 'Date of Birth', isAr);
  const districtCfg = getCoreFieldConfig(fieldOverrides, 'district', 'المنطقة / الحي', 'District / Area', isAr);
  const addressCfg = getCoreFieldConfig(fieldOverrides, 'address', 'عنوان السكن', 'Residence Address', isAr);
  const guardianPhoneCfg = getCoreFieldConfig(fieldOverrides, 'guardianPhone', 'رقم جوال ولي الأمر / الطوارئ', 'Guardian / Emergency Phone', isAr);
  const studentPhoneCfg = getCoreFieldConfig(fieldOverrides, 'studentPhone', 'رقم جوال الطالب (إن وجد)', 'Student Phone (Optional)', isAr);
  const showPersonalBox =
    birthCfg.isVisible ||
    districtCfg.isVisible ||
    addressCfg.isVisible ||
    guardianPhoneCfg.isVisible ||
    studentPhoneCfg.isVisible;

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
      const scholarshipJson: StudentScholarshipInfo | undefined =
        studentPolicy.enableScholarships && hasScholarship
          ? {
              isActive: true,
              name: schName.trim() || schType,
              type: schType,
              discountPercent: Number(schDiscount) || 0,
              minRequiredGrade: Number(schMinGrade) || 0,
              requestedTrack: schRequestedTrack.trim() || undefined,
              notes: schNotes.trim() || undefined,
            }
          : undefined;

      const res = await apiFetch<NonNullable<typeof createdResult>>('/school-admin/students', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          fullName,
          academicCode: academicCode.trim() || undefined,
          enrollmentNumber: studentPolicy.enableEnrollmentNumber ? enrollmentNumber.trim() || undefined : undefined,
          genderTrack: studentPolicy.enableGenderTrack ? genderTrack : undefined,
          studyMode: studentPolicy.enableHomeschoolMode ? studyMode : undefined,
          enrollmentType: studentPolicy.enableEnrollmentType ? enrollmentType : undefined,
          seatBookedPaid,
          registrationFeeAmount: Number(registrationFeeAmount) > 0 ? Number(registrationFeeAmount) : undefined,
          scholarshipJson,
          birthDate: birthDate.trim() || undefined,
          district: district.trim() || undefined,
          address: address.trim() || undefined,
          guardianPhone: guardianPhone.trim() || undefined,
          studentPhone: studentPhone.trim() || undefined,
          ...(assignMode === 'GRADE_AUTO'
            ? { gradeId: gradeId || undefined }
            : { classroomId: classroomId || undefined }),
          status,
          withReservationFee,
          reservationFeeAmount: withReservationFee ? Number(reservationFeeAmount) || 0 : undefined,
          inviteMaxUses: Number(inviteMaxUses) || 2,
          customFields: Object.keys(customFields).length > 0 ? customFields : undefined,
        }),
      });
      setCreatedResult(res);
      setFullName('');
      setAcademicCode('');
      setEnrollmentNumber('');
      setHasScholarship(false);
      setSchName('');
      setSchRequestedTrack('');
      setSchNotes('');
      setBirthDate('');
      setDistrict('');
      setAddress('');
      setGuardianPhone('');
      setStudentPhone('');
      setCustomFields({});
      if (onCreated) {
        await onCreated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register student');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <PageHeader
        title={isAr ? 'تسجيل طالب جديد' : 'Student Registration'}
        subtitle={
          isAr
            ? 'نموذج تسجيل طالب جديد وإصدار كود ولي الأمر (لا يعرض سجل الطلاب)'
            : 'Register a new student and issue parent invite code (registration-only view)'
        }
      />

      <ErrorBanner message={error} />

      {createdResult && (
        <Surface className="p-4 bg-academic-selected/50 border-academic-primary/30 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-semibold text-academic-primary">
              {isAr
                ? `تم تسجيل الطالب "${createdResult.fullName}" بنجاح`
                : `Registered "${createdResult.fullName}"`}
            </p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setCreatedResult(null)}
            >
              {isAr ? 'إخفاء الإيصال' : 'Dismiss'}
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px]">
            <div className="bg-academic-surface p-2.5 rounded-[4px] border border-academic-border flex items-center justify-between">
              <div>
                <span className="text-[10px] text-academic-muted block">
                  {isAr ? 'اسم المستخدم' : 'Username'}
                </span>
                <span className="font-mono font-semibold">{createdResult.credentials.username}</span>
              </div>
              <button
                type="button"
                onClick={() => copyVal('user', createdResult.credentials.username)}
                className="text-academic-muted hover:text-academic-primary"
              >
                {copied === 'user' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="bg-academic-surface p-2.5 rounded-[4px] border border-academic-border flex items-center justify-between">
              <div>
                <span className="text-[10px] text-academic-muted block">
                  {isAr ? 'كلمة المرور المؤقتة' : 'Temp Password'}
                </span>
                <span className="font-mono font-semibold">
                  {createdResult.credentials.temporaryPassword}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copyVal('pass', createdResult.credentials.temporaryPassword)}
                className="text-academic-muted hover:text-academic-primary"
              >
                {copied === 'pass' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="bg-academic-surface p-2.5 rounded-[4px] border border-academic-border flex items-center justify-between">
              <div>
                <span className="text-[10px] text-academic-muted block">
                  {isAr ? 'كود ربط ولي الأمر' : 'Parent Invite Code'}
                </span>
                <span className="font-mono font-semibold text-academic-primary">
                  {createdResult.parentInviteCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copyVal('code', createdResult.parentInviteCode)}
                className="text-academic-muted hover:text-academic-primary"
              >
                {copied === 'code' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </Surface>
      )}

      <Surface className="p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الاسم الكامل للطالب *' : 'Student Full Name *'}
              </label>
              <Input
                required
                placeholder={isAr ? 'مثال: سارة عبدالله' : 'Student full name'}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الكود الأكاديمي (اختياري)' : 'Academic Code (Optional)'}
              </label>
              <Input
                placeholder={isAr ? 'يُولّد تلقائياً عند الترك فارغاً' : 'Auto-generated if empty'}
                value={academicCode}
                onChange={(e) => setAcademicCode(e.target.value)}
              />
            </div>
          </div>

          {/* Grade Auto-Distribution or Specific Classroom */}
          <div className="rounded-[5px] border border-academic-border p-3 bg-academic-bg/40 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <button
                type="button"
                onClick={() => setAssignMode('GRADE_AUTO')}
                className={`px-2.5 py-1 rounded-[4px] border font-medium ${
                  assignMode === 'GRADE_AUTO'
                    ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                    : 'bg-academic-surface border-academic-border text-academic-muted'
                }`}
              >
                {isAr ? 'اختيار الصف (توزيع تلقائي على الشعبة المتاحة)' : 'Select Grade (Auto-assign section)'}
              </button>
              <button
                type="button"
                onClick={() => setAssignMode('CLASSROOM')}
                className={`px-2.5 py-1 rounded-[4px] border font-medium ${
                  assignMode === 'CLASSROOM'
                    ? 'bg-academic-selected border-academic-primary/40 text-academic-primary'
                    : 'bg-academic-surface border-academic-border text-academic-muted'
                }`}
              >
                {isAr ? 'اختيار شعبة محددة يدوياً' : 'Pick Specific Section'}
              </button>
            </div>

            {assignMode === 'GRADE_AUTO' ? (
              <Select value={gradeId} onChange={(e) => setGradeId(e.target.value)}>
                <option value="">{isAr ? 'بدون تسكين صف حالياً' : 'Unassigned for now'}</option>
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            ) : (
              <Select value={classroomId} onChange={(e) => setClassroomId(e.target.value)}>
                <option value="">{isAr ? 'بدون فصل حالياً' : 'No classroom yet'}</option>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.grade.name} — {c.name}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {/* Enrollment Policy Fields */}
          {(studentPolicy.enableEnrollmentNumber ||
            studentPolicy.enableGenderTrack ||
            studentPolicy.enableHomeschoolMode ||
            studentPolicy.enableEnrollmentType) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {studentPolicy.enableEnrollmentNumber && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {isAr ? 'رقم القيد' : 'Enrollment Number'}
                  </label>
                  <Input
                    value={enrollmentNumber}
                    onChange={(e) => setEnrollmentNumber(e.target.value)}
                    placeholder={isAr ? 'رقم القيد الرسمي' : 'Enrollment no.'}
                  />
                </div>
              )}
              {studentPolicy.enableGenderTrack && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {isAr ? 'المسار (بنين / بنات)' : 'Gender Track'}
                  </label>
                  <Select
                    value={genderTrack}
                    onChange={(e) => setGenderTrack(e.target.value as 'BOYS' | 'GIRLS')}
                  >
                    <option value="BOYS">{isAr ? 'بنين' : 'Boys'}</option>
                    <option value="GIRLS">{isAr ? 'بنات' : 'Girls'}</option>
                  </Select>
                </div>
              )}
              {studentPolicy.enableHomeschoolMode && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {isAr ? 'نوع الدراسة' : 'Study Mode'}
                  </label>
                  <Select
                    value={studyMode}
                    onChange={(e) => setStudyMode(e.target.value as 'REGULAR' | 'HOMESCHOOL')}
                  >
                    <option value="REGULAR">{isAr ? 'منتظم' : 'Regular'}</option>
                    <option value="HOMESCHOOL">{isAr ? 'منازلي (من المنزل)' : 'Homeschool'}</option>
                  </Select>
                </div>
              )}
              {studentPolicy.enableEnrollmentType && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {isAr ? 'نوع القيد' : 'Enrollment Type'}
                  </label>
                  <Select
                    value={enrollmentType}
                    onChange={(e) =>
                      setEnrollmentType(e.target.value as 'NEW' | 'TRANSFERRED' | 'REPEATING')
                    }
                  >
                    <option value="NEW">{isAr ? 'مستجد' : 'New'}</option>
                    <option value="TRANSFERRED">{isAr ? 'منقول' : 'Transferred'}</option>
                    <option value="REPEATING">{isAr ? 'معيد' : 'Repeating'}</option>
                  </Select>
                </div>
              )}
            </div>
          )}

          {/* Lifecycle Status & Reservation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'حالة القيد الابتدائية' : 'Initial Status'}
              </label>
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value as StudentLifecycleStatus)}
              >
                <option value="PROVISIONAL">{isAr ? 'تسجيل مؤقت (PROVISIONAL)' : 'Provisional'}</option>
                <option value="ACTIVE">{isAr ? 'نشط (ACTIVE)' : 'Active'}</option>
                <option value="CONFIRMED">{isAr ? 'مؤكد الحضور (CONFIRMED)' : 'Confirmed'}</option>
              </Select>
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'حد استخدام كود ولي الأمر' : 'Parent Invite Max Uses'}
              </label>
              <Input
                type="number"
                min="1"
                max="5"
                value={inviteMaxUses}
                onChange={(e) => setInviteMaxUses(e.target.value)}
              />
            </div>
          </div>

          {(studentPolicy.requireBookingPayment || reservationEnabled) && (
            <div className="rounded-[5px] border border-academic-border p-3 space-y-2 bg-academic-bg/40">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="flex items-center gap-2 text-[12px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seatBookedPaid}
                    onChange={(e) => setSeatBookedPaid(e.target.checked)}
                  />
                  <span>{isAr ? 'تم دفع رسوم الحجز / التسجيل' : 'Booking payment completed'}</span>
                </label>
                <Input
                  type="number"
                  min="0"
                  placeholder={isAr ? 'مبلغ رسوم التسجيل' : 'Registration fee amount'}
                  value={registrationFeeAmount}
                  onChange={(e) => setRegistrationFeeAmount(e.target.value)}
                />
              </div>
              {reservationEnabled && (
                <label className="flex items-center gap-2 text-[12px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={withReservationFee}
                    onChange={(e) => setWithReservationFee(e.target.checked)}
                  />
                  <span>
                    {isAr
                      ? `إصدار فاتورة رسوم حجز مقعد (${reservationFeeAmount})`
                      : `Create reservation fee invoice (${reservationFeeAmount})`}
                  </span>
                </label>
              )}
            </div>
          )}

          {showPersonalBox && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {birthCfg.isVisible && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {birthCfg.label}{birthCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    type="date"
                    required={birthCfg.isRequired}
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                  />
                </div>
              )}
              {districtCfg.isVisible && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {districtCfg.label}{districtCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    required={districtCfg.isRequired}
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                  />
                </div>
              )}
              {addressCfg.isVisible && (
                <div className="sm:col-span-2">
                  <label className="block text-[12px] font-medium mb-1">
                    {addressCfg.label}{addressCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    required={addressCfg.isRequired}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
              )}
              {guardianPhoneCfg.isVisible && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {guardianPhoneCfg.label}{guardianPhoneCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    type="tel"
                    required={guardianPhoneCfg.isRequired}
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                  />
                </div>
              )}
              {studentPhoneCfg.isVisible && (
                <div>
                  <label className="block text-[12px] font-medium mb-1">
                    {studentPhoneCfg.label}{studentPhoneCfg.isRequired ? ' *' : ''}
                  </label>
                  <Input
                    type="tel"
                    required={studentPhoneCfg.isRequired}
                    value={studentPhone}
                    onChange={(e) => setStudentPhone(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {studentPolicy.enableScholarships && (
            <div className="rounded-[5px] border border-academic-border p-3 space-y-2.5 bg-academic-bg/40">
              <label className="flex items-center gap-2 text-[12px] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasScholarship}
                  onChange={(e) => setHasScholarship(e.target.checked)}
                />
                <span>{isAr ? 'طالب منحة دراسية' : 'Scholarship Student'}</span>
              </label>
              {hasScholarship && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Input
                    placeholder={isAr ? 'اسم المنحة' : 'Scholarship name'}
                    value={schName}
                    onChange={(e) => setSchName(e.target.value)}
                  />
                  <Input
                    placeholder={isAr ? 'نوع المنحة' : 'Type'}
                    value={schType}
                    onChange={(e) => setSchType(e.target.value)}
                  />
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    placeholder={isAr ? 'نسبة الخصم %' : 'Discount %'}
                    value={schDiscount}
                    onChange={(e) => setSchDiscount(e.target.value)}
                  />
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    placeholder={isAr ? 'الحد الأدنى للمعدل %' : 'Min grade %'}
                    value={schMinGrade}
                    onChange={(e) => setSchMinGrade(e.target.value)}
                  />
                  <Input
                    placeholder={isAr ? 'التخصص / المسار المطلوب' : 'Requested track'}
                    value={schRequestedTrack}
                    onChange={(e) => setSchRequestedTrack(e.target.value)}
                  />
                  <Input
                    placeholder={isAr ? 'ملاحظات' : 'Notes'}
                    value={schNotes}
                    onChange={(e) => setSchNotes(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          <DynamicFieldsForm
            definitions={customFieldDefs}
            values={customFields}
            onChange={setCustomFields}
            locale={locale}
          />

          <Button type="submit" disabled={loading} className="w-full sm:w-auto">
            <UserPlus className="w-4 h-4" />
            <span>
              {loading
                ? isAr
                  ? 'جاري التسجيل...'
                  : 'Registering...'
                : isAr
                  ? 'تسجيل الطالب وإصدار الأكواد'
                  : 'Register Student'}
            </span>
          </Button>
        </form>
      </Surface>
    </div>
  );
}
