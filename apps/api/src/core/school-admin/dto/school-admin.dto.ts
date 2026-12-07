import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Matches,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SchoolRole, StudentStatus } from '@prisma/client';

export class CreateAcademicYearDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsBoolean()
  @IsOptional()
  isCurrent?: boolean;
}

export class CreateGradeDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsInt()
  @IsOptional()
  order?: number;
}

export class CreateClassroomDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  gradeId!: string;

  @IsString()
  @IsNotEmpty()
  academicYearId!: string;

  @IsString()
  @IsOptional()
  homeroomTeacherId?: string;

  @IsString()
  @IsOptional()
  homeroomTeacherName?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  capacity?: number | null;
}

export class UpdateClassroomDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  gradeId?: string;

  @IsString()
  @IsOptional()
  homeroomTeacherId?: string | null;

  @IsString()
  @IsOptional()
  homeroomTeacherName?: string | null;

  @IsInt()
  @Min(1)
  @IsOptional()
  capacity?: number | null;
}

export class CreateStaffDto {
  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  username!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password!: string;

  @IsArray()
  @IsEnum(SchoolRole, { each: true })
  @IsOptional()
  roles?: SchoolRole[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  customRoleIds?: string[];

  // Optional flexible supervisor scope
  @IsBoolean()
  @IsOptional()
  allClassrooms?: boolean;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  gradeIds?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  classroomIds?: string[];
}

export class CreateStudentDto {
  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @IsString()
  @IsOptional()
  academicCode?: string;

  @IsString()
  @IsOptional()
  classroomId?: string;

  @IsString()
  @IsOptional()
  gradeId?: string;

  @IsInt()
  @IsOptional()
  inviteMaxUses?: number;

  @IsString()
  @IsOptional()
  birthDate?: string;

  @IsString()
  @IsOptional()
  district?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  studentPhone?: string;

  @IsString()
  @IsOptional()
  guardianPhone?: string;

  @IsObject()
  @IsOptional()
  customFields?: Record<string, unknown>;

  @IsEnum(StudentStatus)
  @IsOptional()
  status?: StudentStatus;

  @IsBoolean()
  @IsOptional()
  withReservationFee?: boolean;

  @IsNumber()
  @Min(0)
  @IsOptional()
  reservationFeeAmount?: number;

  @IsString()
  @IsOptional()
  enrollmentNumber?: string;

  @IsString()
  @IsOptional()
  genderTrack?: string;

  @IsString()
  @IsOptional()
  studyMode?: string;

  @IsString()
  @IsOptional()
  enrollmentType?: string;

  @IsBoolean()
  @IsOptional()
  seatBookedPaid?: boolean;

  @IsObject()
  @IsOptional()
  scholarshipJson?: Record<string, unknown> | null;

  @IsNumber()
  @IsOptional()
  registrationFeeAmount?: number;
}

export class UpdateStudentDto {
  @IsString()
  @IsOptional()
  fullName?: string;

  @IsString()
  @IsOptional()
  classroomId?: string | null;

  @IsBoolean()
  @IsOptional()
  allowOverflow?: boolean;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsString()
  @IsOptional()
  birthDate?: string | null;

  @IsString()
  @IsOptional()
  district?: string | null;

  @IsString()
  @IsOptional()
  address?: string | null;

  @IsString()
  @IsOptional()
  studentPhone?: string | null;

  @IsString()
  @IsOptional()
  guardianPhone?: string | null;

  @IsEnum(StudentStatus)
  @IsOptional()
  status?: StudentStatus;

  @IsString()
  @IsOptional()
  graduatedYear?: string | null;

  @IsObject()
  @IsOptional()
  customFields?: Record<string, unknown> | null;

  @IsInt()
  @Min(1)
  @IsOptional()
  expectedVersion?: number;

  @IsString()
  @IsOptional()
  enrollmentNumber?: string | null;

  @IsString()
  @IsOptional()
  genderTrack?: string | null;

  @IsString()
  @IsOptional()
  studyMode?: string | null;

  @IsString()
  @IsOptional()
  enrollmentType?: string | null;

  @IsBoolean()
  @IsOptional()
  seatBookedPaid?: boolean;

  @IsObject()
  @IsOptional()
  scholarshipJson?: Record<string, unknown> | null;
}

export class UpdateStudentPolicyDto {
  @IsBoolean()
  @IsOptional()
  enableGenderTrack?: boolean;

  @IsBoolean()
  @IsOptional()
  enableHomeschoolMode?: boolean;

  @IsBoolean()
  @IsOptional()
  enableEnrollmentNumber?: boolean;

  @IsBoolean()
  @IsOptional()
  enableEnrollmentType?: boolean;

  @IsBoolean()
  @IsOptional()
  requireBookingPayment?: boolean;

  @IsNumber()
  @IsOptional()
  defaultRegistrationFee?: number;

  @IsBoolean()
  @IsOptional()
  enableCustomInstallments?: boolean;

  @IsBoolean()
  @IsOptional()
  enableExitPledges?: boolean;

  @IsNumber()
  @IsOptional()
  pledgeAlertDaysBefore?: number;

  @IsBoolean()
  @IsOptional()
  enableScholarships?: boolean;

  @IsInt()
  @Min(1)
  @IsOptional()
  defaultClassroomCapacity?: number;

  @IsString()
  @IsOptional()
  autoAssignSectionStrategy?: 'SEQUENTIAL' | 'BALANCED';

  @IsBoolean()
  @IsOptional()
  autoOverflowToNextSection?: boolean;

  @IsBoolean()
  @IsOptional()
  autoRolloverByGrades?: boolean;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  autoRolloverPassThreshold?: number;
}

export class AutoAssignClassroomsDto {
  @IsString()
  @IsOptional()
  gradeId?: string;

  @IsString()
  @IsOptional()
  academicYearId?: string;
}

export class UpdateStudentLifecycleDto {
  @IsEnum(StudentStatus)
  status!: StudentStatus;

  @IsString()
  @IsOptional()
  classroomId?: string | null;

  @IsBoolean()
  @IsOptional()
  allowOverflow?: boolean;

  @IsString()
  @IsOptional()
  exitReason?: string | null;

  @IsString()
  @IsOptional()
  responsiveness?: string | null;

  @IsBoolean()
  @IsOptional()
  certificateCollected?: boolean;

  @IsString()
  @IsOptional()
  statusNote?: string | null;

  @IsString()
  @IsOptional()
  graduatedYear?: string | null;
}

export class UpdateEnrollmentConfigDto {
  @IsString()
  @IsOptional()
  defaultNewStudentStatus?: 'PROVISIONAL' | 'CONFIRMED' | 'ACTIVE';

  @IsString()
  @IsOptional()
  rolloverTargetStatus?: 'PROVISIONAL' | 'CONFIRMED' | 'ACTIVE';

  @IsBoolean()
  @IsOptional()
  enableReservationFee?: boolean;

  @IsNumber()
  @Min(0)
  @IsOptional()
  reservationFeeAmount?: number;

  @IsBoolean()
  @IsOptional()
  enableInitialPayment?: boolean;

  @IsString()
  @IsOptional()
  initialPaymentType?: 'PERCENTAGE' | 'FIXED';

  @IsNumber()
  @Min(0)
  @IsOptional()
  initialPaymentValue?: number;

  @IsBoolean()
  @IsOptional()
  deductReservationFromInitial?: boolean;
}

export class RolloverAcademicYearDto {
  @IsString()
  @IsNotEmpty()
  sourceYearId!: string;

  @IsString()
  @IsNotEmpty()
  newYearName!: string;

  @IsBoolean()
  @IsOptional()
  copyClassrooms?: boolean;

  @IsBoolean()
  @IsOptional()
  promoteStudents?: boolean;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  repeatStudentIds?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  holdStudentIds?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  withdrawnStudentIds?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  supplementaryStudentIds?: string[];
}

export class BulkStudentItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(191)
  fullName!: string;

  @IsString()
  @IsOptional()
  academicCode?: string;

  @IsString()
  @IsOptional()
  classroomId?: string;

  @IsString()
  @IsOptional()
  gradeId?: string;

  @IsString()
  @IsOptional()
  birthDate?: string;

  @IsString()
  @IsOptional()
  district?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  studentPhone?: string;

  @IsString()
  @IsOptional()
  guardianPhone?: string;

  @IsObject()
  @IsOptional()
  customFields?: Record<string, unknown>;

  @IsEnum(StudentStatus)
  @IsOptional()
  status?: StudentStatus;

  @IsBoolean()
  @IsOptional()
  withReservationFee?: boolean;

  @IsNumber()
  @Min(0)
  @IsOptional()
  reservationFeeAmount?: number;

  @IsString()
  @IsOptional()
  enrollmentNumber?: string;

  @IsString()
  @IsOptional()
  genderTrack?: string;

  @IsString()
  @IsOptional()
  studyMode?: string;

  @IsString()
  @IsOptional()
  enrollmentType?: string;

  @IsBoolean()
  @IsOptional()
  seatBookedPaid?: boolean;

  @IsObject()
  @IsOptional()
  scholarshipJson?: Record<string, unknown> | null;

  @IsNumber()
  @IsOptional()
  registrationFeeAmount?: number;
}

export class BulkImportStudentsDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BulkStudentItemDto)
  students!: BulkStudentItemDto[];

  @IsIn(['skip_invalid', 'all_or_nothing'])
  @IsOptional()
  mode?: 'skip_invalid' | 'all_or_nothing';

  @IsUUID('4')
  @IsOptional()
  batchId?: string;

  @Matches(/^[a-f0-9]{64}$/)
  @IsOptional()
  previewSignature?: string;
}

export class ResetStudentPasswordDto {
  @IsString()
  @IsOptional()
  newPassword?: string;
}

export class UpdateStaffDto {
  @IsString()
  @IsOptional()
  fullName?: string;

  @IsArray()
  @IsEnum(SchoolRole, { each: true })
  @IsOptional()
  roles?: SchoolRole[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  customRoleIds?: string[];

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class CreateSubjectDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  code?: string;
}

export class CreateTeacherAssignmentDto {
  @IsString()
  @IsNotEmpty()
  teacherUserId!: string;

  @IsString()
  @IsNotEmpty()
  classroomId!: string;

  @IsString()
  @IsNotEmpty()
  subjectId!: string;
}

export class CreateTimetableSlotDto {
  @IsString()
  @IsNotEmpty()
  classroomId!: string;

  @IsString()
  @IsNotEmpty()
  subjectId!: string;

  @IsString()
  @IsOptional()
  teacherUserId?: string;

  @IsString()
  @IsOptional()
  teacherName?: string;

  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @IsString()
  @IsNotEmpty()
  startTime!: string;

  @IsString()
  @IsNotEmpty()
  endTime!: string;

  @IsString()
  @IsOptional()
  room?: string;
}

export class UpdateTimetableSlotDto {
  @IsString()
  @IsOptional()
  subjectId?: string;

  @IsString()
  @IsOptional()
  teacherName?: string;

  @IsInt()
  @Min(0)
  @Max(6)
  @IsOptional()
  dayOfWeek?: number;

  @IsString()
  @IsOptional()
  startTime?: string;

  @IsString()
  @IsOptional()
  endTime?: string;

  @IsString()
  @IsOptional()
  room?: string;
}

export class UpdateClassroomPeriodsDto {
  @IsString()
  @IsNotEmpty()
  periodsJson!: string;
}

export class SwapTimetableSlotsDto {
  @IsString()
  @IsNotEmpty()
  slotAId!: string;

  @IsString()
  @IsNotEmpty()
  slotBId!: string;
}

export const DASHBOARD_WIDGET_IDS = [
  'kpi_students',
  'kpi_staff',
  'kpi_classrooms',
  'kpi_parents',
  'kpi_cards',
  'attendance_today',
  'profile_completeness',
  'homework_summary',
  'transport_today',
  'alerts',
  'classroom_distribution',
  'finance_snapshot',
  'latest_students',
  'active_modules',
] as const;

export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

export class DashboardWidgetLayoutItemDto {
  @IsString()
  @IsIn(DASHBOARD_WIDGET_IDS)
  id!: DashboardWidgetId;

  @IsString()
  @IsIn(['top', 'pulse', 'main', 'side'])
  zone!: 'top' | 'pulse' | 'main' | 'side';

  @IsInt()
  @Min(0)
  @Max(50)
  order!: number;

  @IsBoolean()
  hidden!: boolean;
}

export class SaveDashboardLayoutDto {
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DashboardWidgetLayoutItemDto)
  widgets!: DashboardWidgetLayoutItemDto[];
}
