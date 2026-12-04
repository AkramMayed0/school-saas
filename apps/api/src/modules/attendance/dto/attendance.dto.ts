import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { AttendanceStatus } from '@prisma/client';

export class AttendanceItemDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsEnum(AttendanceStatus)
  status!: AttendanceStatus;

  @IsString()
  @IsOptional()
  note?: string;
}

export class RecordAttendanceDto {
  @IsString()
  @IsNotEmpty()
  classroomId!: string;

  @IsDateString()
  date!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttendanceItemDto)
  records!: AttendanceItemDto[];
}

export class CreateBehaviorNoteDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsInt()
  points!: number;

  @IsString()
  @IsNotEmpty()
  category!: string;

  @IsString()
  @IsNotEmpty()
  note!: string;
}
