import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateHomeworkDto {
  @IsString()
  @IsNotEmpty()
  classroomId!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsNotEmpty()
  description!: string;

  @IsDateString()
  @IsOptional()
  dueDate?: string;
}

export class SubmitHomeworkDto {
  @IsString()
  @IsNotEmpty()
  content!: string;
}

export class GradeSubmissionDto {
  @IsNumber()
  grade!: number;

  @IsString()
  @IsOptional()
  feedback?: string;
}

export class CreateExamGradeDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsString()
  @IsNotEmpty()
  subjectName!: string;

  @IsString()
  @IsNotEmpty()
  term!: string;

  @IsNumber()
  score!: number;

  @IsNumber()
  maxScore!: number;
}

export class UpdateHomeworkDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsDateString()
  @IsOptional()
  dueDate?: string | null;
}

export class UpdateExamGradeDto {
  @IsString()
  @IsOptional()
  subjectName?: string;

  @IsString()
  @IsOptional()
  term?: string;

  @IsNumber()
  @IsOptional()
  score?: number;

  @IsNumber()
  @IsOptional()
  maxScore?: number;
}

export class UpdateGradingConfigDto {
  @IsNumber()
  @IsOptional()
  passingScore?: number;

  @IsBoolean()
  @IsOptional()
  carryPreviousMonthsToMidterm?: boolean;

  @IsBoolean()
  @IsOptional()
  carryPreviousMonthsToFinal?: boolean;

  @IsArray()
  @IsOptional()
  periods?: Record<string, unknown>[];

  @IsArray()
  @IsOptional()
  monthlyComponents?: Record<string, unknown>[];

  @IsArray()
  @IsOptional()
  scale?: Record<string, unknown>[];
}
