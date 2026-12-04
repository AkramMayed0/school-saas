import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { ModuleKey } from '@prisma/client';

export class CreateSchoolDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsString()
  @IsOptional()
  slug?: string;

  @IsArray()
  @IsEnum(ModuleKey, { each: true })
  @IsOptional()
  modules?: ModuleKey[];

  // Initial School Admin credentials
  @IsString()
  @IsNotEmpty()
  adminFullName!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  adminUsername!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  adminPassword!: string;
}

export class ToggleSchoolModuleDto {
  @IsEnum(ModuleKey)
  moduleKey!: ModuleKey;

  @IsBoolean()
  isActive!: boolean;
}
