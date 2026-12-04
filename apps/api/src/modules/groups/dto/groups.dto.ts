import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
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
