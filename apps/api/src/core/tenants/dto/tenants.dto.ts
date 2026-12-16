import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { ModuleKey } from '@prisma/client';
import { MinistryPermissions } from '@school-saas/shared';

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

export class CreateMinistryUserDto {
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

  @IsString()
  @IsOptional()
  ministryTitle?: string;

  @IsObject()
  @IsOptional()
  permissions?: Partial<MinistryPermissions>;
}

export class UpdateMinistryUserDto {
  @IsString()
  @IsOptional()
  fullName?: string;

  @IsString()
  @IsOptional()
  ministryTitle?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsObject()
  @IsOptional()
  permissions?: Partial<MinistryPermissions>;
}

export class UpdateSchoolStatusDto {
  @IsBoolean()
  isActive!: boolean;
}
