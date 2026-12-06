import { IsEnum, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';
import { BusEventType } from '@prisma/client';

export class CreateBusDto {
  @IsString()
  @IsNotEmpty()
  plateNumber!: string;

  @IsString()
  @IsNotEmpty()
  routeName!: string;

  @IsString()
  @IsNotEmpty()
  driverName!: string;

  @IsString()
  @IsOptional()
  supervisorUserId?: string;

  @IsObject()
  @IsOptional()
  customFields?: Record<string, unknown>;
}

export class AssignStudentToBusDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsString()
  @IsOptional()
  stopName?: string;
}

export class RecordBusTripEventDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsEnum(BusEventType)
  eventType!: BusEventType;
}

export class UpdateBusDto {
  @IsString()
  @IsOptional()
  plateNumber?: string;

  @IsString()
  @IsOptional()
  routeName?: string;

  @IsString()
  @IsOptional()
  driverName?: string;

  @IsString()
  @IsOptional()
  supervisorUserId?: string | null;

  @IsObject()
  @IsOptional()
  customFields?: Record<string, unknown> | null;
}
