'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_STUDENT_POLICY_CONFIG,
  SchoolStudentPolicyConfig,
} from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { Button, Input, LoadingState, Surface } from '@/components/ui';
import { toast } from '@/components/ui/Toast';

export function StudentPolicySettingsPanel({
  schoolId,
  locale,
  onPolicyChanged,
}: {
  schoolId: string;
  locale: Locale;
  onPolicyChanged?: (cfg: SchoolStudentPolicyConfig) => void;
}) {
  const isAr = locale === 'ar';
  const [config, setConfig] = useState<SchoolStudentPolicyConfig>(
    DEFAULT_STUDENT_POLICY_CONFIG,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ config: SchoolStudentPolicyConfig }>(
      '/school-admin/student-policy',
      { schoolId },
    )
      .then((res) => {
        if (res?.config) setConfig(res.config);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [schoolId]);

  async function save() {
    setSaving(true);
    try {
      const res = await apiFetch<{ config: SchoolStudentPolicyConfig }>(
        '/school-admin/student-policy',
        {
          method: 'PUT',
          schoolId,
          body: JSON.stringify(config),
        },
      );
      setConfig(res.config);
      onPolicyChanged?.(res.config);
      toast.success(
        isAr ? 'تم حفظ سياسة القيد والمنح والترحيل' : 'Student policy saved',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save policy');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;

  const toggles: Array<{
    key: keyof SchoolStudentPolicyConfig;
    labelAr: string;
    labelEn: string;
  }> = [
    {
      key: 'enableGenderTrack',
      labelAr: 'تفعيل النظام (بنين / بنات)',
      labelEn: 'Enable Boys / Girls Track',
    },
    {
      key: 'enableHomeschoolMode',
      labelAr: 'تفعيل نوع الدراسة (منتظم / منازلي)',
      labelEn: 'Enable Regular / Homeschool (منـازلي) Mode',
    },
    {
      key: 'enableEnrollmentNumber',
      labelAr: 'تفعيل رقم القيد الرسمي للطالب',
      labelEn: 'Enable Official Enrollment Number',
    },
    {
      key: 'enableEnrollmentType',
      labelAr: 'تفعيل نوع القيد (مستجد / منقول / معيد)',
      labelEn: 'Enable Enrollment Type (New / Transferred / Repeating)',
    },
    {
      key: 'requireBookingPayment',
      labelAr: 'عند الحجز للعام القادم يلزم دفع رسوم الحجز',
      labelEn: 'Require payment on seat booking / reservation',
    },
    {
      key: 'enableCustomInstallments',
      labelAr: 'تفعيل الأقساط المخصصة للطلاب',
      labelEn: 'Enable Custom Installment Plans',
    },
    {
      key: 'enableExitPledges',
      labelAr: 'تفعيل تعهدات الخروج مع بقاء جزء من الرسوم والتنبيه قبل انتهائها',
      labelEn: 'Enable Exit Fee Pledges & Due-Date Alerts',
    },
    {
      key: 'enableScholarships',
      labelAr: 'تفعيل نظام المنح الدراسية وشروط المعدل',
      labelEn: 'Enable Scholarships & Grade Requirements',
    },
    {
      key: 'autoOverflowToNextSection',
      labelAr: 'الانتقال تلقائياً للشعبة التالية عند امتلاء الشعبة',
      labelEn: 'Auto-overflow to next section when classroom is full',
    },
    {
      key: 'autoRolloverByGrades',
      labelAr: 'تصنيف النجاح والرسوب تلقائياً من الدرجات عند الترحيل',
      labelEn: 'Auto-classify Pass/Fail from grades during Year Rollover',
    },
  ];

  return (
    <Surface className="p-4 space-y-4">
      <div className="border-b border-academic-border pb-2.5">
        <h3 className="text-[14px] font-semibold text-academic-text">
          {isAr
            ? 'تخصيص سياسة القيد والمنح والتعهدات والترحيل'
            : 'Customize Student Enrollment, Scholarships & Rollover Policy'}
        </h3>
        <p className="text-[12px] text-academic-muted mt-0.5">
          {isAr
            ? 'فعّل أو عطّل الخيارات التي تناسب نظام مدرستك.'
            : 'Toggle the features and rules that apply to your school.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[13px]">
        {toggles.map((t) => (
          <label
            key={t.key}
            className="flex items-center gap-2.5 p-2.5 rounded-[4px] border border-academic-border bg-academic-bg/40 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={Boolean(config[t.key])}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, [t.key]: e.target.checked }))
              }
            />
            <span>{isAr ? t.labelAr : t.labelEn}</span>
          </label>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div>
          <label className="block text-[12px] font-medium text-academic-muted mb-1">
            {isAr
              ? 'رسوم التسجيل والحجز الافتراضية'
              : 'Default Registration / Booking Fee'}
          </label>
          <Input
            type="number"
            min="0"
            value={config.defaultRegistrationFee}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                defaultRegistrationFee: Number(e.target.value) || 0,
              }))
            }
          />
        </div>
        <div>
          <label className="block text-[12px] font-medium text-academic-muted mb-1">
            {isAr
              ? 'التنبيه قبل انتهاء تعهد الرسوم (بالأيام)'
              : 'Alert Days Before Exit Pledge Due Date'}
          </label>
          <Input
            type="number"
            min="1"
            value={config.pledgeAlertDaysBefore}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                pledgeAlertDaysBefore: Math.max(1, Number(e.target.value) || 7),
              }))
            }
          />
        </div>
        <div>
          <label className="block text-[12px] font-medium text-academic-muted mb-1">
            {isAr
              ? 'السعة الافتراضية لكل شعبة (عدد الطلاب)'
              : 'Default Section Capacity (Students)'}
          </label>
          <Input
            type="number"
            min="1"
            value={config.defaultClassroomCapacity}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                defaultClassroomCapacity: Math.max(1, Number(e.target.value) || 30),
              }))
            }
          />
        </div>
        <div>
          <label className="block text-[12px] font-medium text-academic-muted mb-1">
            {isAr ? 'استراتيجية توزيع الشعب' : 'Section Distribution Strategy'}
          </label>
          <select
            value={config.autoAssignSectionStrategy}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                autoAssignSectionStrategy:
                  e.target.value === 'BALANCED' ? 'BALANCED' : 'SEQUENTIAL',
              }))
            }
            className="w-full h-9 rounded-[4px] border border-academic-border bg-academic-surface px-2.5 text-[13px] text-academic-text"
          >
            <option value="SEQUENTIAL">
              {isAr ? 'تسلسلي (ملء أ ثم ب ثم ج...)' : 'Sequential (A then B then C...)'}
            </option>
            <option value="BALANCED">
              {isAr ? 'متوازن (أقل شعبة امتلاءً أولاً)' : 'Balanced (Least full first)'}
            </option>
          </select>
        </div>
        <div>
          <label className="block text-[12px] font-medium text-academic-muted mb-1">
            {isAr
              ? 'نسبة النجاح للترحيل التلقائي (%)'
              : 'Pass Threshold for Auto-Rollover (%)'}
          </label>
          <Input
            type="number"
            min="0"
            max="100"
            value={config.autoRolloverPassThreshold}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                autoRolloverPassThreshold: Math.min(
                  100,
                  Math.max(0, Number(e.target.value) || 50),
                ),
              }))
            }
          />
        </div>
      </div>

      <Button type="button" size="sm" disabled={saving} onClick={save}>
        {saving
          ? isAr
            ? 'جاري الحفظ...'
            : 'Saving...'
          : isAr
            ? 'حفظ السياسة'
            : 'Save Policy'}
      </Button>
    </Surface>
  );
}

