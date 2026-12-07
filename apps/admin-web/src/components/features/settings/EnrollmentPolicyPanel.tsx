'use client';

import { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import {
  DEFAULT_ENROLLMENT_CONFIG,
  SchoolEnrollmentConfig,
} from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import {
  Button,
  ErrorBanner,
  Input,
  LoadingState,
  PageHeader,
  Select,
  Surface,
} from '@/components/ui';
import { toast } from '@/components/ui/Toast';

export function EnrollmentPolicyPanel({
  schoolId,
  locale,
}: {
  schoolId: string;
  locale: Locale;
}) {
  const isAr = locale === 'ar';
  const [config, setConfig] = useState<SchoolEnrollmentConfig>(
    DEFAULT_ENROLLMENT_CONFIG,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<SchoolEnrollmentConfig>(
        '/school-admin/enrollment-config',
        { schoolId },
      );
      setConfig(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load enrollment policy',
      );
    } finally {
      setLoading(false);
    }
  }, [schoolId]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const updated = await apiFetch<SchoolEnrollmentConfig>(
        '/school-admin/enrollment-config',
        {
          method: 'PUT',
          schoolId,
          body: JSON.stringify(config),
        },
      );
      setConfig(updated);
      toast.success(
        isAr
          ? 'تم حفظ سياسة القبول والرسوم الأولية'
          : 'Enrollment policy saved',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save enrollment policy',
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'سياسة القبول والتسجيل' : 'Enrollment & Fee Policy'}
        subtitle={
          isAr
            ? 'تخصيص حالة التسجيل الافتراضية، الترحيل السنوي، ورسوم الحجز والدفعة البدائية للمدرسة'
            : 'Customize default registration status, rollover state, reservation fees, and initial down payment'
        }
      />

      {error && <ErrorBanner message={error} />}

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Surface className="p-4 space-y-4">
            <h3 className="text-[14px] font-semibold text-academic-text border-b border-academic-border pb-2">
              {isAr ? 'حالات التسجيل والترحيل' : 'Registration & Rollover States'}
            </h3>

            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr
                  ? 'الحالة الافتراضية عند تسجيل طالب جديد'
                  : 'Default Status for New Student'}
              </label>
              <Select
                value={config.defaultNewStudentStatus}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    defaultNewStudentStatus: e.target
                      .value as SchoolEnrollmentConfig['defaultNewStudentStatus'],
                  }))
                }
              >
                <option value="PROVISIONAL">
                  {isAr
                    ? 'تسجيل مؤقت (بدون مديونية دراسية حتى التأكيد)'
                    : 'Provisional (No tuition debt until confirmed)'}
                </option>
                <option value="CONFIRMED">
                  {isAr
                    ? 'مؤكد التسجيل (بانتظار مباشرة الدوام)'
                    : 'Confirmed (Awaiting attendance)'}
                </option>
                <option value="ACTIVE">
                  {isAr ? 'نشط ومباشر مباشرة' : 'Active immediately'}
                </option>
              </Select>
            </div>

            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr
                  ? 'حالة الطلاب المرحّلين في بداية العام الجديد'
                  : 'Target Status on Academic Year Rollover'}
              </label>
              <Select
                value={config.rolloverTargetStatus}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    rolloverTargetStatus: e.target
                      .value as SchoolEnrollmentConfig['rolloverTargetStatus'],
                  }))
                }
              >
                <option value="CONFIRMED">
                  {isAr
                    ? 'مؤكد (بانتظار تأكيد العودة والدوام)'
                    : 'Confirmed (Awaiting return/attendance)'}
                </option>
                <option value="PROVISIONAL">
                  {isAr ? 'تسجيل مؤقت' : 'Provisional'}
                </option>
                <option value="ACTIVE">
                  {isAr ? 'نشط مباشرة' : 'Active immediately'}
                </option>
              </Select>
            </div>
          </Surface>

          <Surface className="p-4 space-y-4">
            <h3 className="text-[14px] font-semibold text-academic-text border-b border-academic-border pb-2">
              {isAr
                ? 'رسوم الحجز والدفعة البدائية (اختياري ومخصص)'
                : 'Reservation Fee & Initial Payment (Optional)'}
            </h3>

            <div className="space-y-2.5 p-3 rounded-[4px] border border-academic-border bg-academic-bg/40">
              <label className="flex items-center gap-2 text-[13px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.enableReservationFee}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      enableReservationFee: e.target.checked,
                    }))
                  }
                />
                <span>
                  {isAr
                    ? 'تفعيل رسوم حجز مقعد في مرحلة التسجيل المؤقت'
                    : 'Enable optional seat reservation fee'}
                </span>
              </label>

              {config.enableReservationFee && (
                <div>
                  <label className="block text-[12px] text-academic-muted mb-1">
                    {isAr ? 'مبلغ رسوم الحجز الافتراضي' : 'Default Reservation Amount'}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={config.reservationFeeAmount}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        reservationFeeAmount: Number(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
              )}
            </div>

            <div className="space-y-2.5 p-3 rounded-[4px] border border-academic-border bg-academic-bg/40">
              <label className="flex items-center gap-2 text-[13px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.enableInitialPayment}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      enableInitialPayment: e.target.checked,
                    }))
                  }
                />
                <span>
                  {isAr
                    ? 'تفعيل دفعة بدائية عند تأكيد التسجيل'
                    : 'Enable initial down payment upon confirmation'}
                </span>
              </label>

              {config.enableInitialPayment && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[12px] text-academic-muted mb-1">
                      {isAr ? 'النوع' : 'Type'}
                    </label>
                    <Select
                      value={config.initialPaymentType}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          initialPaymentType: e.target.value as
                            | 'PERCENTAGE'
                            | 'FIXED',
                        }))
                      }
                    >
                      <option value="PERCENTAGE">
                        {isAr ? 'نسبة مئوية (%)' : 'Percentage (%)'}
                      </option>
                      <option value="FIXED">
                        {isAr ? 'مبلغ ثابت' : 'Fixed Amount'}
                      </option>
                    </Select>
                  </div>
                  <div>
                    <label className="block text-[12px] text-academic-muted mb-1">
                      {config.initialPaymentType === 'PERCENTAGE'
                        ? isAr
                          ? 'النسبة (مثلاً 30%)'
                          : 'Percentage (e.g. 30%)'
                        : isAr
                          ? 'المبلغ'
                          : 'Amount'}
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={
                        config.initialPaymentType === 'PERCENTAGE'
                          ? 100
                          : undefined
                      }
                      value={config.initialPaymentValue}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          initialPaymentValue: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </div>
                </div>
              )}

              {config.enableReservationFee && config.enableInitialPayment && (
                <label className="flex items-center gap-2 text-[12px] text-academic-muted cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={config.deductReservationFromInitial}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        deductReservationFromInitial: e.target.checked,
                      }))
                    }
                  />
                  <span>
                    {isAr
                      ? 'خصم مبلغ الحجز من الدفعة البدائية عند التأكيد'
                      : 'Deduct reservation fee from initial payment'}
                  </span>
                </label>
              )}
            </div>
          </Surface>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            <Save className="w-4 h-4" />
            {saving
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : isAr
                ? 'حفظ سياسة المدرسة'
                : 'Save Policy'}
          </Button>
        </div>
      </form>
    </div>
  );
}
