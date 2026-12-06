export type GenderTrack = 'BOYS' | 'GIRLS';
export type StudyMode = 'REGULAR' | 'HOMESCHOOL';
export type EnrollmentType = 'NEW' | 'TRANSFERRED' | 'REPEATING';

export interface StudentScholarshipInfo {
  isActive: boolean;
  name: string;
  type: string;
  discountPercent?: number;
  discountAmount?: number;
  minRequiredGrade?: number;
  requestedTrack?: string;
  notes?: string;
}

export interface SchoolStudentPolicyConfig {
  enableGenderTrack: boolean;
  enableHomeschoolMode: boolean;
  enableEnrollmentNumber: boolean;
  enableEnrollmentType: boolean;
  requireBookingPayment: boolean;
  defaultRegistrationFee: number;
  enableCustomInstallments: boolean;
  enableExitPledges: boolean;
  pledgeAlertDaysBefore: number;
  enableScholarships: boolean;
}

export const DEFAULT_STUDENT_POLICY_CONFIG: SchoolStudentPolicyConfig = {
  enableGenderTrack: true,
  enableHomeschoolMode: true,
  enableEnrollmentNumber: true,
  enableEnrollmentType: true,
  requireBookingPayment: false,
  defaultRegistrationFee: 500,
  enableCustomInstallments: true,
  enableExitPledges: true,
  pledgeAlertDaysBefore: 7,
  enableScholarships: true,
};

export function normalizeStudentPolicyConfig(
  raw?: unknown,
): SchoolStudentPolicyConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_STUDENT_POLICY_CONFIG;
  }
  const obj = raw as Partial<SchoolStudentPolicyConfig>;
  return {
    enableGenderTrack: obj.enableGenderTrack !== false,
    enableHomeschoolMode: obj.enableHomeschoolMode !== false,
    enableEnrollmentNumber: obj.enableEnrollmentNumber !== false,
    enableEnrollmentType: obj.enableEnrollmentType !== false,
    requireBookingPayment: Boolean(obj.requireBookingPayment),
    defaultRegistrationFee:
      typeof obj.defaultRegistrationFee === 'number' && obj.defaultRegistrationFee >= 0
        ? obj.defaultRegistrationFee
        : 500,
    enableCustomInstallments: obj.enableCustomInstallments !== false,
    enableExitPledges: obj.enableExitPledges !== false,
    pledgeAlertDaysBefore:
      typeof obj.pledgeAlertDaysBefore === 'number' && obj.pledgeAlertDaysBefore >= 1
        ? obj.pledgeAlertDaysBefore
        : 7,
    enableScholarships: obj.enableScholarships !== false,
  };
}

