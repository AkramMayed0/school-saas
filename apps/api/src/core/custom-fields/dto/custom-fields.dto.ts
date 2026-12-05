import {
  CustomFieldEntity,
  CustomFieldType,
  CustomFieldVisibility,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { CustomFieldValidationRules } from '@school-saas/shared';

export type CustomFieldOptionInput =
  | string
  | {
      id?: string;
      labelAr: string;
      labelEn?: string | null;
      sortOrder?: number;
      isActive?: boolean;
    };

export class CreateCustomFieldDto {
  @IsEnum(CustomFieldEntity)
  entityType!: CustomFieldEntity;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  labelAr!: string;

  @IsString()
  @IsOptional()
  @MaxLength(80)
  labelEn?: string;

  @IsString()
  @IsOptional()
  @MaxLength(60)
  key?: string;

  @IsString()
  @IsOptional()
  @MaxLength(120)
  placeholder?: string;

  @IsString()
  @IsOptional()
  @MaxLength(191)
  helpText?: string;

  @IsEnum(CustomFieldType)
  fieldType!: CustomFieldType;

  @IsArray()
  @IsOptional()
  options?: CustomFieldOptionInput[];

  @IsObject()
  @IsOptional()
  validationRules?: CustomFieldValidationRules;

  @IsBoolean()
  @IsOptional()
  isRequired?: boolean;

  @IsBoolean()
  @IsOptional()
  showInTable?: boolean;

  @IsBoolean()
  @IsOptional()
  showInExport?: boolean;

  @IsEnum(CustomFieldVisibility)
  @IsOptional()
  visibility?: CustomFieldVisibility;

  @IsString()
  @IsOptional()
  @MaxLength(60)
  section?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @IsOptional()
  insertBeforeId?: string;
}

export class UpdateCustomFieldDto {
  @IsString()
  @IsOptional()
  @MaxLength(80)
  labelAr?: string;

  @IsString()
  @IsOptional()
  @MaxLength(80)
  labelEn?: string | null;

  @IsString()
  @IsOptional()
  @MaxLength(120)
  placeholder?: string | null;

  @IsString()
  @IsOptional()
  @MaxLength(191)
  helpText?: string | null;

  @IsEnum(CustomFieldType)
  @IsOptional()
  fieldType?: CustomFieldType;

  @IsArray()
  @IsOptional()
  options?: CustomFieldOptionInput[] | null;

  @IsObject()
  @IsOptional()
  validationRules?: CustomFieldValidationRules | null;

  @IsBoolean()
  @IsOptional()
  isRequired?: boolean;

  @IsBoolean()
  @IsOptional()
  showInTable?: boolean;

  @IsBoolean()
  @IsOptional()
  showInExport?: boolean;

  @IsEnum(CustomFieldVisibility)
  @IsOptional()
  visibility?: CustomFieldVisibility;

  @IsString()
  @IsOptional()
  @MaxLength(60)
  section?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class ReorderCustomFieldsDto {
  @IsEnum(CustomFieldEntity)
  entityType!: CustomFieldEntity;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  orderedIds!: string[];

  @IsArray()
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  @IsOptional()
  sections?: string[];
}

export class FieldOverrideItemDto {
  @IsString()
  @IsNotEmpty()
  fieldKey!: string;

  @IsBoolean()
  isVisible!: boolean;

  @IsBoolean()
  isRequired!: boolean;

  @IsString()
  @IsOptional()
  @MaxLength(80)
  labelAr?: string | null;
}

export class UpsertFieldOverridesDto {
  @IsEnum(CustomFieldEntity)
  entityType!: CustomFieldEntity;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldOverrideItemDto)
  overrides!: FieldOverrideItemDto[];
}

export class ApplyPresetDto {
  @IsEnum(CustomFieldEntity)
  entityType!: CustomFieldEntity;

  @IsString()
  @IsNotEmpty()
  presetKey!: string;
}
