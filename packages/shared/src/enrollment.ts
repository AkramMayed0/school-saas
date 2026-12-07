export type StudentLifecycleStatus =
  | 'PROVISIONAL'
  | 'UNCONFIRMED'
  | 'CONFIRMED'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'TRANSFERRED'
  | 'GRADUATED'
  | 'ARCHIVED'
  | 'WITHDRAWN'
  | 'ON_HOLD'
  | 'REPEATING'
  | 'SUPPLEMENTARY';

export type StudentExitReason =
  | 'TRANSFERRED'
  | 'WITHDRAWN'
  | 'NO_SHOW'
  | 'UNKNOWN';

export type FollowUpResponsiveness =
  | 'PENDING'
  | 'RESPONSIVE'
  | 'UNRESPONSIVE';

export interface SchoolEnrollmentConfig {
  defaultNewStudentStatus: 'PROVISIONAL' | 'CONFIRMED' | 'ACTIVE';
  rolloverTargetStatus: 'PROVISIONAL' | 'CONFIRMED' | 'ACTIVE';
  enableReservationFee: boolean;
  reservationFeeAmount: number;
  enableInitialPayment: boolean;
  initialPaymentType: 'PERCENTAGE' | 'FIXED';
  initialPaymentValue: number;
  deductReservationFromInitial: boolean;
}

export const DEFAULT_ENROLLMENT_CONFIG: SchoolEnrollmentConfig = {
  defaultNewStudentStatus: 'PROVISIONAL',
  rolloverTargetStatus: 'CONFIRMED',
  enableReservationFee: false,
  reservationFeeAmount: 0,
  enableInitialPayment: false,
  initialPaymentType: 'PERCENTAGE',
  initialPaymentValue: 30,
  deductReservationFromInitial: true,
};

export function normalizeEnrollmentConfig(
  raw: unknown,
): SchoolEnrollmentConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ENROLLMENT_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const validNew: Array<SchoolEnrollmentConfig['defaultNewStudentStatus']> = [
    'PROVISIONAL',
    'CONFIRMED',
    'ACTIVE',
  ];
  const validRoll: Array<SchoolEnrollmentConfig['rolloverTargetStatus']> = [
    'PROVISIONAL',
    'CONFIRMED',
    'ACTIVE',
  ];

  return {
    defaultNewStudentStatus: validNew.includes(
      obj.defaultNewStudentStatus as SchoolEnrollmentConfig['defaultNewStudentStatus'],
    )
      ? (obj.defaultNewStudentStatus as SchoolEnrollmentConfig['defaultNewStudentStatus'])
      : DEFAULT_ENROLLMENT_CONFIG.defaultNewStudentStatus,
    rolloverTargetStatus: validRoll.includes(
      obj.rolloverTargetStatus as SchoolEnrollmentConfig['rolloverTargetStatus'],
    )
      ? (obj.rolloverTargetStatus as SchoolEnrollmentConfig['rolloverTargetStatus'])
      : DEFAULT_ENROLLMENT_CONFIG.rolloverTargetStatus,
    enableReservationFee: Boolean(obj.enableReservationFee),
    reservationFeeAmount:
      typeof obj.reservationFeeAmount === 'number' && obj.reservationFeeAmount >= 0
        ? obj.reservationFeeAmount
        : 0,
    enableInitialPayment: Boolean(obj.enableInitialPayment),
    initialPaymentType:
      obj.initialPaymentType === 'FIXED' ? 'FIXED' : 'PERCENTAGE',
    initialPaymentValue:
      typeof obj.initialPaymentValue === 'number' && obj.initialPaymentValue >= 0
        ? obj.initialPaymentValue
        : 30,
    deductReservationFromInitial:
      obj.deductReservationFromInitial !== undefined
        ? Boolean(obj.deductReservationFromInitial)
        : true,
  };
}

export const STUDENT_STATUS_META: Record<
  StudentLifecycleStatus,
  { ar: string; en: string; tone: 'primary' | 'accent' | 'neutral' | 'danger' }
> = {
  PROVISIONAL: { ar: 'تسجيل مؤقت', en: 'Provisional', tone: 'neutral' },
  UNCONFIRMED: { ar: 'ملغي / غير مؤكد', en: 'Unconfirmed', tone: 'danger' },
  CONFIRMED: { ar: 'مؤكد التسجيل', en: 'Confirmed', tone: 'accent' },
  ACTIVE: { ar: 'نشط ومنتظم', en: 'Active', tone: 'primary' },
  INACTIVE: { ar: 'غير نشط / منقطع', en: 'Inactive', tone: 'danger' },
  TRANSFERRED: { ar: 'منقول', en: 'Transferred', tone: 'neutral' },
  GRADUATED: { ar: 'متخرج', en: 'Graduated', tone: 'accent' },
  ARCHIVED: { ar: 'مؤرشف', en: 'Archived', tone: 'neutral' },
  WITHDRAWN: { ar: 'منسحب / مختفي', en: 'Withdrawn', tone: 'danger' },
  ON_HOLD: { ar: 'متوقف / معلق', en: 'On Hold', tone: 'neutral' },
  REPEATING: { ar: 'باقي للإعادة', en: 'Repeating', tone: 'neutral' },
  SUPPLEMENTARY: { ar: 'راسب / ملحق', en: 'Supplementary', tone: 'danger' },
};

export const EXIT_REASON_OPTIONS: Array<{
  value: StudentExitReason;
  ar: string;
  en: string;
}> = [
  { value: 'TRANSFERRED', ar: 'انتقال لمدرسة أخرى', en: 'Transferred' },
  { value: 'WITHDRAWN', ar: 'توقف / انسحاب عن الدراسة', en: 'Withdrawn' },
  { value: 'NO_SHOW', ar: 'لم يباشر الدوام', en: 'No Show' },
  { value: 'UNKNOWN', ar: 'مجهول / لم يتضح', en: 'Unknown' },
];

export const RESPONSIVENESS_OPTIONS: Array<{
  value: FollowUpResponsiveness;
  ar: string;
  en: string;
}> = [
  { value: 'PENDING', ar: 'بانتظار التواصل', en: 'Pending' },
  { value: 'RESPONSIVE', ar: 'متجاوب', en: 'Responsive' },
  { value: 'UNRESPONSIVE', ar: 'غير متجاوب', en: 'Unresponsive' },
];
