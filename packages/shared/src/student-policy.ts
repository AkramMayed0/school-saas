export type GenderTrack = 'BOYS' | 'GIRLS';
export type StudyMode = 'REGULAR' | 'HOMESCHOOL';
export type EnrollmentType = 'NEW' | 'TRANSFERRED' | 'REPEATING';
export type AutoAssignSectionStrategy = 'SEQUENTIAL' | 'BALANCED';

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
  defaultClassroomCapacity: number;
  autoAssignSectionStrategy: AutoAssignSectionStrategy;
  autoOverflowToNextSection: boolean;
  autoRolloverByGrades: boolean;
  autoRolloverPassThreshold: number;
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
  defaultClassroomCapacity: 30,
  autoAssignSectionStrategy: 'SEQUENTIAL',
  autoOverflowToNextSection: true,
  autoRolloverByGrades: true,
  autoRolloverPassThreshold: 50,
};

export function normalizeStudentPolicyConfig(
  raw?: unknown,
): SchoolStudentPolicyConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_STUDENT_POLICY_CONFIG };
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
    defaultClassroomCapacity:
      typeof obj.defaultClassroomCapacity === 'number' && obj.defaultClassroomCapacity >= 1
        ? Math.floor(obj.defaultClassroomCapacity)
        : 30,
    autoAssignSectionStrategy:
      obj.autoAssignSectionStrategy === 'BALANCED' ? 'BALANCED' : 'SEQUENTIAL',
    autoOverflowToNextSection: obj.autoOverflowToNextSection !== false,
    autoRolloverByGrades: obj.autoRolloverByGrades !== false,
    autoRolloverPassThreshold:
      typeof obj.autoRolloverPassThreshold === 'number' &&
      obj.autoRolloverPassThreshold >= 0 &&
      obj.autoRolloverPassThreshold <= 100
        ? obj.autoRolloverPassThreshold
        : 50,
  };
}

