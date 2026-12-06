import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  ValidateNested,
} from 'class-validator';

export class CreateInvoiceDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsDateString()
  dueDate!: string;
}

export class RecordPaymentDto {
  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsString()
  @IsOptional()
  method?: string;
}

export class CreateBulkInvoiceDto {
  @IsString()
  @IsNotEmpty()
  classroomId!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsDateString()
  dueDate!: string;
}

export class UpdateInvoiceDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsNumber()
  @IsPositive()
  @IsOptional()
  amount?: number;

  @IsDateString()
  @IsOptional()
  dueDate?: string;
}

export class CreateExitPledgeDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsNumber()
  @IsPositive()
  remainingAmount!: number;

  @IsDateString()
  dueDate!: string;

  @IsString()
  @IsOptional()
  signedByName?: string;

  @IsString()
  @IsOptional()
  pledgeNotes?: string;
}

export class InstallmentItemDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsDateString()
  dueDate!: string;
}

export class CreateInstallmentsDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InstallmentItemDto)
  installments!: InstallmentItemDto[];
}
