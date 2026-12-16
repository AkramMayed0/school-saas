import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import { GroupType } from '@prisma/client';

export class CreateGroupDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(GroupType)
  @IsOptional()
  type?: GroupType;

  @IsString()
  @IsOptional()
  classroomId?: string;

  @IsBoolean()
  @IsOptional()
  parentsVisible?: boolean;

  @IsBoolean()
  @IsOptional()
  autoEnrollClassroomStudents?: boolean;
}

export class AddGroupMembersDto {
  @IsArray()
  @IsString({ each: true })
  userIds!: string[];

  @IsBoolean()
  @IsOptional()
  canPost?: boolean;
}

export class CreateGroupPostDto {
  @IsString()
  @IsNotEmpty()
  content!: string;

  @IsBoolean()
  @IsOptional()
  allowComments?: boolean;

  @IsBoolean()
  @IsOptional()
  isPinned?: boolean;
}

export class UpdatePostSettingsDto {
  @IsBoolean()
  @IsOptional()
  allowComments?: boolean;

  @IsBoolean()
  @IsOptional()
  isPinned?: boolean;
}

export class CreatePostCommentDto {
  @IsString()
  @IsNotEmpty()
  content!: string;
}

export class UpdateGroupMemberPostPermissionDto {
  @IsBoolean()
  canPost!: boolean;
}

export class UpdateGroupDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  description?: string;
}

export class UpdateGroupPostDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  content!: string;
}
