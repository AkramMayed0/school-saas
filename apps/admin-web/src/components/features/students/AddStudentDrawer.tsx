'use client';

import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  SchoolEnrollmentConfig,
  StudentLifecycleStatus,
  DEFAULT_STUDENT_POLICY_CONFIG,
  SchoolStudentPolicyConfig,
  StudentScholarshipInfo,
} from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { Button, Drawer, ErrorBanner, Input, Select, Surface } from '@/components/ui';
import {
  CustomFieldDefinition,
  DynamicFieldsForm,
  getCoreFieldConfig,
  SchoolFieldOverride,
} from '@/components/features/settings/DynamicFieldsForm';

export function AddStudentDrawer({
  open,
  schoolId,
  classrooms,
  customFieldDefs = [],
  fieldOverrides = [],
  studentPolicy = DEFAULT_STUDENT_POLICY_CONFIG,
  locale,
  onClose,
  onCreated,
}: {
  open: boolean;
  schoolId: string;
  classrooms: { id: string; name: string; grade: { name: string } }[];
  customFieldDefs?: CustomFieldDefinition[];
  fieldOverrides?: SchoolFieldOverride[];
  studentPolicy?: SchoolStudentPolicyConfig;
  locale: Locale;
  onClose: () => void;
  onCreated: () => Promise<void>;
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
  const [classroomId, setClassroomId] = useState('');
  const [status, setStatus] = useState<StudentLifecycleStatus>('PROVISIONAL');
  const [reservationEnabled, setReservationEnabled] = useState(false);
  const [withReservationFee, setWithReservationFee] = useState(false);
  const [reservationFeeAmount, setReservationFeeAmount] = useState('0');
  const [inviteMaxUses, setInviteMaxUses] = useState('2');
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !schoolId) return;
    apiFetch<SchoolEnrollmentConfig>('/school-admin/enrollment-config', { schoolId })
      .then((cfg) => {
        setStatus(cfg.defaultNewStudentStatus);
        setReservationEnabled(cfg.enableReservationFee);
        setWithReservationFee(false);
        setReservationFeeAmount(String(cfg.reservationFeeAmount || 0));
      })
      .catch(() => {});
  }, [open, schoolId]);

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
          classroomId: classroomId || undefined,
          status,
          withReservationFee,
          reservationFeeAmount: withReservationFee
            ? Number(reservationFeeAmount) || 0
            : undefined,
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

        <div className="space-y-2">
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'حالة التسجيل المبدئية' : 'Initial Registration Status'}
          </label>
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as StudentLifecycleStatus)}
          >
            <option value="PROVISIONAL">
              {isAr ? 'تسجيل مؤقت (بدون مديونية دراسية)' : 'Provisional (No tuition debt)'}
            </option>
            <option value="CONFIRMED">
              {isAr ? 'مؤكد التسجيل (بانتظار المباشرة)' : 'Confirmed'}
            </option>
            <option value="ACTIVE">
              {isAr ? 'نشط ومباشر بالدراسة' : 'Active'}
            </option>
          </Select>

          {reservationEnabled && (
            <div className="p-2.5 rounded-[4px] border border-academic-border bg-academic-bg/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-academic-text">
                  {isAr ? 'رسوم حجز مقعد' : 'Seat Reservation Fee'}
                </span>
                <div className="flex items-center rounded-[4px] border border-academic-border bg-academic-surface p-0.5">
                  <button
                    type="button"
                    onClick={() => setWithReservationFee(false)}
                    className={`px-2.5 py-0.5 rounded-[3px] text-[11px] font-medium transition-colors ${
                      !withReservationFee
                        ? 'bg-academic-selected text-academic-primary'
                        : 'text-academic-muted hover:text-academic-text'
                    }`}
                  >
                    {isAr ? 'بدون حجز' : 'No Fee'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWithReservationFee(true)}
                    className={`px-2.5 py-0.5 rounded-[3px] text-[11px] font-medium transition-colors ${
                      withReservationFee
                        ? 'bg-academic-selected text-academic-primary'
                        : 'text-academic-muted hover:text-academic-text'
                    }`}
                  >
                    {isAr ? 'بحجز مقعد' : 'With Reservation'}
                  </button>
                </div>
              </div>

              {withReservationFee && (
                <div>
                  <label className="block text-[11px] text-academic-muted mb-1">
                    {isAr ? 'مبلغ رسوم الحجز (تُصدر فاتورة حجز فقط)' : 'Reservation Amount'}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={reservationFeeAmount}
                    onChange={(e) => setReservationFeeAmount(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {showPersonalBox && (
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
            {(birthCfg.isVisible || districtCfg.isVisible) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                      placeholder={isAr ? 'مثال: حي النرجس' : 'District'}
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
            {addressCfg.isVisible && (
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {addressCfg.label}{addressCfg.isRequired ? ' *' : ''}
                </label>
                <Input
                  required={addressCfg.isRequired}
                  placeholder={isAr ? 'الشارع، المعلم القريب، رقم المنزل...' : 'Street / Address'}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
            )}
            {(guardianPhoneCfg.isVisible || studentPhoneCfg.isVisible) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {guardianPhoneCfg.isVisible && (
                  <div>
                    <label className="block text-[12px] font-medium mb-1">
                      {guardianPhoneCfg.label}{guardianPhoneCfg.isRequired ? ' *' : ''}
                    </label>
                    <Input
                      type="tel"
                      required={guardianPhoneCfg.isRequired}
                      placeholder="05xxxxxxxx"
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
                      placeholder="05xxxxxxxx"
                      value={studentPhone}
                      onChange={(e) => setStudentPhone(e.target.value)}
                    />
                  </div>
                )}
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

        {/* Enrollment Policy Fields */}
        <div className="p-3 rounded-[4px] border border-academic-border bg-academic-bg/40 space-y-2.5">
          <p className="text-[12px] font-semibold text-academic-text">
            {isAr ? 'بيانات القيد والدراسة والرسوم' : 'Enrollment, Study Mode & Fees'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {studentPolicy.enableEnrollmentNumber && (
              <div>
                <label className="block text-[11px] font-medium mb-1">
                  {isAr ? 'رقم القيد' : 'Enrollment No.'}
                </label>
                <Input
                  placeholder={isAr ? 'مثال: 2026-0014' : 'e.g. 2026-0014'}
                  value={enrollmentNumber}
                  onChange={(e) => setEnrollmentNumber(e.target.value)}
                />
              </div>
            )}
            {studentPolicy.enableGenderTrack && (
              <div>
                <label className="block text-[11px] font-medium mb-1">
                  {isAr ? 'النظام' : 'Section'}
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
                <label className="block text-[11px] font-medium mb-1">
                  {isAr ? 'نوع الدراسة' : 'Study Mode'}
                </label>
                <Select
                  value={studyMode}
                  onChange={(e) => setStudyMode(e.target.value as 'REGULAR' | 'HOMESCHOOL')}
                >
                  <option value="REGULAR">{isAr ? 'منتظم' : 'Regular'}</option>
                  <option value="HOMESCHOOL">{isAr ? 'منازلي (من البيت)' : 'Homeschool (منـازلي)'}</option>
                </Select>
              </div>
            )}
            {studentPolicy.enableEnrollmentType && (
              <div>
                <label className="block text-[11px] font-medium mb-1">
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

          <div className="grid grid-cols-2 gap-2 items-end">
            <div>
              <label className="block text-[11px] font-medium mb-1">
                {isAr ? 'رسوم التسجيل والحجز (اختياري)' : 'Registration Fee (Optional)'}
              </label>
              <Input
                type="number"
                min="0"
                value={registrationFeeAmount}
                onChange={(e) => setRegistrationFeeAmount(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-[12px] pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={seatBookedPaid}
                onChange={(e) => setSeatBookedPaid(e.target.checked)}
              />
              <span>{isAr ? 'تم دفع رسوم الحجز' : 'Booking Fee Paid'}</span>
            </label>
          </div>
        </div>

        {/* Scholarship Section */}
        {studentPolicy.enableScholarships && (
          <div className="p-3 rounded-[4px] border border-academic-border bg-academic-bg/40 space-y-2.5">
            <label className="flex items-center gap-2 text-[12px] font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={hasScholarship}
                onChange={(e) => setHasScholarship(e.target.checked)}
              />
              <span>{isAr ? 'الطالب حاصل على منحة دراسية' : 'Student has a Scholarship'}</span>
            </label>

            {hasScholarship && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'نوع / اسم المنحة' : 'Scholarship Type / Name'}
                  </label>
                  <Input
                    placeholder={isAr ? 'مثال: منحة تفوق 50%' : 'e.g. Merit 50%'}
                    value={schName}
                    onChange={(e) => setSchName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'تصنيف المنحة' : 'Category'}
                  </label>
                  <Select value={schType} onChange={(e) => setSchType(e.target.value)}>
                    <option value="تفوق دراسي">{isAr ? 'تفوق دراسي' : 'Academic Merit'}</option>
                    <option value="اجتماعية / أيتام">{isAr ? 'اجتماعية / أيتام' : 'Social / Orphan'}</option>
                    <option value="أبناء عاملين">{isAr ? 'أبناء عاملين' : 'Staff Child'}</option>
                    <option value="منحة خارجية">{isAr ? 'منحة خارجية' : 'External Grant'}</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'نسبة الخصم %' : 'Discount %'}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={schDiscount}
                    onChange={(e) => setSchDiscount(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'المعدل المطلوب للمنحة %' : 'Required Grade %'}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={schMinGrade}
                    onChange={(e) => setSchMinGrade(e.target.value)}
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'التخصص / المسار المطلوب وملاحظات المنحة' : 'Requested Track & Notes'}
                  </label>
                  <Input
                    placeholder={isAr ? 'مثال: مسار علمي، يشترط الحفاظ على 90%...' : 'Track / notes...'}
                    value={schRequestedTrack}
                    onChange={(e) => setSchRequestedTrack(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        )}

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
